using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;

namespace PhongKham.Model;

public static class ClinicPasswordPolicy
{
    public const string Pattern = @"^(?=.{8,16}\z)(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).+\z";
    public const string ErrorMessage = "Mật khẩu phải dài 8–16 ký tự và có chữ hoa, chữ thường, số, ký tự đặc biệt.";
    public static bool IsValid(string? password)
        => password is not null && Regex.IsMatch(password, Pattern, RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(250));
}

public sealed class ClinicAppointmentModel
{
    public bool CanUndo { get; set; }
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string PatientCode { get; set; } = "";
    public string PatientName { get; set; } = "";
    public string PatientPhone { get; set; } = "";
    public string PatientEmail { get; set; } = "";
    public DateTime StartAt { get; set; }
    public DateTime BookedAt { get; set; }
    public string Specialty { get; set; } = "";
    public string Doctor { get; set; } = "";
    public string Reason { get; set; } = "";
    public string ServiceSummary { get; set; } = "";
    public decimal ServiceTotal { get; set; }
    public string ServiceCodes { get; set; } = "";
    public string Status { get; set; } = "";
}

public sealed class ClinicPatientModel
{
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string CitizenId { get; set; } = "";
    public DateTime? DateOfBirth { get; set; }
    public string Gender { get; set; } = "";
    public string Phone { get; set; } = "";
    public string EmergencyContactName { get; set; } = "";
    public string EmergencyContactPhone { get; set; } = "";
    public string Email { get; set; } = "";
    public string Address { get; set; } = "";
    public string History { get; set; } = "";
    public string Allergy { get; set; } = "";
}

public sealed class ClinicPatientHistoryModel
{
    public long Id { get; set; }
    public string PatientId { get; set; } = "";
    public string Action { get; set; } = "";
    public string HoTen { get; set; } = "";
    public DateTime? NgaySinh { get; set; }
    public string GioiTinh { get; set; } = "";
    public string Phone { get; set; } = "";
    public string EmergencyContactName { get; set; } = "";
    public string EmergencyContactPhone { get; set; } = "";
    public string Email { get; set; } = "";
    public string DiaChi { get; set; } = "";
    public string TienSu { get; set; } = "";
    public string DiUng { get; set; } = "";
    public string ChangedBy { get; set; } = "";
    public DateTime ChangedAt { get; set; }
}

public sealed class ClinicClinicalTestModel
{
    public string Id { get; set; } = "";
    public string EncounterId { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string Type { get; set; } = "";
    public string Order { get; set; } = "";
    public string Result { get; set; } = "";
    public string Unit { get; set; } = "";
    public string Status { get; set; } = "";
    public DateTime OrderedAt { get; set; }
    public DateTime? PerformedAt { get; set; }
    public string PerformedBy { get; set; } = "";
    public string ResultFile { get; set; } = "";
}

public sealed class CreateClinicClinicalTestRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("MaLanKham"), PhongKham.Model.TenCu("encounterId")] public string EncounterId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("MaBenhNhan"), PhongKham.Model.TenCu("patientId")] public string PatientId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("LoaiXetNghiem"), PhongKham.Model.TenCu("type")] public string Type { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("ChiDinh"), PhongKham.Model.TenCu("order")] public string Order { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("Gia"), PhongKham.Model.TenCu("price")] public decimal Price { get; set; }
}

public sealed class ClinicDrugModel
{
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string ActiveIngredient { get; set; } = "";
    public string Strength { get; set; } = "";
    public string Unit { get; set; } = "";
    public int Stock { get; set; }
    public DateTime? ExpiryDate { get; set; }
    public decimal Price { get; set; }
    public bool IsActive { get; set; }
}

public sealed class ClinicEncounterModel
{
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string PatientCode { get; set; } = "";
    public string PatientName { get; set; } = "";
    public string? AppointmentId { get; set; }
    public DateTime ExaminedAt { get; set; }
    public string Doctor { get; set; } = "";
    public string Symptoms { get; set; } = "";
    public string Diagnosis { get; set; } = "";
    public int? Pulse { get; set; }
    public string BloodPressure { get; set; } = "";
    public decimal? Temperature { get; set; }
    public string Advice { get; set; } = "";
    public string Status { get; set; } = "";
    public string History { get; set; } = "";
    public string Allergy { get; set; } = "";
}

