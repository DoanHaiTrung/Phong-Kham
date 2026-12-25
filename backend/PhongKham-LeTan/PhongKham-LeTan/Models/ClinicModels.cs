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
    public string Specialty { get; set; } = "";
    public string Doctor { get; set; } = "";
    public string Reason { get; set; } = "";
    public string Status { get; set; } = "";
}

public sealed class ClinicDoctorDirectoryModel
{
    public string AccountId { get; set; } = "";
    public string Doctor { get; set; } = "";
    public string Specialty { get; set; } = "";
    public string Profile { get; set; } = "";
}

public sealed class ClinicDoctorScheduleModel
{
    public string AccountId { get; set; } = "";
    public string Doctor { get; set; } = "";
    public string Specialty { get; set; } = "";
    public int DayOfWeek { get; set; }
    public TimeSpan StartTime { get; set; }
    public TimeSpan EndTime { get; set; }
    public bool IsActive { get; set; }
}

public sealed class ClinicAppointmentSlotModel
{
    public DateTime StartAt { get; set; }
    public string Doctor { get; set; } = "";
    public string Specialty { get; set; } = "";
}

public sealed class SaveClinicDoctorProfileRequest
{
    public string Specialty { get; set; } = "";
    public string Profile { get; set; } = "";
}

public sealed class SaveClinicDoctorScheduleRequest
{
    public List<ClinicDoctorScheduleDayRequest> Days { get; set; } = new();
}

