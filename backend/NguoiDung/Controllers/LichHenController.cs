using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using System;
using System.Security.Claims;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu và quản lý lịch hẹn khám.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class LichHenController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Giới hạn lịch theo bệnh nhân hoặc bác sĩ đang đăng nhập khi vai trò yêu cầu.
    [HttpGet("lichhen/getall")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<IReadOnlyList<ClinicAppointmentModel>> GetAppointments()
    {
        var doctor = CurrentDoctorFilter;
        var doctorView = User.IsInRole("Bác sĩ");
        if (doctorView) doctor = null;
        var patientId = User.IsInRole("Bệnh nhân") ? User.FindFirst("patient_id")?.Value : null;
        if (User.IsInRole("Bệnh nhân") && string.IsNullOrWhiteSpace(patientId)) return Forbid();
        var appointments = Clinic.GetAppointments(patientId, doctor);
        if (doctorView) appointments = appointments.Where(item => item.Status == "Đã xác nhận").ToList();
        return Ok(appointments);
    }

    // Trả chi tiết lịch hẹn theo mã.
    [HttpGet("lichhen/{id}")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<ClinicAppointmentModel> GetAppointment(string id)
    {
        var appointment = Clinic.GetAppointment(id);
        if (appointment is not null && User.IsInRole("Bác sĩ") && appointment.Status != "Đã xác nhận") return Forbid();
        if (appointment is not null && User.IsInRole("Bác sĩ")
            && !IsCurrentDoctor(appointment.Doctor) && !IsUnassignedDoctor(appointment.Doctor)) return Forbid();
        if (appointment is not null && User.IsInRole("Bệnh nhân") &&
            !string.Equals(appointment.PatientId, User.FindFirst("patient_id")?.Value, StringComparison.Ordinal))
            return Forbid();
        return appointment is null ? NotFound() : Ok(appointment);
    }

    // Chỉ Admin được tạo lịch thủ công; bệnh nhân dùng /api/benhnhan/lichhen.
    [HttpPost("letan/lichhen")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Create)]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public ActionResult CreateAppointment([FromBody] SaveClinicAppointmentRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.Specialty))
            return BadRequest(new { message = "Mã bệnh nhân và chuyên khoa là bắt buộc." });
        if (request.StartAt <= DateTime.UtcNow)
            return BadRequest(new { message = "Thời gian hẹn phải nằm trong tương lai." });
        if (Clinic.GetPatient(request.PatientId.Trim()) is null)
            return NotFound(new { message = "Không tìm thấy hồ sơ bệnh nhân." });

        request.PatientId = request.PatientId.Trim();
        request.Doctor = request.Doctor?.Trim() ?? "";
        request.Specialty = request.Specialty.Trim();
        request.Reason = request.Reason?.Trim() ?? "";
        // Lễ tân xác nhận trước; sau đó lịch mới xuất hiện trong danh sách bác sĩ.
        request.Status = "Chờ xác nhận";
        return CreatedResponse(() => Clinic.CreateAppointment(request), "Đã tạo lịch hẹn thành công.");
    }

    /// <summary>Lễ tân xác nhận đã tiếp nhận yêu cầu đặt lịch.</summary>
    [HttpPost("letan/lichhen/{id}/xacnhan")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult ReceptionConfirmAppointment(string id)
    {
        var appointment = Clinic.GetAppointment(id);
        if (appointment is null) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        if (appointment.Status is not ("Chờ xác nhận" or "Chờ phân công"))
            return Conflict(new { message = "Đơn không còn ở trạng thái chờ lễ tân xác nhận." });

        return Clinic.ReceptionConfirmAppointment(id)
            ? Ok(new { success = true, message = "Đã xác nhận tiếp nhận lịch hẹn." })
            : Conflict(new { success = false, message = "Lịch hẹn vừa được cập nhật; hãy tải lại danh sách." });
    }

    /// <summary>Lễ tân từ chối yêu cầu đặt lịch do bệnh nhân gửi.</summary>
    [HttpPost("letan/lichhen/{id}/tuchoi")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult ReceptionRejectAppointment(string id)
    {
        var appointment = Clinic.GetAppointment(id);
        if (appointment is null) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        if (appointment.Status is not ("Chờ xác nhận" or "Chờ phân công"))
            return Conflict(new { message = "Lịch hẹn không còn chờ lễ tân tiếp nhận." });

        return Clinic.ReceptionRejectAppointment(id)
            ? Ok(new { success = true, message = "Đã từ chối yêu cầu đặt lịch." })
            : Conflict(new { success = false, message = "Lịch hẹn vừa được cập nhật; hãy tải lại danh sách." });
    }

    /// <summary>Ghi nhận bệnh nhân đã đến phòng khám.</summary>
    [HttpPost("letan/lichhen/{id}/checkin")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult CheckInAppointment(string id)
    {
        var appointment = Clinic.GetAppointment(id);
        if (appointment is null) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        if (appointment.Status != "Đã xác nhận")
            return Conflict(new { success = false, message = "Chỉ có thể check-in lịch hẹn đã được xác nhận." });

        return Clinic.CheckInAppointment(id)
            ? Ok(new { success = true, message = "Check-in thành công. Bệnh nhân đã được ghi nhận đến khám." })
            : Conflict(new { success = false, message = "Lịch hẹn vừa thay đổi; hãy tải lại danh sách." });
    }

    /// <summary>Đánh dấu bệnh nhân không đến sau thời gian hẹn.</summary>
    [HttpPost("letan/lichhen/{id}/khongden")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult MarkAppointmentNoShow(string id)
    {
        var appointment = Clinic.GetAppointment(id);
        if (appointment is null) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        if (appointment.Status != "Đã xác nhận")
            return Conflict(new { success = false, message = "Chỉ có thể đánh dấu không đến với lịch hẹn đã được xác nhận." });
        if (appointment.StartAt > DateTime.UtcNow)
            return Conflict(new { success = false, message = "Chỉ có thể đánh dấu không đến sau thời gian hẹn." });

        return Clinic.MarkAppointmentNoShow(id)
            ? Ok(new { success = true, message = "Đã ghi nhận bệnh nhân không đến hẹn." })
            : Conflict(new { success = false, message = "Lịch hẹn vừa thay đổi; hãy tải lại danh sách." });
    }

    // Chỉ Admin được sửa trực tiếp lịch hẹn. Lễ tân chỉ được tiếp nhận hoặc từ chối.
    [HttpPut("letan/lichhen/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    public ActionResult UpdateAppointment(string id, [FromBody] SaveClinicAppointmentRequest request)
    {
        var appointment = Clinic.GetAppointment(id);
        if (appointment is null) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        request.Doctor = string.IsNullOrWhiteSpace(request.Doctor) ? appointment.Doctor : request.Doctor.Trim();
        request.PatientId = appointment.PatientId;
        request.Status = appointment.Status;
        request.Specialty = request.Specialty?.Trim() ?? appointment.Specialty;
        request.Reason = request.Reason?.Trim() ?? "";
        return UpdatedResponse(() => Clinic.UpdateAppointment(id, request), "Đã cập nhật lịch hẹn.");
    }

    // Hủy lịch bằng xóa mềm.
    [HttpDelete("quantri/lichhen/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Delete)]
    public ActionResult DeleteAppointment(string id) => DeletedResponse(() => Clinic.DeleteAppointment(id), "Đã hủy lịch hẹn thành công.");

    private static bool IsUnassignedDoctor(string? doctor)
    {
        var value = doctor?.Trim() ?? "";
        return value.Length == 0 || value.Equals("Chưa phân công", StringComparison.OrdinalIgnoreCase);
    }
}