public sealed class ClinicPrescriptionModel
{
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string PatientName { get; set; } = "";
    public DateTime PrescribedAt { get; set; }
    public string Doctor { get; set; } = "";
    public string Diagnosis { get; set; } = "";
    public string Instructions { get; set; } = "";
    public string Status { get; set; } = "";
    public string PaymentStatus { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string EncounterId { get; set; } = "";
    public string PatientCode { get; set; } = "";
    public DateTime? PatientDateOfBirth { get; set; }
    public string PatientGender { get; set; } = "";
    public string PatientPhone { get; set; } = "";
    public string MedicationSummary { get; set; } = "";
    public decimal TotalPrice { get; set; }
    public List<ClinicPrescriptionItemModel> Items { get; set; } = new();
}

public sealed class ClinicPrescriptionItemModel
{
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string DrugId { get; set; } = "";
    public string DrugCode { get; set; } = "";
    public string DrugName { get; set; } = "";
    public string Strength { get; set; } = "";
    public string Unit { get; set; } = "";
    public decimal Price { get; set; }
    public int Quantity { get; set; }
    public string Dosage { get; set; } = "";
    public string Route { get; set; } = "";
    public int Days { get; set; }
}

public sealed class ClinicInvoiceModel
{
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string PatientName { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public decimal Total { get; set; }
    public string Status { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string PatientCode { get; set; } = "";
    public string? EncounterId { get; set; }
    public string EncounterCode { get; set; } = "";
    public decimal ExaminationFee { get; set; }
    public decimal MedicineFee { get; set; }
    public decimal ServiceFee { get; set; }
    public string PaymentMethod { get; set; } = "";
    public string Diagnosis { get; set; } = "";
    public List<ClinicInvoiceItemModel> Items { get; set; } = new();
}

public sealed class ClinicInvoiceItemModel
{
    public string Id { get; set; } = "";
    public string DrugId { get; set; } = "";
    public string DrugCode { get; set; } = "";
    public string Description { get; set; } = "";
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal LineTotal { get; set; }
}

public sealed class CreateClinicInvoiceRequest
{
    [Required] [System.Text.Json.Serialization.JsonPropertyName("MaBenhNhan"), PhongKham.Model.TenCu("patientId")] public string PatientId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("MaLanKham"), PhongKham.Model.TenCu("encounterId")] public string? EncounterId { get; set; }
    [Range(typeof(decimal), "0", "1000000000")] [System.Text.Json.Serialization.JsonPropertyName("TienKham"), PhongKham.Model.TenCu("examinationFee")] public decimal ExaminationFee { get; set; }
}

public sealed class PayClinicInvoiceRequest
{
    [Required, MaxLength(50)] [System.Text.Json.Serialization.JsonPropertyName("PhuongThucThanhToan"), PhongKham.Model.TenCu("paymentMethod")] public string PaymentMethod { get; set; } = "";
}

public sealed class CreateClinicPrescriptionRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("MaLanKham"), PhongKham.Model.TenCu("encounterId")] public string EncounterId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("MaBenhNhan"), PhongKham.Model.TenCu("patientId")] public string PatientId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("BacSi"), PhongKham.Model.TenCu("doctor")] public string Doctor { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("ChanDoan"), PhongKham.Model.TenCu("diagnosis")] public string? Diagnosis { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("LoiDan"), PhongKham.Model.TenCu("instructions")] public string? Instructions { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("DanhSachThuoc"), PhongKham.Model.TenCu("items")] public List<CreateClinicPrescriptionItemRequest> Items { get; set; } = new();
}

public sealed class SettleClinicPrescriptionRequest
{
    [Required, MaxLength(50)] [System.Text.Json.Serialization.JsonPropertyName("PhuongThucThanhToan"), PhongKham.Model.TenCu("paymentMethod")] public string PaymentMethod { get; set; } = "";
}

public sealed class CreateClinicPrescriptionItemRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("MaThuoc"), PhongKham.Model.TenCu("drugId")] public string DrugId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("SoLuong"), PhongKham.Model.TenCu("quantity")] public int Quantity { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("LieuDung"), PhongKham.Model.TenCu("dosage")] public string Dosage { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("DuongDung"), PhongKham.Model.TenCu("route")] public string Route { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("SoNgayDung"), PhongKham.Model.TenCu("days")] public int Days { get; set; }
}