public sealed class ClinicDoctorScheduleDayRequest
{
    public int DayOfWeek { get; set; }
    public TimeSpan StartTime { get; set; }
    public TimeSpan EndTime { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class ClinicPatientModel
{
    public string Id { get; set; } = "";
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public DateTime? DateOfBirth { get; set; }
    public string Gender { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
    public string Address { get; set; } = "";
    public string History { get; set; } = "";
    public string Allergy { get; set; } = "";
    public string GovernmentId { get; set; } = "";
    public string EmergencyContactName { get; set; } = "";
    public string EmergencyContactPhone { get; set; } = "";
    public string AllergySeverity { get; set; } = "";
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
    public string Email { get; set; } = "";
    public string DiaChi { get; set; } = "";
    public string TienSu { get; set; } = "";
    public string DiUng { get; set; } = "";
    public string GovernmentId { get; set; } = "";
    public string EmergencyContactName { get; set; } = "";
    public string EmergencyContactPhone { get; set; } = "";
    public string AllergySeverity { get; set; } = "";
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

public sealed class UpdateClinicClinicalTestResultRequest
{
    [Required, StringLength(30)]
    public string PatientId { get; set; } = "";

    [Required, StringLength(30)]
    public string EncounterId { get; set; } = "";

    [Required, StringLength(5000)]
    public string Result { get; set; } = "";

    [StringLength(50)]
    public string Unit { get; set; } = "";

    [StringLength(500)]
    public string ResultFile { get; set; } = "";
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

public sealed class ClinicDrugLotModel
{
    public long LotId { get; set; }
    public string DrugId { get; set; } = "";
    public string DrugName { get; set; } = "";
    public string BatchNumber { get; set; } = "";
    public DateTime? ExpiryDate { get; set; }
    public int Stock { get; set; }
    public decimal PurchaseUnitPrice { get; set; }
}

public sealed class ClinicInventoryAlertModel
{
    public long LotId { get; set; }
    public string DrugId { get; set; } = "";
    public string DrugName { get; set; } = "";
    public string BatchNumber { get; set; } = "";
    public DateTime? ExpiryDate { get; set; }
    public int Stock { get; set; }
    public string AlertType { get; set; } = "";
}

public sealed class ClinicConsultationFeeModel
{
    public int Id { get; set; }
    public string Doctor { get; set; } = "";
    public string Specialty { get; set; } = "";
    public decimal Price { get; set; }
    public bool IsActive { get; set; }
}

public sealed class ClinicUncollectedEncounterModel
{
    public string Id { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string PatientName { get; set; } = "";
    public DateTime ExaminedAt { get; set; }
    public string Doctor { get; set; } = "";
    public string Diagnosis { get; set; } = "";
}

public sealed class ClinicSandboxCheckoutModel
{
    public string InvoiceId { get; set; } = "";
    public string PaymentId { get; set; } = "";
    public decimal Amount { get; set; }
}

public sealed record ClinicSandboxWebhookRequest
{
    [Required, MaxLength(100)] public required string EventId { get; init; }
    [Required, MaxLength(100)] public required string PaymentId { get; init; }
    [Required, MaxLength(30)] public required string InvoiceId { get; init; }
    [Range(typeof(decimal), "0.01", "1000000000")] public decimal Amount { get; init; }
    [Required, MaxLength(30)] public required string Status { get; init; }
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
    public int? RespiratoryRate { get; set; }
    public decimal? HeightCm { get; set; }
    public decimal? WeightKg { get; set; }
    public string Icd10Code { get; set; } = "";
    public string Advice { get; set; } = "";
    public string Status { get; set; } = "";
    public string History { get; set; } = "";
    public string Allergy { get; set; } = "";
    public string AllergySeverity { get; set; } = "";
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
    public decimal DiscountAmount { get; set; }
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

/// <summary>Creates a patient invoice, optionally linked to an examination encounter.</summary>
public sealed class CreateClinicInvoiceRequest
{
    [Required] public string PatientId { get; set; } = "";
    public string? EncounterId { get; set; }
    [Range(typeof(decimal), "0", "1000000000")] public decimal ExaminationFee { get; set; }
}

/// <summary>Records the payment method for an unpaid invoice.</summary>
public sealed class PayClinicInvoiceRequest
{
    [Required, MaxLength(50)] public string PaymentMethod { get; set; } = "";
}

public sealed class RefundClinicInvoiceRequest
{
    [Range(typeof(decimal), "0.01", "1000000000")]
    public decimal Amount { get; set; }

    [Required, MaxLength(50)]
    public string PaymentMethod { get; set; } = "";

    [Required, MaxLength(300)]
    public string Reason { get; set; } = "";
}

public sealed class ApproveClinicInvoiceDiscountRequest
{
    [Range(typeof(decimal), "0", "1000000000")]
    public decimal Amount { get; set; }

    [Required, MaxLength(300)]
    public string Reason { get; set; } = "";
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

/// <summary>Thông tin đăng nhập bằng tên tài khoản và mật khẩu.</summary>
public sealed record ClinicLoginRequest
{
    /// <summary>Tên đăng nhập đã được cấp cho tài khoản.</summary>
    [Required, MaxLength(50)]
    public required string Username { get; init; }

    /// <summary>Mật khẩu của tài khoản.</summary>
    [Required, MaxLength(255)]
    public required string Password { get; init; }
}

/// <summary>Thông tin đăng ký tài khoản bệnh nhân mới.</summary>
public sealed record ClinicPatientRegistrationRequest
{
    [Required, MaxLength(150)] public required string Name { get; init; }
    [Required, EmailAddress, MaxLength(150)] public required string Email { get; init; }
    [Required, Phone, MaxLength(20)] public required string Phone { get; init; }
    [Required, MinLength(3), MaxLength(50)] public required string Username { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    public required string Password { get; init; }
}

/// <summary>Địa chỉ email nhận mã xác minh khôi phục mật khẩu.</summary>
public sealed record ClinicForgotPasswordRequest
{
    [Required, EmailAddress, MaxLength(150)] public required string Email { get; init; }
}

/// <summary>Số điện thoại nhận mã xác minh khôi phục mật khẩu qua SMS.</summary>
public sealed record ClinicForgotPasswordPhoneRequest
{
    [Required, Phone, MaxLength(20)] public required string Phone { get; init; }
}

/// <summary>Kết quả kiểm tra email và tạo yêu cầu đặt lại mật khẩu.</summary>
public sealed record ClinicForgotPasswordResponse(bool EmailExists, string Message);
/// <summary>Kết quả gửi mã xác minh đến số điện thoại đã đăng ký.</summary>
public sealed record ClinicForgotPasswordPhoneResponse(bool PhoneExists, string Message);

/// <summary>Yêu cầu đặt lại mật khẩu dùng token dùng một lần.</summary>
public sealed record ClinicResetPasswordRequest
{
    [Required, MinLength(32), MaxLength(128)] public required string Token { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    public required string NewPassword { get; init; }
}

/// <summary>Payload xác minh mã email/SMS và đặt mật khẩu mới.</summary>
public sealed record ClinicResetPasswordByCodeRequest
{
    [EmailAddress, MaxLength(150)] public string? Email { get; init; }
    [Phone, MaxLength(20)] public string? Phone { get; init; }
    [Required, StringLength(6, MinimumLength = 6), RegularExpression("^[0-9]{6}$")] public required string Code { get; init; }
    [Required, StringLength(16, MinimumLength = 8), RegularExpression(ClinicPasswordPolicy.Pattern, ErrorMessage = ClinicPasswordPolicy.ErrorMessage)]
    public required string NewPassword { get; init; }
}

/// <summary>Thông tin email hoặc số điện thoại và mã khôi phục cần xác minh.</summary>
public sealed record ClinicVerifyPasswordResetCodeRequest
{
    [EmailAddress, MaxLength(150)] public string? Email { get; init; }
    [Phone, MaxLength(20)] public string? Phone { get; init; }
    [Required, StringLength(6, MinimumLength = 6), RegularExpression("^[0-9]{6}$")] public required string Code { get; init; }
}

/// <summary>Kết quả xác minh mã SMS trước khi đặt mật khẩu mới.</summary>
public sealed record ClinicPasswordResetCodeResponse(bool Valid, string Message);

/// <summary>Thông báo đang chờ gửi bởi worker nền.</summary>
public sealed class ClinicNotificationModel
{
    public long Id { get; set; }
    public string Channel { get; set; } = "EMAIL";
    public string Recipient { get; set; } = "";
    public string Subject { get; set; } = "";
    public string Body { get; set; } = "";
}

/// <summary>Tài khoản đã xác thực, chưa bao gồm JWT.</summary>
public sealed class ClinicAuthenticatedAccount
{
    public string AccountId { get; set; } = "";
    public string Username { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string Role { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string PasswordHash { get; set; } = "";
}

/// <summary>Kết quả đăng nhập và JWT bearer có thời hạn.</summary>
public sealed record ClinicLoginResponse(
    string AccountId,
    string Username,
    string DisplayName,
    string Role,
    string AccessToken,
    DateTimeOffset ExpiresAt);

/// <summary>Danh tính và quyền hiệu lực của tài khoản đang đăng nhập.</summary>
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
    public string AvatarDataUrl { get; set; } = "";
}

public sealed class UpdateClinicAvatarRequest
{
    [Required]
    public string AvatarDataUrl { get; set; } = "";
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
    public string OldValue { get; set; } = "";
    public string NewValue { get; set; } = "";
    public string IpAddress { get; set; } = "";
    public string Device { get; set; } = "";
}

/// <summary>Tổng hợp hóa đơn đã thanh toán theo bác sĩ trong khoảng ngày.</summary>
public sealed class ClinicDoctorRevenueModel
{
    public string Doctor { get; set; } = "";
    public long InvoiceCount { get; set; }
    public decimal ExaminationFee { get; set; }
    public decimal MedicineFee { get; set; }
    public decimal ServiceFee { get; set; }
    public decimal Total { get; set; }
}

/// <summary>Chỉ số báo cáo gộp theo ngày, không tải chi tiết từng hồ sơ.</summary>
public sealed class ClinicDailyReportModel
{
    public DateTime Day { get; set; }
    public decimal Revenue { get; set; }
    public decimal Paid { get; set; }
    public long Encounters { get; set; }
    public long Prescriptions { get; set; }
}

/// <summary>Dòng dữ liệu chuẩn hóa cho các báo cáo điều hành.</summary>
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
    public DateTime? DateOfBirth { get; set; }
    public string Gender { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
    public string Address { get; set; } = "";
    public string History { get; set; } = "";
    public string Allergy { get; set; } = "";
    [RegularExpression("^$|^(\\d{9}|\\d{12})$", ErrorMessage = "CCCD/CMND phải gồm 9 hoặc 12 chữ số.")]
    public string GovernmentId { get; set; } = "";
    [StringLength(150)]
    public string EmergencyContactName { get; set; } = "";
    [RegularExpression("^$|^[0-9+() .-]{7,20}$", ErrorMessage = "Số điện thoại liên hệ khẩn cấp không hợp lệ.")]
    public string EmergencyContactPhone { get; set; } = "";
    [RegularExpression("^$|^(Chưa rõ|Nhẹ|Trung bình|Nặng|Sốc phản vệ)$", ErrorMessage = "Mức độ dị ứng không hợp lệ.")]
    public string AllergySeverity { get; set; } = "";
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

/// <summary>Payload ghi nhận một lần nhập hoặc xuất thuốc khỏi kho.</summary>
public sealed record CreateClinicStockMovementRequest
{
    [Required, StringLength(30)]
    public required string DrugId { get; init; }

    [Required, RegularExpression("^(NHAP|XUAT|DIEU_CHINH)$")]
    public required string Type { get; init; }

    [Range(-1000000, 1000000)]
    public int Quantity { get; init; }

    [Required, StringLength(300)]
    public required string Reason { get; init; }

    [StringLength(60)]
    public string? BatchNumber { get; init; }

    public DateTime? ExpiryDate { get; init; }

    [Range(typeof(decimal), "0", "1000000000")]
    public decimal PurchaseUnitPrice { get; init; }
}

public sealed class SaveClinicAppointmentRequest
{
    public string PatientId { get; set; } = "";
    public string Specialty { get; set; } = "";
    public string Doctor { get; set; } = "";
    public DateTime StartAt { get; set; }
    public string Reason { get; set; } = "";
    public string Status { get; set; } = "Chờ xác nhận";
}

public sealed class SaveClinicEncounterRequest
{
    public string PatientId { get; set; } = "";
    public string? AppointmentId { get; set; }
    public string Doctor { get; set; } = "";
    public string Symptoms { get; set; } = "";
    public string Diagnosis { get; set; } = "";
    [Range(0, 250)]
    public int? Pulse { get; set; }
    public string BloodPressure { get; set; } = "";
    [Range(typeof(decimal), "30", "45")]
    public decimal? Temperature { get; set; }
    [Range(0, 80)]
    public int? RespiratoryRate { get; set; }
    [Range(typeof(decimal), "30", "250")]
    public decimal? HeightCm { get; set; }
    [Range(typeof(decimal), "1", "400")]
    public decimal? WeightKg { get; set; }
    [RegularExpression("^$|^[A-Z][0-9]{2}(\\.[A-Z0-9]{1,4})?$", ErrorMessage = "Mã ICD-10 không hợp lệ.")]
    public string Icd10Code { get; set; } = "";
    public string Advice { get; set; } = "";
    public string Status { get; set; } = "Đang khám";
    public bool UpdatePatientProfile { get; set; }
    public string History { get; set; } = "";
    public string Allergy { get; set; } = "";
    public string AllergySeverity { get; set; } = "";
}
