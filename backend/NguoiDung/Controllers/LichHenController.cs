using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using System;
using System.Security.Claims;

namespace PhongKham.API.Controllers;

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
        try
        {
            var doctor = CurrentDoctorFilter;
            var doctorView = User.IsInRole("Bác sĩ");
            if (doctorView) doctor = null;
            var patientId = User.IsInRole("Bệnh nhân") ? User.FindFirst("patient_id")?.Value : null;
            if (User.IsInRole("Bệnh nhân") && string.IsNullOrWhiteSpace(patientId)) return Forbid();
            var appointments = Clinic.GetAppointments(patientId, doctor);
            if (doctorView)
            {
                var accountId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                var staff = Clinic.GetStaff().FirstOrDefault(x => x.AccountId == accountId);
                var department = staff?.Department?.Trim();
                appointments = appointments
                    .Where(item => item.Status is "Đã check-in" or "Đang khám")
                    .Where(item => !string.IsNullOrWhiteSpace(department)
                        && string.Equals(item.Specialty?.Trim(), department, StringComparison.OrdinalIgnoreCase))
                    .ToList();
            }
            return Ok(appointments);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách lịch hẹn.");
        }
    }

    // Trả chi tiết lịch hẹn theo mã.
    [HttpGet("lichhen/{id}")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<ClinicAppointmentModel> GetAppointment(string id)
    {
        try
        {
            var appointment = Clinic.GetAppointment(id);
            if (appointment is not null && User.IsInRole("Bác sĩ"))
            {
                var accountId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                var staff = Clinic.GetStaff().FirstOrDefault(x => x.AccountId == accountId);
                if (staff is null || string.IsNullOrWhiteSpace(staff.Department)
                    || !string.Equals(appointment.Specialty?.Trim(), staff.Department.Trim(), StringComparison.OrdinalIgnoreCase))
                    return Forbid();
                if (appointment.Status is not ("Đã check-in" or "Đang khám")) return Forbid();

                // Mở hồ sơ là thao tác nhận khám: SQL khóa lịch, gán bác sĩ đầu tiên mở và
                // đồng bộ tên bác sĩ vào lượt khám. Không cho hai bác sĩ cùng nhận một hồ sơ.
                try { Clinic.ConfirmAppointment(id, User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ"); }
                catch (InvalidOperationException) { return Conflict(new { message = "Hồ sơ đã được bác sĩ khác tiếp nhận." }); }
                appointment = Clinic.GetAppointment(id);
            }
            if (appointment is not null && User.IsInRole("Bệnh nhân") &&
                !string.Equals(appointment.PatientId, User.FindFirst("patient_id")?.Value, StringComparison.Ordinal))
                return Forbid();
            return appointment is null ? NotFound() : Ok(appointment);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin lịch hẹn.");
        }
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
        try
        {
            if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.Specialty))
                return BadRequest(new { message = "Mã bệnh nhân và chuyên khoa là bắt buộc." });
            if (request.StartAt <= DateTime.UtcNow)
                return BadRequest(new { message = "Thời gian hẹn phải nằm trong tương lai." });
            if (Clinic.GetPatient(request.PatientId.Trim()) is null)
                return NotFound(new { message = "Không tìm thấy hồ sơ bệnh nhân." });

            request.PatientId = request.PatientId.Trim();
            request.Specialty = request.Specialty.Trim();
            request.Reason = request.Reason?.Trim() ?? "";
            // Lễ tân xác nhận trước; sau đó lịch mới xuất hiện trong danh sách bác sĩ.
            request.Status = "Chờ xác nhận";
            if (request.ServiceIds is null || request.ServiceIds.Count == 0)
                return CreatedResponse(() => Clinic.CreateAppointment(request));

            // Có chọn dịch vụ: lưu kèm dịch vụ giống lúc bệnh nhân tự đăng ký.
            var appointmentId = Clinic.CreatePatientAppointment(request.PatientId, request);
            return string.IsNullOrWhiteSpace(appointmentId)
                ? Conflict(new { message = "Không thể tạo lịch hẹn. Vui lòng thử lại." })
                : StatusCode(StatusCodes.Status201Created, new { id = appointmentId });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể tạo lịch hẹn.");
        }
    }

    [HttpPost("letan/lichhen/{id}/xacnhan")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult ReceptionConfirmAppointment(string id)
    {
        try
        {
            var appointment = Clinic.GetAppointment(id);
            if (appointment is null) return NotFound();
            if (appointment.Status is not ("Chờ xác nhận" or "Chờ phân công"))
                return Conflict(new { message = "Đơn không còn ở trạng thái chờ lễ tân xác nhận." });

            Clinic.ReceptionConfirmAppointment(id);
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xác nhận lịch hẹn.");
        }
    }

    // Lễ tân từ chối lịch đang chờ xác nhận (hủy lịch).
    [HttpPost("letan/lichhen/{id}/tuchoi")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    public ActionResult ReceptionRejectAppointment(string id)
    {
        try
        {
            var appointment = Clinic.GetAppointment(id);
            if (appointment is null) return NotFound(new { message = "Không tìm thấy lịch hẹn." });
            if (appointment.Status is not ("Chờ xác nhận" or "Chờ phân công"))
                return Conflict(new { message = "Chỉ được từ chối lịch đang chờ xác nhận." });

            Clinic.DeleteAppointment(id);
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể từ chối lịch hẹn.");
        }
    }

    // Chỉ Admin được sửa trực tiếp lịch hẹn. Lễ tân chỉ check-in tại quầy.
    [HttpPut("letan/lichhen/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    public ActionResult UpdateAppointment(string id, [FromBody] SaveClinicAppointmentRequest request)
    {
        try
        {
            return UpdatedResponse(() => Clinic.UpdateAppointment(id, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật lịch hẹn.");
        }
    }

    // Hủy lịch bằng xóa mềm.
    [HttpDelete("quantri/lichhen/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Delete)]
    public ActionResult DeleteAppointment(string id)
    {
        try
        {
            return DeletedResponse(() => Clinic.DeleteAppointment(id));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xóa lịch hẹn.");
        }
    }

    private static bool IsUnassignedDoctor(string? doctor)
    {
        var value = doctor?.Trim() ?? "";
        return value.Length == 0 || value.Equals("Chưa phân công", StringComparison.OrdinalIgnoreCase);
    }
}