public sealed class ClinicPagedResponse<T>
{
    public IReadOnlyList<T> Items { get; init; } = Array.Empty<T>();
    public long TotalItems { get; init; }
    public int Page { get; init; }
    public int PageSize { get; init; }
}

public sealed record ClinicLoginRequest
{
    [Required, MaxLength(50)]
    [System.Text.Json.Serialization.JsonPropertyName("username"), PhongKham.Model.TenCu("TenDangNhap")] public required string Username { get; init; }

    [Required, MaxLength(255)]
    [System.Text.Json.Serialization.JsonPropertyName("password"), PhongKham.Model.TenCu("MatKhau")] public required string Password { get; init; }
}

public sealed record ClinicPatientRegistrationRequest
{
    [Required, MaxLength(150)] [System.Text.Json.Serialization.JsonPropertyName("HoTen"), PhongKham.Model.TenCu("name")] public required string Name { get; init; }
    [Required, RegularExpression(@"^(?:[0-9]{9}|[0-9]{12})$", ErrorMessage = "CCCD phải gồm 9 hoặc 12 chữ số.")]
    [System.Text.Json.Serialization.JsonPropertyName("CCCD"), PhongKham.Model.TenCu("citizenId")] public required string CitizenId { get; init; }
    [Required, EmailAddress, MaxLength(150)] [System.Text.Json.Serialization.JsonPropertyName("Email"), PhongKham.Model.TenCu("email")] public required string Email { get; init; }
    [Required, Phone, MaxLength(20)] [System.Text.Json.Serialization.JsonPropertyName("SoDienThoai"), PhongKham.Model.TenCu("phone")] public required string Phone { get; init; }
    [Required, MinLength(3), MaxLength(50)] [System.Text.Json.Serialization.JsonPropertyName("username"), PhongKham.Model.TenCu("TenDangNhap")] public required string Username { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    [System.Text.Json.Serialization.JsonPropertyName("password"), PhongKham.Model.TenCu("MatKhau")] public required string Password { get; init; }
}

public sealed record ClinicForgotPasswordRequest
{
    [Required, EmailAddress, MaxLength(150)] [System.Text.Json.Serialization.JsonPropertyName("Email"), PhongKham.Model.TenCu("email")] public required string Email { get; init; }
}

public sealed record ClinicForgotPasswordPhoneRequest
{
    [Required, Phone, MaxLength(20)] [System.Text.Json.Serialization.JsonPropertyName("SoDienThoai"), PhongKham.Model.TenCu("phone")] public required string Phone { get; init; }
}

public sealed record ClinicForgotPasswordResponse(bool EmailExists, string Message);
public sealed record ClinicForgotPasswordPhoneResponse(bool PhoneExists, string Message);

public sealed record ClinicResetPasswordRequest
{
    [Required, MinLength(32), MaxLength(128)] [System.Text.Json.Serialization.JsonPropertyName("MaDatLai"), PhongKham.Model.TenCu("token")] public required string Token { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    [System.Text.Json.Serialization.JsonPropertyName("MatKhauMoi"), PhongKham.Model.TenCu("newPassword")] public required string NewPassword { get; init; }
}

public sealed record ClinicResetPasswordByCodeRequest
{
    [EmailAddress, MaxLength(150)] [System.Text.Json.Serialization.JsonPropertyName("Email"), PhongKham.Model.TenCu("email")] public string? Email { get; init; }
    [Phone, MaxLength(20)] [System.Text.Json.Serialization.JsonPropertyName("SoDienThoai"), PhongKham.Model.TenCu("phone")] public string? Phone { get; init; }
    [Required, StringLength(6, MinimumLength = 6), RegularExpression("^[0-9]{6}$")] [System.Text.Json.Serialization.JsonPropertyName("MaXacMinh"), PhongKham.Model.TenCu("code")] public required string Code { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    [System.Text.Json.Serialization.JsonPropertyName("MatKhauMoi"), PhongKham.Model.TenCu("newPassword")] public required string NewPassword { get; init; }
}

public sealed record ClinicVerifyPasswordResetCodeRequest
{
    [EmailAddress, MaxLength(150)] [System.Text.Json.Serialization.JsonPropertyName("Email"), PhongKham.Model.TenCu("email")] public string? Email { get; init; }
    [Phone, MaxLength(20)] [System.Text.Json.Serialization.JsonPropertyName("SoDienThoai"), PhongKham.Model.TenCu("phone")] public string? Phone { get; init; }
    [Required, StringLength(6, MinimumLength = 6), RegularExpression("^[0-9]{6}$")] [System.Text.Json.Serialization.JsonPropertyName("MaXacMinh"), PhongKham.Model.TenCu("code")] public required string Code { get; init; }
}

public sealed record ClinicPasswordResetCodeResponse(bool Valid, string Message);

public sealed class ClinicNotificationModel
{
    public long Id { get; set; }
    public string Channel { get; set; } = "EMAIL";
    public string Recipient { get; set; } = "";
    public string Subject { get; set; } = "";
    public string Body { get; set; } = "";
    // Chỉ có với tin gắn với lịch hẹn, dùng để dựng mẫu email.
    public string? PatientName { get; set; }
    public string? AppointmentCode { get; set; }
    public string? Specialty { get; set; }
    public DateTime? StartAt { get; set; }
    public string? Doctor { get; set; }
    public string? ServiceSummary { get; set; }
}

public sealed class DrugShortageModel
{
    public string DrugName { get; set; } = "";
    public int Needed { get; set; }
    public int InStock { get; set; }
}

public sealed class HandleShortageRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("CachXuLy"), PhongKham.Model.TenCu("action")] public string Action { get; set; } = "";
}

public sealed class ClinicAuthenticatedAccount
{
    public string AccountId { get; set; } = "";
    public string Username { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string Role { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string PasswordHash { get; set; } = "";
}

public sealed record ClinicLoginResponse(
    string AccountId,
    string Username,
    string DisplayName,
    string Role,
    string AccessToken,
    DateTimeOffset ExpiresAt,
    IReadOnlyList<ClinicPermissionModel> Permissions);

public sealed class ClinicServiceModel
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Group { get; set; } = "";
    public decimal Price { get; set; }
    public bool IsActive { get; set; }
    public string Specialty { get; set; } = "";
}

public sealed class ClinicSpecialtyModel
{
    public string Name { get; set; } = "";
    public string Doctors { get; set; } = "";
}

public sealed record ClinicCurrentUserResponse(
    string AccountId,
    string Username,
    string DisplayName,
    string Role,
    IReadOnlyList<ClinicPermissionModel> Permissions);

public sealed class ClinicUserProfileModel
{
    public string CitizenId { get; set; } = "";
    public string AccountId { get; set; } = "";
    public string Username { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Role { get; set; } = "";
    public string Department { get; set; } = "";
    public string Position { get; set; } = "";
    public string Degree { get; set; } = "";
    public DateTime? DateOfBirth { get; set; }
    public string Gender { get; set; } = "";
    public string Address { get; set; } = "";
    public string LicenseNumber { get; set; } = "";
    public int? ExperienceYears { get; set; }
    public string Biography { get; set; } = "";
}

public sealed class UpdateStaffProfileRequest
{
    [Required(ErrorMessage = "Vui lòng nhập họ tên."), StringLength(150, MinimumLength = 2, ErrorMessage = "Họ tên từ 2 đến 150 ký tự.")]
    [System.Text.Json.Serialization.JsonPropertyName("HoTen"), PhongKham.Model.TenCu("name")] public string Name { get; set; } = "";
    [RegularExpression(@"^(0\d{9})?$", ErrorMessage = "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.")]
    [System.Text.Json.Serialization.JsonPropertyName("SoDienThoai"), PhongKham.Model.TenCu("phone")] public string? Phone { get; set; }
    [RegularExpression(@"^([^@\s]+@[^@\s]+\.[^@\s]+)?$", ErrorMessage = "Email không hợp lệ."), MaxLength(150)]
    [System.Text.Json.Serialization.JsonPropertyName("Email"), PhongKham.Model.TenCu("email")] public string? Email { get; set; }
}

public sealed class ClinicChangePasswordRequest
{
    [Required, MaxLength(128)]
    [System.Text.Json.Serialization.JsonPropertyName("MatKhauHienTai"), PhongKham.Model.TenCu("currentPassword")] public string CurrentPassword { get; set; } = "";

    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    [System.Text.Json.Serialization.JsonPropertyName("MatKhauMoi"), PhongKham.Model.TenCu("newPassword")] public string NewPassword { get; set; } = "";
}

public sealed class ClinicAccountModel
{
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string Username { get; set; } = "";
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";
    public bool IsActive { get; set; }
    public string Role { get; set; } = "";
    public string Position { get; set; } = "";
    public string Department { get; set; } = "";
    public string PatientCode { get; set; } = "";
}

public sealed class ClinicStaffModel
{
    public string CitizenId { get; set; } = "";
    public string Id { get; set; } = "";
    public string AccountId { get; set; } = "";
    public string Username { get; set; } = "";
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";
    public bool IsActive { get; set; }
    public string Role { get; set; } = "";
    public string Position { get; set; } = "";
    public string Department { get; set; } = "";
    public DateTime? StartDate { get; set; }
    public bool IsWorking { get; set; }
    public string Degree { get; set; } = "";
    public DateTime? DateOfBirth { get; set; }
    public string Gender { get; set; } = "";
    public string Address { get; set; } = "";
    public string LicenseNumber { get; set; } = "";
    public int? ExperienceYears { get; set; }
    public string Biography { get; set; } = "";
}

public sealed class SaveClinicStaffRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("CCCD"), PhongKham.Model.TenCu("citizenId")] public string? CitizenId { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("MaTaiKhoan"), PhongKham.Model.TenCu("accountId")] public string AccountId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("HoTen"), PhongKham.Model.TenCu("name")] public string Name { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("Email"), PhongKham.Model.TenCu("email")] public string Email { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("SoDienThoai"), PhongKham.Model.TenCu("phone")] public string Phone { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("ChucDanh"), PhongKham.Model.TenCu("position")] public string Position { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("BoPhan"), PhongKham.Model.TenCu("department")] public string Department { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("NgayVaoLam"), PhongKham.Model.TenCu("startDate")] public DateTime? StartDate { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("DangLamViec"), PhongKham.Model.TenCu("isWorking")] public bool IsWorking { get; set; } = true;
    [MaxLength(100, ErrorMessage = "Học vị tối đa 100 ký tự.")]
    [System.Text.Json.Serialization.JsonPropertyName("HocVi"), PhongKham.Model.TenCu("degree")] public string? Degree { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("NgaySinh"), PhongKham.Model.TenCu("dateOfBirth")] public DateTime? DateOfBirth { get; set; }
    [MaxLength(10, ErrorMessage = "Giới tính không hợp lệ.")]
    [System.Text.Json.Serialization.JsonPropertyName("GioiTinh"), PhongKham.Model.TenCu("gender")] public string? Gender { get; set; }
    [MaxLength(250, ErrorMessage = "Địa chỉ tối đa 250 ký tự.")]
    [System.Text.Json.Serialization.JsonPropertyName("DiaChi"), PhongKham.Model.TenCu("address")] public string? Address { get; set; }
    [MaxLength(50, ErrorMessage = "Số chứng chỉ hành nghề tối đa 50 ký tự.")]
    [System.Text.Json.Serialization.JsonPropertyName("ChungChiHanhNghe"), PhongKham.Model.TenCu("licenseNumber")] public string? LicenseNumber { get; set; }
    [Range(0, 80, ErrorMessage = "Số năm kinh nghiệm từ 0 đến 80.")]
    [System.Text.Json.Serialization.JsonPropertyName("SoNamKinhNghiem"), PhongKham.Model.TenCu("experienceYears")] public int? ExperienceYears { get; set; }
    [MaxLength(1000, ErrorMessage = "Giới thiệu tối đa 1000 ký tự.")]
    [System.Text.Json.Serialization.JsonPropertyName("GioiThieu"), PhongKham.Model.TenCu("biography")] public string? Biography { get; set; }
}

