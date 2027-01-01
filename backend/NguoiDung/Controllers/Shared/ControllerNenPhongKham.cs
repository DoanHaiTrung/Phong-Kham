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

    // Bác sĩ chỉ được xem bệnh nhân của mình: đã khám, được hẹn đích danh,
    // hoặc đang chờ khám (đã check-in, chưa ai nhận) đúng chuyên khoa. Vai trò khác trả null = không lọc.
    protected HashSet<string>? BenhNhanCuaBacSi()
    {
        if (!User.IsInRole("Bác sĩ")) return null;
        var danhSach = new HashSet<string>(StringComparer.Ordinal);
        if (string.IsNullOrEmpty(CurrentDoctorFilter)) return danhSach;
        foreach (var luot in Clinic.GetEncounters(null, null, null, CurrentDoctorFilter))
            danhSach.Add(luot.PatientCode);
        var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        var khoa = Clinic.GetStaff().FirstOrDefault(x => x.AccountId == accountId)?.Department?.Trim();
        foreach (var lich in Clinic.GetAppointments(null, null))
        {
            var bacSi = NormalizeDoctorName(lich.Doctor);
            var chuaAiNhan = bacSi.Length == 0 || bacSi.Equals("Chưa phân công", StringComparison.OrdinalIgnoreCase);
            var dangCho = chuaAiNhan && lich.Status is "Đã check-in" or "Đang khám"
                && !string.IsNullOrEmpty(khoa) && string.Equals(lich.Specialty?.Trim(), khoa, StringComparison.OrdinalIgnoreCase);
            if (dangCho || IsCurrentDoctor(lich.Doctor)) danhSach.Add(lich.PatientId);
        }
        return danhSach;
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
