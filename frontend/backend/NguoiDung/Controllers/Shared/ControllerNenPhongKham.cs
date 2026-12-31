using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using System;
using System.Linq;

namespace PhongKham.API.Controllers;

public abstract class ControllerNenPhongKham(IClinicBusiness clinic) : ControllerBase
{
    protected IClinicBusiness Clinic { get; } = clinic;
    protected string? CurrentDoctorFilter => User.IsInRole("Bác sĩ")
        ? NormalizeDoctorName(User.FindFirst("display_name")?.Value)
        : null;

    protected bool IsCurrentDoctor(string? assignedDoctor)
    {
        if (!User.IsInRole("Bác sĩ")) return true;
        var currentDoctor = NormalizeDoctorName(CurrentDoctorFilter);
        var appointmentDoctor = NormalizeDoctorName(assignedDoctor);
        return currentDoctor.Length > 0
            && string.Equals(currentDoctor, appointmentDoctor, StringComparison.OrdinalIgnoreCase);
    }

    private static string NormalizeDoctorName(string? name)
    {
        var normalized = name?.Trim() ?? "";
        return normalized.StartsWith("BS. ", StringComparison.OrdinalIgnoreCase)
            ? normalized[4..].Trim()
            : normalized;
    }

    // Bác sĩ chỉ được nhận hồ sơ thuộc chuyên khoa của mình (chặn đổi mã lịch để xem hồ sơ khoa khác).
    protected bool SaiChuyenKhoa(string? chuyenKhoa)
    {
        if (!User.IsInRole("Bác sĩ")) return false;
        var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        var khoa = Clinic.GetStaff().FirstOrDefault(x => x.AccountId == accountId)?.Department?.Trim();
        return string.IsNullOrEmpty(khoa) || !string.Equals(chuyenKhoa?.Trim(), khoa, StringComparison.OrdinalIgnoreCase);
    }

    // Trả mã tạo mới cho thao tác đã hoàn tất.
    protected ActionResult CreatedResponse(Func<bool> action)
    {
        action();
        return StatusCode(StatusCodes.Status201Created);
    }

    // Trả kết quả cập nhật nhất quán cho các tài nguyên.
    protected ActionResult UpdatedResponse(Func<bool> action)
    {
        action();
        return Ok(new { success = true });
    }

    // Xóa mềm và không trả dữ liệu nhạy cảm.
    protected ActionResult DeletedResponse(Func<bool> action)
    {
        action();
        return NoContent();
    }
}