public sealed class ClinicPermissionModel
{
    public bool IsCustom { get; set; }
    public string Feature { get; set; } = "";
    public bool CanView { get; set; }
    public bool CanCreate { get; set; }
    public bool CanEdit { get; set; }
    public bool CanDelete { get; set; }
}

public sealed class ClinicAuditLogModel
{
    public long Id { get; set; }
    public string Actor { get; set; } = "";
    public string Action { get; set; } = "";
    public string ObjectName { get; set; } = "";
    public string RecordCode { get; set; } = "";
    public DateTime CreatedAt { get; set; }
}

public sealed class ClinicDoctorRevenueModel
{
    public string Doctor { get; set; } = "";
    public long InvoiceCount { get; set; }
    public decimal ExaminationFee { get; set; }
    public decimal MedicineFee { get; set; }
    public decimal ServiceFee { get; set; }
    public decimal Total { get; set; }
}

public sealed class ClinicDailyReportModel
{
    public DateTime Day { get; set; }
    public decimal Revenue { get; set; }
    public decimal Paid { get; set; }
    public long Encounters { get; set; }
    public long Prescriptions { get; set; }
}

public sealed class ClinicReportAllModel
{
    public List<ClinicDailyReportModel> Days { get; set; } = [];
    public List<ClinicInvoiceModel> Invoices { get; set; } = [];
    public Dictionary<string, List<ClinicAnalysisReportModel>> Analysis { get; set; } = [];
}

