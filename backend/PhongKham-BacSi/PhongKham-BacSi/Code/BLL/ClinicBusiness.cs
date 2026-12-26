using PhongKham.DAL;
using PhongKham.Model;
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using System.Security.Cryptography;
using System.Text.Json;
using System.Threading;
using Microsoft.Extensions.Caching.Distributed;

namespace PhongKham.BLL;

public sealed class ClinicBusiness : IClinicBusiness
{
    private readonly IClinicRepository _repository;
    private readonly IConfiguration _configuration;
    private readonly IDistributedCache _cache;
    private static readonly object DrugCacheLock = new();
    private static readonly object EncounterCacheLock = new();
    private static readonly object PrescriptionCacheLock = new();
    // Keep stampede protection per report family. A cold/slow report should not
    // block cache hits or loads for unrelated report families.
    private static readonly ConcurrentDictionary<string, object> ReportCacheLocks = new(StringComparer.Ordinal);
    private static long ReportCacheVersion;

    public ClinicBusiness(IClinicRepository repository, IConfiguration configuration, IDistributedCache cache)
    {
        _repository = repository;
        _configuration = configuration;
        _cache = cache;
    }

    public List<ClinicAppointmentModel> GetAppointments(string? patientId = null, string? doctor = null)
        => _repository.GetAppointments(patientId, doctor);
    public ClinicAppointmentModel? GetAppointment(string id) => _repository.GetAppointment(id);
    public List<ClinicDoctorDirectoryModel> GetDoctorDirectory(string? specialty = null)
        => _repository.GetDoctorDirectory(string.IsNullOrWhiteSpace(specialty) ? null : specialty.Trim());
    public List<ClinicDoctorScheduleModel> GetDoctorSchedules(string? accountId = null)
        => _repository.GetDoctorSchedules(string.IsNullOrWhiteSpace(accountId) ? null : accountId.Trim());
    public List<ClinicAppointmentSlotModel> GetAvailableAppointmentSlots(DateOnly date, string specialty, string? doctor = null)
    {
        if (string.IsNullOrWhiteSpace(specialty)) throw new ArgumentException("Chuyên khoa là bắt buộc.", nameof(specialty));
        return _repository.GetAvailableAppointmentSlots(date, specialty.Trim(), string.IsNullOrWhiteSpace(doctor) ? null : doctor.Trim());
    }
    public bool SaveDoctorProfile(string accountId, SaveClinicDoctorProfileRequest request)
    {
        if (string.IsNullOrWhiteSpace(accountId) || string.IsNullOrWhiteSpace(request.Specialty))
            throw new ArgumentException("Tài khoản bác sĩ và chuyên khoa là bắt buộc.");
        if (request.Profile?.Length > 1000) throw new ArgumentException("Hồ sơ chuyên môn không được vượt quá 1000 ký tự.");
        return _repository.SaveDoctorProfile(accountId.Trim(), request);
    }
    public bool SaveDoctorSchedule(string accountId, SaveClinicDoctorScheduleRequest request)
    {
        if (string.IsNullOrWhiteSpace(accountId) || request.Days is null || request.Days.Any(day =>
                day.DayOfWeek is < 0 or > 6 || day.StartTime >= day.EndTime || day.StartTime.Minutes % 30 != 0 || day.EndTime.Minutes % 30 != 0)
            || request.Days.GroupBy(day => day.DayOfWeek).Any(group => group.Count() > 1))
            throw new ArgumentException("Lịch làm việc phải có thứ duy nhất, giờ hợp lệ và theo khung 30 phút.");
        return _repository.SaveDoctorSchedule(accountId.Trim(), request);
    }
    public bool UpdatePatientAppointment(string id, string patientId, SaveClinicAppointmentRequest request)
    {
        if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(patientId)
            || string.IsNullOrWhiteSpace(request.Specialty) || string.IsNullOrWhiteSpace(request.Doctor)
            || request.StartAt <= DateTime.UtcNow)
            throw new ArgumentException("Lịch hẹn, bác sĩ, chuyên khoa và thời gian tương lai là bắt buộc.");
        var updated = _repository.UpdatePatientAppointment(id.Trim(), patientId.Trim(), request);
        if (updated) InvalidateAppointmentCaches();
        return updated;
    }
    public bool CheckInAppointment(string id)
    {
        var checkedIn = _repository.CheckInAppointment(id);
        if (checkedIn) InvalidateAppointmentCaches();
        return checkedIn;
    }
    public bool MarkAppointmentNoShow(string id)
    {
        var marked = _repository.MarkAppointmentNoShow(id);
        if (marked) InvalidateAppointmentCaches();
        return marked;
    }
    public ClinicPagedResponse<ClinicPatientModel> GetPatients(int page, int pageSize) => _repository.GetPatients(page, pageSize);
    public ClinicPatientModel? GetPatient(string id) => _repository.GetPatient(id);
    public List<ClinicPatientHistoryModel> GetPatientHistory(string patientId) => _repository.GetPatientHistory(patientId);
    public List<ClinicClinicalTestModel> GetClinicalTests(string patientId, string? encounterId = null) => _repository.GetClinicalTests(patientId, encounterId);
    public ClinicClinicalTestModel? GetClinicalTest(string id) => string.IsNullOrWhiteSpace(id) ? null : _repository.GetClinicalTest(id.Trim());
    public bool CreateClinicalTest(CreateClinicClinicalTestRequest request, string doctor) => _repository.CreateClinicalTest(request, doctor);
    public bool UpdateClinicalTestResult(string id, UpdateClinicClinicalTestResultRequest request, string actor, string? doctor)
        => _repository.UpdateClinicalTestResult(id, request, actor, doctor);
    public List<ClinicDrugModel> GetDrugs()
    {
        List<ClinicDrugModel> drugs;
        lock (DrugCacheLock)
        {
            var cached = _cache.GetString("clinic:drugs");
            if (cached is not null)
            {
                drugs = JsonSerializer.Deserialize<List<ClinicDrugModel>>(cached) ?? new List<ClinicDrugModel>();
            }
            else
            {
                drugs = _repository.GetDrugs();
                _cache.SetString("clinic:drugs", JsonSerializer.Serialize(drugs),
                    new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(2) });
            }
        }

        // Never expose mutable cached models to callers; each response owns its DTO instances.
        return drugs.Select(CloneDrug).ToList();
    }
    public List<ClinicDrugLotModel> GetDrugLots() => _repository.GetDrugLots();
    public List<ClinicInventoryAlertModel> GetDrugStockAlerts() => _repository.GetDrugStockAlerts();

    private static ClinicDrugModel CloneDrug(ClinicDrugModel drug) => new()
    {
        Id = drug.Id,
        Code = drug.Code,
        Name = drug.Name,
        ActiveIngredient = drug.ActiveIngredient,
        Strength = drug.Strength,
        Unit = drug.Unit,
        Stock = drug.Stock,
        ExpiryDate = drug.ExpiryDate,
        Price = drug.Price,
        IsActive = drug.IsActive
    };
    public long CountDrugs() => _repository.CountDrugs();
    public ClinicDrugModel? GetDrug(string id) => _repository.GetDrug(id);
    public List<ClinicEncounterModel> GetEncounters(string? keyword = null, string? status = null, string? patientId = null, string? doctor = null)
    {
        if (!string.IsNullOrWhiteSpace(keyword) || !string.IsNullOrWhiteSpace(status)
            || !string.IsNullOrWhiteSpace(patientId) || !string.IsNullOrWhiteSpace(doctor))
            return _repository.GetEncounters(keyword, status, patientId, doctor ?? string.Empty);

        lock (EncounterCacheLock)
        {
            const string key = "clinic:encounters:all";
            var cached = _cache.GetString(key);
            if (cached is not null) return JsonSerializer.Deserialize<List<ClinicEncounterModel>>(cached) ?? new();
            var encounters = _repository.GetEncounters();
            _cache.SetString(key, JsonSerializer.Serialize(encounters),
                new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(20) });
            return encounters;
        }
    }
    public ClinicEncounterModel? GetEncounter(string id) => _repository.GetEncounter(id);
    public List<ClinicPrescriptionModel> GetPrescriptions(string? patientId = null)
    {
        if (!string.IsNullOrWhiteSpace(patientId)) return _repository.GetPrescriptions(patientId);

        lock (PrescriptionCacheLock)
        {
            const string key = "clinic:prescriptions:all";
            var cached = _cache.GetString(key);
            if (cached is not null) return JsonSerializer.Deserialize<List<ClinicPrescriptionModel>>(cached) ?? new();
            var prescriptions = _repository.GetPrescriptions();
            _cache.SetString(key, JsonSerializer.Serialize(prescriptions),
                new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(20) });
            return prescriptions;
        }
    }
    public List<ClinicPrescriptionModel> SearchPrescriptionsByCode(string code)
        => _repository.SearchPrescriptionsByCode(code);
    public ClinicPrescriptionModel? GetPrescription(string id) => _repository.GetPrescription(id);
    public long CountPrescriptions(string? doctor = null) => _repository.CountPrescriptions(doctor);
    public bool CreatePrescription(CreateClinicPrescriptionRequest request)
    {
        var saved = _repository.CreatePrescription(request);
        InvalidatePrescriptionCache();
        InvalidateReportCache();
        return saved;
    }
    public bool UpdatePrescription(string id, CreateClinicPrescriptionRequest request)
    {
        var saved = _repository.UpdatePrescription(id, request);
        InvalidatePrescriptionCache();
        InvalidateReportCache();
        return saved;
    }
    public (string? Code, string? Message, List<string> Warnings)? ValidatePrescriptionSafety(
        string patientId, IReadOnlyList<CreateClinicPrescriptionItemRequest> items)
    {
        var patient = _repository.GetPatient(patientId);
        if (patient is null)
            return ("PATIENT_NOT_FOUND", "Không tìm thấy hồ sơ bệnh nhân.", new List<string>());
        var selectedDrugs = items.Select(item => _repository.GetDrug(item.DrugId)).ToList();
        if (selectedDrugs.Any(item => item is null))
            return ("DRUG_NOT_FOUND", "Đơn có thuốc không còn tồn tại hoặc đã ngừng bán.", new List<string>());
        var duplicateIngredients = selectedDrugs
            .Where(item => !string.IsNullOrWhiteSpace(item!.ActiveIngredient))
            .GroupBy(item => string.Join(" ", item!.ActiveIngredient.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries)), StringComparer.OrdinalIgnoreCase)
            .Where(group => group.Key.Length > 0 && group.Count() > 1)
            .Select(group => string.Join(", ", group.Select(item => item!.Name)))
            .ToList();
        if (duplicateIngredients.Count > 0)
            return ("DUPLICATE_ACTIVE_INGREDIENT", "Phát hiện trùng hoạt chất trong đơn thuốc.", duplicateIngredients);
        var allergyText = (patient.Allergy ?? string.Empty).Trim();
        var allergyWarnings = selectedDrugs
            .Where(item => item is not null && !string.IsNullOrWhiteSpace(item.ActiveIngredient)
                && allergyText.Contains(item.ActiveIngredient, StringComparison.OrdinalIgnoreCase))
            .Select(item => item!.ActiveIngredient)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (allergyWarnings.Count > 0)
            return ("PATIENT_ALLERGY_MATCH",
                $"Cảnh báo dị ứng mức {patient.AllergySeverity}: hồ sơ bệnh nhân ghi nhận dị ứng khớp hoạt chất kê đơn.",
                allergyWarnings);
        return null;
    }
    public bool DeletePrescription(string id)
    {
        var deleted = _repository.DeletePrescription(id);
        InvalidatePrescriptionCache();
        InvalidateReportCache();
        return deleted;
    }
    public bool ConfirmPrescription(string id, string doctor)
    {
        var confirmed = _repository.ConfirmPrescription(id, doctor);
        if (confirmed) InvalidatePrescriptionCache();
        return confirmed;
    }
    public List<ClinicInvoiceModel> GetInvoices(
        string? patientId = null, string? keyword = null, string? status = null, DateTime? from = null, DateTime? to = null)
        => _repository.GetInvoices(patientId, keyword, status, from, to);
    public List<ClinicUncollectedEncounterModel> GetUncollectedEncounters() => _repository.GetUncollectedEncounters();
    public List<ClinicConsultationFeeModel> GetConsultationFees() => _repository.GetConsultationFees();
    public bool CreateConsultationFee(string? doctor, string? specialty, decimal price)
        => _repository.CreateConsultationFee(doctor, specialty, price);
    public ClinicSandboxCheckoutModel? CreateSandboxCheckout(string invoiceId, string paymentId)
        => _repository.CreateSandboxCheckout(invoiceId, paymentId);
    public bool ProcessSandboxWebhook(ClinicSandboxWebhookRequest request)
    {
        var processed = _repository.ProcessSandboxWebhook(request);
        if (processed) InvalidateReportCache();
        return processed;
    }
    public ClinicPagedResponse<ClinicInvoiceModel> GetInvoicesPage(
        int page, int pageSize, string? keyword = null, string? status = null, DateTime? from = null, DateTime? to = null)
        => _repository.GetInvoicesPage(page, pageSize, keyword, status, from, to);
    public ClinicInvoiceModel? GetInvoice(string id) => _repository.GetInvoice(id);
    public string CreateInvoice(CreateClinicInvoiceRequest request)
    {
        var invoiceId = _repository.CreateInvoice(request);
        InvalidatePrescriptionCache();
        return invoiceId;
    }
    public bool PayInvoice(string id, string paymentMethod, string actor)
    {
        var paid = _repository.PayInvoice(id, paymentMethod, actor);
        InvalidatePrescriptionCache();
        if (paid) InvalidateReportCache();
        return paid;
    }
    public bool RefundInvoice(string id, RefundClinicInvoiceRequest request, string actor)
    {
        var refunded = _repository.RefundInvoice(id, request, actor);
        if (refunded) InvalidateReportCache();
        return refunded;
    }
    public bool ApproveInvoiceDiscount(string id, ApproveClinicInvoiceDiscountRequest request, string approver)
        => _repository.ApproveInvoiceDiscount(id, request, approver);
    public bool DispensePrescription(string id, string pharmacist)
    {
        var dispensed = _repository.DispensePrescription(id, pharmacist);
        InvalidatePrescriptionCache();
        InvalidateDrugCache();
        return dispensed;
    }
    public bool AccountExists(string identity) => _repository.AccountExists(identity);
    public ClinicLoginResponse? Login(string username, string password)
    {
        // Reject incomplete credentials before touching SQL; keep password whitespace exact.
        if (string.IsNullOrWhiteSpace(username) || string.IsNullOrEmpty(password)) return null;
        var account = _repository.GetAccountForAuthentication(username.Trim());
        if (account is null) return null;
        if (!VerifyPassword(password, account.PasswordHash)) return null;
        if (!account.PasswordHash.StartsWith("pbkdf2-sha256$", StringComparison.Ordinal))
            _repository.UpdatePasswordHash(account.AccountId, HashPassword(password));

        var secret = _configuration["Jwt:Secret"];
        if (string.IsNullOrWhiteSpace(secret) || Encoding.UTF8.GetByteCount(secret) < 32)
            throw new InvalidOperationException("Cần cấu hình Jwt:Secret tối thiểu 32 byte qua User Secrets hoặc biến môi trường.");

        var issuer = _configuration["Jwt:Issuer"] ?? "MedCare";
        var audience = _configuration["Jwt:Audience"] ?? "MedCare.UI";
        var expiresAt = DateTimeOffset.UtcNow.AddMinutes(60);
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, account.AccountId.ToString()),
            new Claim(ClaimTypes.Name, account.Username),
            new Claim("display_name", account.DisplayName),
            new Claim(ClaimTypes.Role, account.Role),
            new Claim("patient_id", account.PatientId ?? "")
        };
        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)),
            SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(issuer, audience, claims, expires: expiresAt.UtcDateTime, signingCredentials: credentials);
        var accessToken = new JwtSecurityTokenHandler().WriteToken(token);
        return new ClinicLoginResponse(account.AccountId, account.Username, account.DisplayName, account.Role, accessToken, expiresAt);
    }

    public bool RegisterPatient(ClinicPatientRegistrationRequest request)
    {
        if (!ClinicPasswordPolicy.IsValid(request.Password))
            throw new ArgumentException(ClinicPasswordPolicy.ErrorMessage, nameof(request));
        return _repository.RegisterPatient(request, HashPassword(request.Password));
    }

    public bool RequestPasswordReset(string email)
    {
        var normalizedEmail = email.Trim();
        var code = CreatePasswordResetCode();
        var codeHash = HashPasswordResetCode(normalizedEmail.ToUpperInvariant(), code);
        return _repository.QueuePasswordReset(normalizedEmail, codeHash, code, DateTime.UtcNow.AddMinutes(5));
    }

    public bool RequestPasswordResetByPhone(string phone)
    {
        var normalizedPhone = phone.Trim();
        var code = CreatePasswordResetCode();
        var codeHash = HashPasswordResetCode(normalizedPhone, code);
        return _repository.QueuePasswordResetByPhone(normalizedPhone, codeHash, code, DateTime.UtcNow.AddMinutes(5));
    }

    public bool ResetPasswordByCode(ClinicResetPasswordByCodeRequest request)
    {
        if (!ClinicPasswordPolicy.IsValid(request.NewPassword))
            throw new ArgumentException(ClinicPasswordPolicy.ErrorMessage, nameof(request));

        var (email, phone, identity) = NormalizePasswordResetContact(request.Email, request.Phone);
        var codeHash = HashPasswordResetCode(identity, request.Code);
        return _repository.ResetPasswordByCode(email, phone, codeHash, HashPassword(request.NewPassword));
    }

    public bool VerifyPasswordResetCode(ClinicVerifyPasswordResetCodeRequest request)
    {
        var (email, phone, identity) = NormalizePasswordResetContact(request.Email, request.Phone);
        var codeHash = HashPasswordResetCode(identity, request.Code);
        return _repository.IsPasswordResetCodeValid(email, phone, codeHash);
    }

    private static (string? Email, string? Phone, string Identity) NormalizePasswordResetContact(string? email, string? phone)
    {
        var hasEmail = !string.IsNullOrWhiteSpace(email);
        var hasPhone = !string.IsNullOrWhiteSpace(phone);
        if (hasEmail == hasPhone)
            throw new ArgumentException("Cần cung cấp chính xác một email hoặc số điện thoại để khôi phục mật khẩu.");

        if (hasEmail)
        {
            var normalizedEmail = email!.Trim();
            return (normalizedEmail, null, normalizedEmail.ToUpperInvariant());
        }

        var normalizedPhone = phone!.Trim();
        return (null, normalizedPhone, normalizedPhone);
    }

    private static string CreatePasswordResetCode()
        => RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6", System.Globalization.CultureInfo.InvariantCulture);

    private string HashPasswordResetCode(string identity, string code)
    {
        var secret = _configuration["Security:PasswordResetOtpKey"] ?? _configuration["Jwt:Secret"];
        if (string.IsNullOrWhiteSpace(secret) || Encoding.UTF8.GetByteCount(secret) < 32)
            throw new InvalidOperationException("Cần cấu hình Security:PasswordResetOtpKey hoặc Jwt:Secret tối thiểu 32 byte để xác thực mã khôi phục.");

        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
        var message = Encoding.UTF8.GetBytes($"{identity}:{code}");
        return Convert.ToHexString(hmac.ComputeHash(message));
    }

    public bool ResetPassword(ClinicResetPasswordRequest request)
    {
        if (!ClinicPasswordPolicy.IsValid(request.NewPassword))
            throw new ArgumentException(ClinicPasswordPolicy.ErrorMessage, nameof(request));
        var tokenHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(request.Token)));
        return _repository.ResetPassword(tokenHash, HashPassword(request.NewPassword));
    }

    public ClinicUserProfileModel? GetUserProfile(string accountId)
        => string.IsNullOrWhiteSpace(accountId) ? null : _repository.GetUserProfile(accountId);

    public bool UpdateUserAvatar(string accountId, string avatarDataUrl)
        => !string.IsNullOrWhiteSpace(accountId) && !string.IsNullOrWhiteSpace(avatarDataUrl)
            && _repository.UpdateUserAvatar(accountId, avatarDataUrl);

    public bool ChangePassword(string username, string currentPassword, string newPassword)
    {
        if (string.IsNullOrWhiteSpace(username) || string.IsNullOrEmpty(currentPassword)
            || !ClinicPasswordPolicy.IsValid(newPassword)
            || string.Equals(currentPassword, newPassword, StringComparison.Ordinal))
            return false;

        var account = _repository.GetAccountForAuthentication(username.Trim());
        if (account is null || !VerifyPassword(currentPassword, account.PasswordHash)) return false;
        return _repository.UpdatePasswordHash(account.AccountId, HashPassword(newPassword));
    }

    public List<ClinicNotificationModel> GetPendingNotifications() => _repository.GetPendingNotifications();
    public bool MarkNotificationSent(long id, bool sent) => _repository.MarkNotificationSent(id, sent);
    public bool DispatchDueReminders() => _repository.DispatchDueReminders();

    private static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 210_000, HashAlgorithmName.SHA256, 32);
        return $"pbkdf2-sha256$210000${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    private static bool VerifyPassword(string password, string storedHash)
    {
        if (storedHash.StartsWith("pbkdf2-sha256$", StringComparison.Ordinal))
        {
            var parts = storedHash.Split('$');
            if (parts.Length != 4 || !int.TryParse(parts[1], out var iterations) || iterations is < 100_000 or > 1_000_000) return false;
            try
            {
                var salt = Convert.FromBase64String(parts[2]);
                var expected = Convert.FromBase64String(parts[3]);
                if (salt.Length < 16 || expected.Length != 32) return false;
                var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, iterations, HashAlgorithmName.SHA256, expected.Length);
                return CryptographicOperations.FixedTimeEquals(actual, expected);
            }
            catch (Exception exception) when (exception is FormatException or ArgumentException) { return false; }
        }

        // Migrate legacy plaintext records on successful login; fresh seed data is already hashed.
        var supplied = System.Text.Encoding.UTF8.GetBytes(password);
        var legacy = System.Text.Encoding.UTF8.GetBytes(storedHash);
        return supplied.Length == legacy.Length && CryptographicOperations.FixedTimeEquals(supplied, legacy);
    }
    public List<ClinicAccountModel> GetPermissionAccounts() => _repository.GetPermissionAccounts();
    public List<ClinicStaffModel> GetStaff() => _repository.GetStaff();
    public bool CreateStaff(SaveClinicStaffRequest request) => _repository.CreateStaff(request);
    public bool UpdateStaff(string accountId, SaveClinicStaffRequest request) => _repository.UpdateStaff(accountId, request);
    public bool DeleteStaff(string accountId) => _repository.DeleteStaff(accountId);
    public bool SetAccountActive(string accountId, bool isActive, string changedBy)
        => _repository.SetAccountActive(accountId, isActive, changedBy);
    public List<ClinicPermissionModel> GetPermissions(string accountId) => _repository.GetPermissions(accountId);
    public List<ClinicAuditLogModel> GetAuditLogs(string? keyword = null, string? action = null, DateTime? from = null, DateTime? to = null)
        => _repository.GetAuditLogs(keyword, action, from, to);
    public List<ClinicDoctorRevenueModel> GetDoctorRevenue(DateTime from, DateTime to)
        => GetCachedReport($"doctor:{from:yyyyMMdd}:{to:yyyyMMdd}", () => _repository.GetDoctorRevenue(from, to));
    public List<ClinicDailyReportModel> GetDailyReport(DateTime? from, DateTime? to)
        => GetCachedReport($"daily:{from?.ToString("yyyyMMdd") ?? "all"}:{to?.ToString("yyyyMMdd") ?? "all"}",
            () => _repository.GetDailyReport(from, to));
    public List<ClinicAnalysisReportModel> GetAnalysisReport(string type, DateTime from, DateTime to)
        => GetCachedReport($"{type}:{from:yyyyMMdd}:{to:yyyyMMdd}", () => _repository.GetAnalysisReport(type, from, to));
    public List<ClinicInvoiceModel> GetPaidInvoicesByPaymentDate(DateTime from, DateTime to)
        => _repository.GetPaidInvoicesByPaymentDate(from, to);
    public bool WriteAuditLog(string actor, string action, string objectName, string? recordCode,
        string? oldValue = null, string? newValue = null, string? ipAddress = null, string? device = null)
        => _repository.WriteAuditLog(actor, action, objectName, recordCode, oldValue, newValue, ipAddress, device);

    private T GetCachedReport<T>(string key, Func<T> load)
    {
        var cacheKey = $"clinic:reports:v{ReportCacheVersion}:{key}";
        var cached = _cache.GetString(cacheKey);
        if (TryDeserializeCachedReport(cached, cacheKey, out T? cachedResult)) return cachedResult!;

        var separator = key.IndexOf(':');
        var reportFamily = separator < 0 ? key : key[..separator];
        lock (ReportCacheLocks.GetOrAdd(reportFamily, static _ => new object()))
        {
            // Another request may have populated the cache while this request waited.
            cacheKey = $"clinic:reports:v{ReportCacheVersion}:{key}";
            cached = _cache.GetString(cacheKey);
            if (TryDeserializeCachedReport(cached, cacheKey, out cachedResult)) return cachedResult!;

            var result = load();
            _cache.SetString(cacheKey, JsonSerializer.Serialize(result), new DistributedCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5)
            });
            return result;
        }
    }

    private bool TryDeserializeCachedReport<T>(string? cached, string cacheKey, out T? result)
    {
        result = default;
        if (string.IsNullOrEmpty(cached)) return false;

        try
        {
            result = JsonSerializer.Deserialize<T>(cached);
            return result is not null;
        }
        catch (JsonException)
        {
            _cache.Remove(cacheKey);
            return false;
        }
    }

    private static void InvalidateReportCache() => Interlocked.Increment(ref ReportCacheVersion);
    public bool UpdatePermission(string accountId, UpdateClinicPermissionRequest request) => _repository.UpdatePermission(accountId, request);
    public bool CreatePatient(SaveClinicPatientRequest request) => _repository.CreatePatient(request);
    public bool ImportPatients(IReadOnlyList<SaveClinicPatientRequest> patients) => _repository.ImportPatients(patients);
    public bool UpdatePatient(string id, SaveClinicPatientRequest request) => _repository.UpdatePatient(id, request);
    public bool DeletePatient(string id) => _repository.DeletePatient(id);
    public bool CreateDrug(SaveClinicDrugRequest request) { var saved = _repository.CreateDrug(request); InvalidateDrugCache(); return saved; }
    public bool UpdateDrug(string id, SaveClinicDrugRequest request) { var saved = _repository.UpdateDrug(id, request); InvalidateDrugCache(); return saved; }
    public bool DeleteDrug(string id) { var saved = _repository.DeleteDrug(id); InvalidateDrugCache(); return saved; }
    public bool MoveDrugStock(CreateClinicStockMovementRequest request, string changedBy)
    {
        var moved = _repository.MoveDrugStock(request, changedBy);
        InvalidateDrugCache();
        return moved;
    }

    private void InvalidateDrugCache()
    {
        lock (DrugCacheLock) _cache.Remove("clinic:drugs");
    }
    public bool CreateAppointment(SaveClinicAppointmentRequest request)
    {
        var created = _repository.CreateAppointment(request);
        if (created) InvalidateReportCache();
        return created;
    }
    public bool UpdateAppointment(string id, SaveClinicAppointmentRequest request)
    {
        var updated = _repository.UpdateAppointment(id, request);
        if (updated) InvalidateReportCache();
        return updated;
    }
    public bool DeleteAppointment(string id)
    {
        var deleted = _repository.DeleteAppointment(id);
        if (deleted) InvalidateReportCache();
        return deleted;
    }
    public bool ConfirmAppointment(string id, string doctor)
    {
        var confirmed = _repository.ConfirmAppointment(id, doctor);
        if (confirmed) InvalidateReportCache();
        return confirmed;
    }
    public bool ReceptionConfirmAppointment(string id)
    {
        var confirmed = _repository.ReceptionConfirmAppointment(id);
        if (confirmed)
        {
            InvalidateReportCache();
            InvalidateEncounterCache();
        }
        return confirmed;
    }
    public bool ReceptionRejectAppointment(string id)
    {
        var rejected = _repository.ReceptionRejectAppointment(id);
        if (rejected) InvalidateReportCache();
        return rejected;
    }
    public void InvalidateAppointmentCaches()
    {
        InvalidateReportCache();
        InvalidateEncounterCache();
    }
    public ClinicAppointmentModel? RejectAppointment(string id, string doctor, string? reason)
    {
        _repository.RejectAppointment(id, doctor, reason);
        InvalidateReportCache();
        return _repository.GetAppointment(id);
    }
    public string? CreatePatientAppointment(string patientId, SaveClinicAppointmentRequest request)
    {
        request.PatientId = patientId;
        request.Status = "Chờ xác nhận";
        var appointmentId = _repository.CreatePatientAppointment(request);
        if (!string.IsNullOrWhiteSpace(appointmentId)) InvalidateReportCache();
        return appointmentId;
    }
    public bool CreateEncounter(SaveClinicEncounterRequest request)
    {
        var created = _repository.CreateEncounter(request);
        InvalidateEncounterCache();
        return created;
    }
    public bool UpdateEncounter(string id, SaveClinicEncounterRequest request)
    {
        var updated = _repository.UpdateEncounter(id, request);
        InvalidateEncounterCache();
        return updated;
    }
    public bool DeleteEncounter(string id)
    {
        var deleted = _repository.DeleteEncounter(id);
        InvalidateEncounterCache();
        return deleted;
    }

    private void InvalidateEncounterCache()
    {
        lock (EncounterCacheLock) _cache.Remove("clinic:encounters:all");
    }

    private void InvalidatePrescriptionCache()
    {
        lock (PrescriptionCacheLock) _cache.Remove("clinic:prescriptions:all");
    }
}
