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
    public string EncounterId { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string Type { get; set; } = "";
    public string Order { get; set; } = "";
    public decimal Price { get; set; }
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
    [Required] public string PatientId { get; set; } = "";
    public string? EncounterId { get; set; }
    [Range(typeof(decimal), "0", "1000000000")] public decimal ExaminationFee { get; set; }
}

public sealed class PayClinicInvoiceRequest
{
    [Required, MaxLength(50)] public string PaymentMethod { get; set; } = "";
}

public sealed class CreateClinicPrescriptionRequest
{
    public string EncounterId { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string Doctor { get; set; } = "";
    public string? Diagnosis { get; set; }
    public string? Instructions { get; set; }
    public List<CreateClinicPrescriptionItemRequest> Items { get; set; } = new();
}

public sealed class SettleClinicPrescriptionRequest
{
    [Required, MaxLength(50)] public string PaymentMethod { get; set; } = "";
}

public sealed class CreateClinicPrescriptionItemRequest
{
    public string DrugId { get; set; } = "";
    public int Quantity { get; set; }
    public string Dosage { get; set; } = "";
    public string Route { get; set; } = "";
    public int Days { get; set; }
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
    public required string Username { get; init; }

    [Required, MaxLength(255)]
    public required string Password { get; init; }
}

public sealed record ClinicPatientRegistrationRequest
{
    [Required, MaxLength(150)] public required string Name { get; init; }
    [Required, RegularExpression(@"^(?:[0-9]{9}|[0-9]{12})$", ErrorMessage = "CCCD phải gồm 9 hoặc 12 chữ số.")]
    public required string CitizenId { get; init; }
    [Required, EmailAddress, MaxLength(150)] public required string Email { get; init; }
    [Required, Phone, MaxLength(20)] public required string Phone { get; init; }
    [Required, MinLength(3), MaxLength(50)] public required string Username { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    public required string Password { get; init; }
}

public sealed record ClinicForgotPasswordRequest
{
    [Required, EmailAddress, MaxLength(150)] public required string Email { get; init; }
}

public sealed record ClinicForgotPasswordPhoneRequest
{
    [Required, Phone, MaxLength(20)] public required string Phone { get; init; }
}

public sealed record ClinicForgotPasswordResponse(bool EmailExists, string Message);
public sealed record ClinicForgotPasswordPhoneResponse(bool PhoneExists, string Message);

public sealed record ClinicResetPasswordRequest
{
    [Required, MinLength(32), MaxLength(128)] public required string Token { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    public required string NewPassword { get; init; }
}

public sealed record ClinicResetPasswordByCodeRequest
{
    [EmailAddress, MaxLength(150)] public string? Email { get; init; }
    [Phone, MaxLength(20)] public string? Phone { get; init; }
    [Required, StringLength(6, MinimumLength = 6), RegularExpression("^[0-9]{6}$")] public required string Code { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    public required string NewPassword { get; init; }
}

public sealed record ClinicVerifyPasswordResetCodeRequest
{
    [EmailAddress, MaxLength(150)] public string? Email { get; init; }
    [Phone, MaxLength(20)] public string? Phone { get; init; }
    [Required, StringLength(6, MinimumLength = 6), RegularExpression("^[0-9]{6}$")] public required string Code { get; init; }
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
    public string Action { get; set; } = "";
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
}

public sealed class ClinicSpecialtyModel
{
    public string Name { get; set; } = "";
}

public sealed record ClinicCurrentUserResponse(
    string AccountId,
    string Username,
    string DisplayName,
    string Role,
    IReadOnlyList<ClinicPermissionModel> Permissions);

public sealed class ClinicUserProfileModel
{
    public string AccountId { get; set; } = "";
    public string Username { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Role { get; set; } = "";
}

public sealed class ClinicChangePasswordRequest
{
    [Required, MaxLength(128)]
    public string CurrentPassword { get; set; } = "";

    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    public string NewPassword { get; set; } = "";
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
}

public sealed class SaveClinicStaffRequest
{
    public string AccountId { get; set; } = "";
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Position { get; set; } = "";
    public string Department { get; set; } = "";
    public DateTime? StartDate { get; set; }
    public bool IsWorking { get; set; } = true;
}

public sealed class ClinicPermissionModel
{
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

public sealed class ClinicAnalysisReportModel
{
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
    public string Feature { get; set; } = "";
    public bool CanView { get; set; }
    public bool CanCreate { get; set; }
    public bool CanEdit { get; set; }
    public bool CanDelete { get; set; }
}

public sealed class UpdateClinicAccountStatusRequest
{
    public bool IsActive { get; set; }
}

public sealed class SaveClinicPatientRequest
{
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

public sealed class ClinicPatientCreationResult
{
    public string PatientId { get; set; } = "";
    public string Username { get; set; } = "";
    public bool AccountCreated { get; set; }
    public string TemporaryPassword { get; set; } = "";
}

public sealed class SaveClinicDrugRequest
{
    public string Name { get; set; } = "";
    public string ActiveIngredient { get; set; } = "";
    public string Strength { get; set; } = "";
    public string Unit { get; set; } = "";
    public int Stock { get; set; }
    public DateTime? ExpiryDate { get; set; }
    public decimal Price { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed record CreateClinicStockMovementRequest
{
    [Required, StringLength(30)]
    public required string DrugId { get; init; }

    [Required, RegularExpression("^(NHAP|XUAT)$")]
    public required string Type { get; init; }

    [Range(1, 1000000)]
    public int Quantity { get; init; }

    [Required, StringLength(300)]
    public required string Reason { get; init; }
}

public sealed class AppointmentReminderRequest
{
    public string Channel { get; set; } = "";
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
    public string Name { get; set; } = "";
    public DateTime? DateOfBirth { get; set; }
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
}

public sealed class LookupClinicPatientRequest
{
    public string CitizenId { get; set; } = "";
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
    public string PatientId { get; set; } = "";
    public string Specialty { get; set; } = "";
    public DateTime StartAt { get; set; }
    public string Reason { get; set; } = "";
    // Dịch vụ bệnh nhân chọn lúc đặt lịch; giá luôn được lấy từ bảng DichVu ở server.
    public List<string> ServiceIds { get; set; } = new();
    public string Status { get; set; } = "Chờ xác nhận";
}

public sealed class SaveClinicEncounterRequest
{
    public string PatientId { get; set; } = "";
    public string? AppointmentId { get; set; }
    public string Doctor { get; set; } = "";
    public string Symptoms { get; set; } = "";
    public string Diagnosis { get; set; } = "";
    public int? Pulse { get; set; }
    public string BloodPressure { get; set; } = "";
    public decimal? Temperature { get; set; }
    public string Advice { get; set; } = "";
    public string Status { get; set; } = "Đang khám";
    public bool UpdatePatientProfile { get; set; }
    public string History { get; set; } = "";
    public string Allergy { get; set; } = "";
}