public sealed class ClinicAnalysisReportModel
{
    public DateTime? Day { get; set; }
    public string Label { get; set; } = "";
    public long Count { get; set; }
    public decimal Amount { get; set; }
    public decimal Rate { get; set; }
    public decimal ExaminationFee { get; set; }
    public decimal MedicineFee { get; set; }
    public decimal ServiceFee { get; set; }
    public decimal Total { get; set; }
}

public sealed class UpdateClinicPermissionRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("ChucNang"), PhongKham.Model.TenCu("feature")] public string Feature { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("DuocXem"), PhongKham.Model.TenCu("canView")] public bool CanView { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("DuocThem"), PhongKham.Model.TenCu("canCreate")] public bool CanCreate { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("DuocSua"), PhongKham.Model.TenCu("canEdit")] public bool CanEdit { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("DuocXoa"), PhongKham.Model.TenCu("canDelete")] public bool CanDelete { get; set; }
}

public sealed class UpdateClinicAccountStatusRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("DangHoatDong"), PhongKham.Model.TenCu("isActive")] public bool IsActive { get; set; }
}

public sealed class SaveClinicPatientRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("HoTen"), PhongKham.Model.TenCu("name")] public string Name { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("CCCD"), PhongKham.Model.TenCu("citizenId")] public string CitizenId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("NgaySinh"), PhongKham.Model.TenCu("dateOfBirth")] public DateTime? DateOfBirth { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("GioiTinh"), PhongKham.Model.TenCu("gender")] public string Gender { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("SoDienThoai"), PhongKham.Model.TenCu("phone")] public string Phone { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("LienHeKhanCapHoTen"), PhongKham.Model.TenCu("emergencyContactName")] public string EmergencyContactName { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("LienHeKhanCapSoDienThoai"), PhongKham.Model.TenCu("emergencyContactPhone")] public string EmergencyContactPhone { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("Email"), PhongKham.Model.TenCu("email")] public string Email { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("DiaChi"), PhongKham.Model.TenCu("address")] public string Address { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("TienSu"), PhongKham.Model.TenCu("history")] public string History { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("DiUng"), PhongKham.Model.TenCu("allergy")] public string Allergy { get; set; } = "";
}

