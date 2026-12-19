using System;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu và cập nhật hồ sơ khám bệnh.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class LanKhamController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Tìm lượt khám theo từ khóa và trạng thái.
    [HttpGet("encounters")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<IReadOnlyList<ClinicEncounterModel>> GetEncounters([FromQuery] string? keyword = null, [FromQuery] string? status = null, [FromQuery] string? patientId = null)
    {
        // Bác sĩ chọn lượt khám từ danh sách chung; không khóa danh sách theo bác sĩ được gán trước.
        return Ok(Clinic.GetEncounters(keyword, status, patientId, doctor: null));
    }

    // Trả chi tiết một lượt khám.
    [HttpGet("encounters/{id}")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<ClinicEncounterModel> GetEncounter(string id)
    {
        var encounter = Clinic.GetEncounter(id);
        return encounter is null ? NotFound() : Ok(encounter);
    }

    /// <summary>Tạo lượt khám cho bệnh nhân đã có hồ sơ (kể cả hồ sơ vừa được lễ tân tạo).</summary>
    [HttpPost("encounters")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Create)]
    public ActionResult CreateEncounter([FromBody] SaveClinicEncounterRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId))
            return BadRequest("Mã bệnh nhân là bắt buộc.");
        request.PatientId = request.PatientId.Trim();
        if (Clinic.GetPatient(request.PatientId) is null)
            return NotFound("Không tìm thấy hồ sơ bệnh nhân. Hãy tạo hồ sơ bệnh nhân trước khi khám.");
        if (!string.IsNullOrWhiteSpace(request.AppointmentId))
        {
            var appointment = Clinic.GetAppointment(request.AppointmentId.Trim());
            if (appointment is null) return NotFound("Không tìm thấy lịch hẹn.");
            if (!string.Equals(appointment.PatientId, request.PatientId, StringComparison.Ordinal))
                return BadRequest("Lịch hẹn không thuộc bệnh nhân đã chọn.");
            var existingEncounter = Clinic.GetEncounters(patientId: request.PatientId)
                .FirstOrDefault(item => string.Equals(item.AppointmentId, appointment.Id, StringComparison.Ordinal));
            if (existingEncounter is not null)
                return Ok(new { message = "Lịch hẹn đã có lượt khám.", patientId = request.PatientId, encounterId = existingEncounter.Id, existing = true });
            if (appointment.Status != "Đã xác nhận")
                return Conflict("Chỉ có thể mở hồ sơ khám từ lịch hẹn đã được lễ tân xác nhận.");
            request.AppointmentId = appointment.Id;
        }
        request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
        Clinic.CreateEncounter(request);
        return StatusCode(StatusCodes.Status201Created, new { message = "Đã mở lượt khám.", patientId = request.PatientId });
    }

    /// <summary>Lưu kết quả khám; có thể xác nhận và cập nhật tiền sử/dị ứng của hồ sơ bệnh nhân.</summary>
    [HttpPut("encounters/{id}")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Edit)]
    public ActionResult UpdateEncounter(string id, [FromBody] SaveClinicEncounterRequest request)
    {
        var encounter = Clinic.GetEncounter(id);
        if (encounter is null) return NotFound();
        if ((request.Status is "Hoàn thành" or "Đã hoàn thành") && string.IsNullOrWhiteSpace(request.Symptoms))
            return BadRequest("Vui lòng ghi triệu chứng trước khi hoàn tất lượt khám.");
        if (request.UpdatePatientProfile && (request.History.Length > 1000 || request.Allergy.Length > 1000))
            return BadRequest("Tiền sử và dị ứng không được vượt quá 1000 ký tự.");
        request.Symptoms = request.Symptoms?.Trim() ?? "";
        request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
        return UpdatedResponse(() => Clinic.UpdateEncounter(id, request));
    }
}
