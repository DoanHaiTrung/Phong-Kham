using System;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class LanKhamController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Tìm lượt khám theo từ khóa và trạng thái.
    [HttpGet("lankham/getall")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<IReadOnlyList<ClinicEncounterModel>> GetEncounters()
    {
        try
        {
            return Ok(Clinic.GetEncounters(null, null, null, CurrentDoctorFilter));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách lượt khám.");
        }
    }

    // Trả chi tiết một lượt khám.
    [HttpGet("lankham/{id}")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<ClinicEncounterModel> GetEncounter(string id)
    {
        try
        {
            var encounter = Clinic.GetEncounter(id);
            if (encounter is null) return NotFound();
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
            return Ok(encounter);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin lượt khám.");
        }
    }

    [HttpPost("lankham")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Create)]
    public ActionResult CreateEncounter([FromBody] SaveClinicEncounterRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PatientId))
                return BadRequest("Mã bệnh nhân là bắt buộc.");
            request.PatientId = request.PatientId.Trim();
            request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
            if (Clinic.GetPatient(request.PatientId) is null)
                return NotFound("Không tìm thấy hồ sơ bệnh nhân. Hãy tạo hồ sơ bệnh nhân trước khi khám.");
            if (!string.IsNullOrWhiteSpace(request.AppointmentId))
            {
                var appointment = Clinic.GetAppointment(request.AppointmentId.Trim());
                if (appointment is null) return NotFound("Không tìm thấy lịch hẹn.");
                if (!string.Equals(appointment.PatientId, request.PatientId, StringComparison.Ordinal))
                    return BadRequest("Lịch hẹn không thuộc bệnh nhân đã chọn.");
                if (appointment.Status is not ("Đã check-in" or "Đang khám"))
                    return Conflict("Chỉ có thể mở hồ sơ khám sau khi lễ tân check-in.");
                try { Clinic.ConfirmAppointment(appointment.Id, request.Doctor); }
                catch (InvalidOperationException) { return Conflict("Hồ sơ đã được bác sĩ khác tiếp nhận."); }
                request.AppointmentId = appointment.Id;
            }
            Clinic.CreateEncounter(request);
            return StatusCode(StatusCodes.Status201Created, new { message = "Đã mở lượt khám.", patientId = request.PatientId });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể tạo lượt khám.");
        }
    }

    [HttpPut("lankham/{id}")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Edit)]
    public ActionResult UpdateEncounter(string id, [FromBody] SaveClinicEncounterRequest request)
    {
        try
        {
            var encounter = Clinic.GetEncounter(id);
            if (encounter is null) return NotFound();
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
            if ((request.Status is "Hoàn thành" or "Đã hoàn thành") && string.IsNullOrWhiteSpace(request.Symptoms))
                return BadRequest("Vui lòng ghi triệu chứng trước khi hoàn tất lượt khám.");
            if (request.UpdatePatientProfile && (request.History.Length > 1000 || request.Allergy.Length > 1000))
                return BadRequest("Tiền sử và dị ứng không được vượt quá 1000 ký tự.");
            request.Symptoms = request.Symptoms?.Trim() ?? "";
            request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
            return UpdatedResponse(() => Clinic.UpdateEncounter(id, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật lượt khám.");
        }
    }
}