public sealed class ClinicPatientCreationResult
{
    public string PatientId { get; set; } = "";
    public string Username { get; set; } = "";
    public bool AccountCreated { get; set; }
    public string TemporaryPassword { get; set; } = "";
}

public sealed class SaveClinicDrugRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("TenThuoc"), PhongKham.Model.TenCu("name")] public string Name { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("HoatChat"), PhongKham.Model.TenCu("activeIngredient")] public string ActiveIngredient { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("HamLuong"), PhongKham.Model.TenCu("strength")] public string Strength { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("DonViTinh"), PhongKham.Model.TenCu("unit")] public string Unit { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("SoLuongTon"), PhongKham.Model.TenCu("stock")] public int Stock { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("HanSuDung"), PhongKham.Model.TenCu("expiryDate")] public DateTime? ExpiryDate { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("DonGia"), PhongKham.Model.TenCu("price")] public decimal Price { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("DangHoatDong"), PhongKham.Model.TenCu("isActive")] public bool IsActive { get; set; } = true;
}

public sealed record CreateClinicStockMovementRequest
{
    [Required, StringLength(30)]
    [System.Text.Json.Serialization.JsonPropertyName("MaThuoc"), PhongKham.Model.TenCu("drugId")] public required string DrugId { get; init; }

    [Required, RegularExpression("^(NHAP|XUAT)$")]
    [System.Text.Json.Serialization.JsonPropertyName("LoaiGiaoDich"), PhongKham.Model.TenCu("type")] public required string Type { get; init; }

    [Range(1, 1000000)]
    [System.Text.Json.Serialization.JsonPropertyName("SoLuong"), PhongKham.Model.TenCu("quantity")] public int Quantity { get; init; }

