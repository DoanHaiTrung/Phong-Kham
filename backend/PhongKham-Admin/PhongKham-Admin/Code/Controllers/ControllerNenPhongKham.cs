using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using System;

namespace PhongKham.API.Controllers;

/// <summary>Chung dịch vụ và phản hồi CRUD cho các controller nghiệp vụ.</summary>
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

    // Trả mã tạo mới cho thao tác đã hoàn tất.
    protected ActionResult CreatedResponse(Func<bool> action, string message = "Tạo dữ liệu thành công.")
    {
        try
        {
            if (!action()) return NotFound(new { success = false, message = "Không tìm thấy dữ liệu cần tạo hoặc cập nhật." });
            return StatusCode(StatusCodes.Status201Created, new { success = true, message });
        }
        catch (ArgumentException exception) { return BadRequest(new { success = false, message = exception.Message }); }
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = SafeError(exception.Message, "Không thể tạo dữ liệu.") }); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể tạo dữ liệu." }); }
    }

    // Trả kết quả cập nhật nhất quán cho các tài nguyên.
    protected ActionResult UpdatedResponse(Func<bool> action, string message = "Cập nhật dữ liệu thành công.")
    {
        try
        {
            if (!action()) return NotFound(new { success = false, message = "Không tìm thấy dữ liệu cần cập nhật." });
            return Ok(new { success = true, message });
        }
        catch (ArgumentException exception) { return BadRequest(new { success = false, message = exception.Message }); }
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = SafeError(exception.Message, "Không thể cập nhật dữ liệu.") }); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể cập nhật dữ liệu." }); }
    }

    // Xóa mềm và không trả dữ liệu nhạy cảm.
    protected ActionResult DeletedResponse(Func<bool> action, string message = "Xóa dữ liệu thành công.")
    {
        try
        {
            if (!action()) return NotFound(new { success = false, message = "Không tìm thấy dữ liệu cần xóa." });
            return Ok(new { success = true, message });
        }
        catch (ArgumentException exception) { return BadRequest(new { success = false, message = exception.Message }); }
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = SafeError(exception.Message, "Không thể xóa dữ liệu.") }); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể xóa dữ liệu." }); }
    }

    private static string SafeError(string message, string fallback)
        => message.Contains("[50", StringComparison.Ordinal) ? message : fallback;
}
