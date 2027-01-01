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
    public ClinicPagedResponse<ClinicPatientModel> GetPatients(int page, int pageSize) => _repository.GetPatients(page, pageSize);
    public ClinicPatientModel? GetPatient(string id) => _repository.GetPatient(id);
    public List<ClinicClinicalTestModel> GetClinicalTests(string patientId, string? encounterId = null) => _repository.GetClinicalTests(patientId, encounterId);
    public bool CreateClinicalTest(CreateClinicClinicalTestRequest request, string doctor) => _repository.CreateClinicalTest(request, doctor);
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
    public bool DeletePrescription(string id)
    {
        var deleted = _repository.DeletePrescription(id);
        InvalidatePrescriptionCache();
        InvalidateReportCache();
        return deleted;
    }
    public string SettlePrescription(string id, string paymentMethod, string pharmacist)
    {
        var invoiceId = _repository.SettlePrescription(id, paymentMethod, pharmacist);
        InvalidatePrescriptionCache();
        InvalidateDrugCache();
        InvalidateReportCache();
        return invoiceId;
    }
    public List<ClinicInvoiceModel> GetInvoices(
        string? patientId = null, string? keyword = null, string? status = null, DateTime? from = null, DateTime? to = null)
        => _repository.GetInvoices(patientId, keyword, status, from, to);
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
    public bool PayInvoice(string id, string paymentMethod)
    {
        var paid = _repository.PayInvoice(id, paymentMethod);
        InvalidatePrescriptionCache();
        if (paid) InvalidateReportCache();
        return paid;
    }
    public bool DispensePrescription(string id, string pharmacist)
    {
        var dispensed = _repository.DispensePrescription(id, pharmacist);
        InvalidatePrescriptionCache();
        InvalidateDrugCache();
        return dispensed;
    }
    public bool MarkPrescriptionNotDispensed(string id, string pharmacist)
    {
        var changed = _repository.MarkPrescriptionNotDispensed(id, pharmacist);
        if (changed) InvalidatePrescriptionCache();
        return changed;
    }
    public List<DrugShortageModel> GetPrescriptionShortages(string id) => _repository.GetPrescriptionShortages(id);
    public bool SetPrescriptionWaiting(string id, string status, string pharmacist)
    {
        var changed = _repository.SetPrescriptionWaiting(id, status, pharmacist);
        if (changed) InvalidatePrescriptionCache();
        return changed;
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
        return new ClinicLoginResponse(account.AccountId, account.Username, account.DisplayName, account.Role,
            accessToken, expiresAt, _repository.GetPermissions(account.AccountId));
    }

    public bool RegisterPatient(ClinicPatientRegistrationRequest request)
    {
        if (!ClinicPasswordPolicy.IsValid(request.Password))
            throw new ArgumentException(ClinicPasswordPolicy.ErrorMessage, nameof(request));
        var citizenId = request.CitizenId?.Trim() ?? "";
        if (citizenId.Length is not (9 or 12) || !citizenId.All(char.IsDigit))
            throw new ArgumentException("CCCD phải gồm 9 hoặc 12 chữ số.", nameof(request));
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

    public bool UpdateStaffProfile(string accountId, UpdateStaffProfileRequest request) => _repository.UpdateStaffProfile(accountId, request);
    public ClinicUserProfileModel? GetUserProfile(string accountId)
        => string.IsNullOrWhiteSpace(accountId) ? null : _repository.GetUserProfile(accountId);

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
    public ClinicReminderModel? SetAppointmentReminder(string appointmentId, string patientId, string channel)
        => _repository.SetAppointmentReminder(appointmentId, patientId, channel);
    public bool UpdateOwnProfile(string patientId, UpdateOwnProfileRequest request)
        => _repository.UpdateOwnProfile(patientId, request);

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
    public List<ClinicDailyReportModel> GetDailyReport(DateTime? from, DateTime? to)
        => GetCachedReport($"daily:{from?.ToString("yyyyMMdd") ?? "all"}:{to?.ToString("yyyyMMdd") ?? "all"}",
            () => _repository.GetDailyReport(from, to));
    public ClinicReportAllModel GetAllReports() => GetCachedReport("all", () => new ClinicReportAllModel
    {
        Days = _repository.GetDailyReport(null, null),
        Invoices = _repository.GetPaidInvoicesByPaymentDate(new DateTime(2000, 1, 1), new DateTime(2100, 1, 1)),
        Analysis = new[] { "revenue-by-doctor", "revenue-by-service", "no-show-rate", "top-drugs" }
            .ToDictionary(type => type, type => _repository.GetAnalysisByDay(type))
    });
    public List<ClinicInvoiceModel> GetPaidInvoicesByPaymentDate(DateTime from, DateTime to)
        => _repository.GetPaidInvoicesByPaymentDate(from, to);
    public bool WriteAuditLog(string actor, string action, string objectName, string? recordCode) => _repository.WriteAuditLog(actor, action, objectName, recordCode);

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
    public ClinicPatientLookupModel? FindPatientByCitizenId(string citizenId) => _repository.FindPatientByCitizenId(citizenId);
    public ClinicPatientCreationResult? CreatePatient(SaveClinicPatientRequest request)
    {
        request.Name = request.Name?.Trim() ?? "";
        request.CitizenId = request.CitizenId?.Trim() ?? "";
        if (string.IsNullOrWhiteSpace(request.Name))
            throw new ArgumentException("Họ tên bệnh nhân là bắt buộc.", nameof(request));
        if (string.IsNullOrWhiteSpace(request.CitizenId))
            throw new ArgumentException("CCCD là bắt buộc.", nameof(request));
        if (!request.CitizenId.All(char.IsDigit) || request.CitizenId.Length is not (9 or 12))
            throw new ArgumentException("CCCD phải gồm 9 hoặc 12 chữ số.", nameof(request));

        var username = $"bn{Guid.NewGuid():N}"[..14];
        var temporaryPassword = $"Yuna@{RandomNumberGenerator.GetInt32(100000, 999999)}";
        return _repository.CreatePatient(request, username, HashPassword(temporaryPassword), temporaryPassword);
    }
    public bool ImportPatients(IReadOnlyList<SaveClinicPatientRequest> patients) => _repository.ImportPatients(patients);
    public bool UpdatePatient(string id, SaveClinicPatientRequest request) => _repository.UpdatePatient(id, request);
    public bool DeletePatient(string id) { var deleted = _repository.DeletePatient(id); InvalidateAllCaches(); return deleted; }
    public List<ClinicTrashModel> GetTrash() => _repository.GetTrash();
    public bool RestoreTrash(int id) { var restored = _repository.RestoreTrash(id); InvalidateAllCaches(); return restored; }
    public bool PurgeTrash() { var purged = _repository.PurgeTrash(); InvalidateAllCaches(); return purged; }
    private void InvalidateAllCaches()
    {
        InvalidateDrugCache();
        InvalidateEncounterCache();
        InvalidatePrescriptionCache();
        InvalidateReportCache();
    }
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
    public bool UpdatePatientAppointment(string id, string patientId, SaveClinicAppointmentRequest request)
    {
        request.PatientId = patientId;
        var updated = _repository.UpdatePatientAppointment(id, patientId, request);
        if (updated) InvalidateReportCache();
        return updated;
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
        if (deleted) InvalidateAllCaches();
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
    public bool MarkAppointmentAbsent(string id)
    {
        var changed = _repository.MarkAppointmentAbsent(id);
        InvalidateReportCache();
        return changed;
    }
    public bool UndoReception(string id)
    {
        var changed = _repository.UndoReception(id);
        InvalidateReportCache();
        InvalidateEncounterCache();
        return changed;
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
        request.Status = "Đã đặt lịch";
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
        if (deleted) InvalidateAllCaches();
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