    [Required, StringLength(300)]
    [System.Text.Json.Serialization.JsonPropertyName("LyDo"), PhongKham.Model.TenCu("reason")] public required string Reason { get; init; }
}

public sealed class AppointmentReminderRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("Kenh"), PhongKham.Model.TenCu("channel")] public string Channel { get; set; } = "";
}

public sealed class ClinicReminderModel
{
    public string Channel { get; set; } = "";
    public string Recipient { get; set; } = "";
    public DateTime SendAt { get; set; }
}

// Bệnh nhân tự sửa hồ sơ: cố ý không có CCCD.
public sealed class UpdateOwnProfileRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("HoTen"), PhongKham.Model.TenCu("name")] public string Name { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("NgaySinh"), PhongKham.Model.TenCu("dateOfBirth")] public DateTime? DateOfBirth { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("SoDienThoai"), PhongKham.Model.TenCu("phone")] public string Phone { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("Email"), PhongKham.Model.TenCu("email")] public string Email { get; set; } = "";
}

public sealed class LookupClinicPatientRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("CCCD"), PhongKham.Model.TenCu("citizenId")] public string CitizenId { get; set; } = "";
}

// Hồ sơ lễ tân tra theo CCCD; Username rỗng nghĩa là hồ sơ chưa có tài khoản.
public sealed class ClinicPatientLookupModel
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string CitizenId { get; set; } = "";
    public DateTime? DateOfBirth { get; set; }
    public string Gender { get; set; } = "";
    public string Phone { get; set; } = "";
    public string EmergencyContactName { get; set; } = "";
    public string EmergencyContactPhone { get; set; } = "";
    public string Email { get; set; } = "";
    public string Address { get; set; } = "";
    public string History { get; set; } = "";
    public string Allergy { get; set; } = "";
    public string Username { get; set; } = "";
}

public sealed class SaveClinicAppointmentRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("MaBenhNhan"), PhongKham.Model.TenCu("patientId")] public string PatientId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("ChuyenKhoa"), PhongKham.Model.TenCu("specialty")] public string Specialty { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("ThoiGianHen"), PhongKham.Model.TenCu("startAt")] public DateTime StartAt { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("LyDoKham"), PhongKham.Model.TenCu("reason")] public string Reason { get; set; } = "";
    // Dịch vụ bệnh nhân chọn lúc đặt lịch; giá luôn được lấy từ bảng DichVu ở server.
    [System.Text.Json.Serialization.JsonPropertyName("DanhSachDichVu"), PhongKham.Model.TenCu("serviceIds")] public List<string> ServiceIds { get; set; } = new();
    [System.Text.Json.Serialization.JsonPropertyName("TrangThai"), PhongKham.Model.TenCu("status")] public string Status { get; set; } = "Đã đặt lịch";
}

public sealed class SaveClinicEncounterRequest
{
    [System.Text.Json.Serialization.JsonPropertyName("MaBenhNhan"), PhongKham.Model.TenCu("patientId")] public string PatientId { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("MaLichHen"), PhongKham.Model.TenCu("appointmentId")] public string? AppointmentId { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("BacSi"), PhongKham.Model.TenCu("doctor")] public string Doctor { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("TrieuChung"), PhongKham.Model.TenCu("symptoms")] public string Symptoms { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("ChanDoan"), PhongKham.Model.TenCu("diagnosis")] public string Diagnosis { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("Mach"), PhongKham.Model.TenCu("pulse")] public int? Pulse { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("HuyetAp"), PhongKham.Model.TenCu("bloodPressure")] public string BloodPressure { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("NhietDo"), PhongKham.Model.TenCu("temperature")] public decimal? Temperature { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("LoiDan"), PhongKham.Model.TenCu("advice")] public string Advice { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("TrangThai"), PhongKham.Model.TenCu("status")] public string Status { get; set; } = "Đang khám";
    [System.Text.Json.Serialization.JsonPropertyName("CapNhatHoSo"), PhongKham.Model.TenCu("updatePatientProfile")] public bool UpdatePatientProfile { get; set; }
    [System.Text.Json.Serialization.JsonPropertyName("TienSu"), PhongKham.Model.TenCu("history")] public string History { get; set; } = "";
    [System.Text.Json.Serialization.JsonPropertyName("DiUng"), PhongKham.Model.TenCu("allergy")] public string Allergy { get; set; } = "";
}
