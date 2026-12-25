using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using System;
using System.Linq;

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
        var doctorView = User.IsInRole("Bác sĩ");
        var doctor = doctorView ? null : CurrentDoctorFilter;
        var patientId = User.IsInRole("Bệnh nhân") ? User.FindFirst("patient_id")?.Value : null;
        if (User.IsInRole("Bệnh nhân") && string.IsNullOrWhiteSpace(patientId)) return Forbid();
        var appointments = Clinic.GetAppointments(patientId, doctor)
            .Where(appointment => !doctorView
                || appointment.Status is "Đã xác nhận" or "Đã tiếp nhận")
            .ToList();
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
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Create)]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public ActionResult CreateAppointment([FromBody] SaveClinicAppointmentRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.Specialty)
            || string.IsNullOrWhiteSpace(request.Doctor))
            return BadRequest(new { message = "Mã bệnh nhân, chuyên khoa và bác sĩ là bắt buộc." });
        if (request.StartAt <= DateTime.UtcNow)
            return BadRequest(new { message = "Thời gian hẹn phải nằm trong tương lai." });
        // Lễ tân xác nhận trước; sau đó lịch mới xuất hiện trong danh sách bác sĩ.
        request.PatientId = request.PatientId.Trim();
        request.Specialty = request.Specialty.Trim();
        request.Doctor = request.Doctor.Trim();
        request.Reason = request.Reason?.Trim() ?? "";
        var appointmentId = Clinic.CreatePatientAppointment(request.PatientId, request);
        if (string.IsNullOrWhiteSpace(appointmentId))
            return NotFound(new { success = false, message = "Không tìm thấy hồ sơ bệnh nhân." });
        return StatusCode(StatusCodes.Status201Created, new
        {
            success = true,
            message = "Đặt lịch thành công. Lịch hẹn đang chờ phòng khám xác nhận.",
            id = appointmentId
        });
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
        if (!Clinic.ReceptionConfirmAppointment(id))
            return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        return Ok(new { success = true, message = "Lịch hẹn đã được duyệt và tiếp nhận." });
    }

    /// <summary>Check-in bệnh nhân đã tới khám trong ngày.</summary>
    [HttpPost("letan/lichhen/{id}/checkin")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    public ActionResult ReceptionCheckIn(string id)
    {
        try
        {
            Clinic.CheckInAppointment(id);
            return Ok(new { success = true, message = "Đã tiếp nhận bệnh nhân." });
        }
        catch (InvalidOperationException exception) { return Conflict(new { message = exception.Message }); }
    }

    /// <summary>Đánh dấu lịch đã qua giờ hẹn là không đến.</summary>
    [HttpPost("letan/lichhen/{id}/khong-den")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    public ActionResult ReceptionMarkNoShow(string id)
    {
        try
        {
            Clinic.MarkAppointmentNoShow(id);
            return Ok(new { success = true, message = "Đã đánh dấu bệnh nhân không đến." });
        }
        catch (InvalidOperationException exception) { return Conflict(new { message = exception.Message }); }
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
        if (!Clinic.ReceptionRejectAppointment(id))
            return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        return Ok(new { success = true, message = "Đã từ chối lịch hẹn." });
    }

    // Lễ tân được đổi lịch đã tiếp nhận; chỉ Admin có thể sửa trạng thái nghiệp vụ.
    [HttpPut("letan/lichhen/{id}")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    public ActionResult UpdateAppointment(string id, [FromBody] SaveClinicAppointmentRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Specialty) || request.StartAt <= DateTime.UtcNow)
            return BadRequest(new { success = false, message = "Chọn chuyên khoa và thời gian hẹn trong tương lai." });

        var current = Clinic.GetAppointment(id);
        if (current is null) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        if (current.Status is "Đã hủy" or "Đã huỷ" or "Đã hoàn thành" or "Hoàn thành" or "Đã từ chối")
            return Conflict(new { success = false, message = "Lịch hẹn đã kết thúc hoặc bị hủy, không thể đổi lịch." });

        request.Doctor = current.Doctor;
        request.PatientId = current.PatientId;
        request.Status = current.Status;
        request.Specialty = request.Specialty.Trim();
        request.Reason = request.Reason?.Trim() ?? "";
        if (!Clinic.UpdateAppointment(id, request))
            return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        return Ok(new { success = true, message = "Cập nhật lịch hẹn thành công." });
    }

    // Hủy lịch bằng xóa mềm.
    private static bool IsUnassignedDoctor(string? doctor)
    {
        var value = doctor?.Trim() ?? "";
        return value.Length == 0 || value.Equals("Chưa phân công", StringComparison.OrdinalIgnoreCase);
    }
}
