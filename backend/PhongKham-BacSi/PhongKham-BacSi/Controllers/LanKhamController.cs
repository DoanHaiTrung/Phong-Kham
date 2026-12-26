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
    [HttpGet("lankham/getall")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<IReadOnlyList<ClinicEncounterModel>> GetEncounters()
    {
        var encounters = Clinic.GetEncounters(null, null, null, doctor: null);
        if (User.IsInRole("Bác sĩ"))
            encounters = encounters.Where(item => IsCurrentDoctor(item.Doctor)).ToList();
        return Ok(encounters);
    }

    // Trả chi tiết một lượt khám.
    [HttpGet("lankham/{id}")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<ClinicEncounterModel> GetEncounter(string id)
    {
        var encounter = Clinic.GetEncounter(id);
        if (encounter is not null && User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor))
            return Forbid();
        return encounter is null ? NotFound() : Ok(encounter);
    }

    /// <summary>Tạo lượt khám cho bệnh nhân đã có hồ sơ (kể cả hồ sơ vừa được lễ tân tạo).</summary>
    [HttpPost("lankham")]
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
            if (appointment.Status is not ("Đã xác nhận" or "Đã tiếp nhận"))
                return Conflict("Chỉ có thể mở hồ sơ khám từ lịch hẹn đã được lễ tân tiếp nhận.");
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(appointment.Doctor))
                return Forbid();
            request.AppointmentId = appointment.Id;
        }
        request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
        Clinic.CreateEncounter(request);
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Đã mở lượt khám thành công.", patientId = request.PatientId });
    }

    /// <summary>Lưu kết quả khám; có thể xác nhận và cập nhật tiền sử/dị ứng của hồ sơ bệnh nhân.</summary>
    [HttpPut("lankham/{id}")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Edit)]
    public ActionResult UpdateEncounter(string id, [FromBody] SaveClinicEncounterRequest request)
    {
        var encounter = Clinic.GetEncounter(id);
        if (encounter is null) return NotFound();
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor))
            return Forbid();
        if ((request.Status is "Hoàn thành" or "Đã hoàn thành" or "Đã khám")
            && (string.IsNullOrWhiteSpace(request.Symptoms) || string.IsNullOrWhiteSpace(request.Diagnosis)))
            return BadRequest("Vui lòng ghi đủ triệu chứng và chẩn đoán trước khi xác nhận đã khám.");
        if (request.UpdatePatientProfile && (request.History.Length > 1000 || request.Allergy.Length > 1000))
            return BadRequest("Tiền sử và dị ứng không được vượt quá 1000 ký tự.");
        request.Symptoms = request.Symptoms?.Trim() ?? "";
        request.Doctor = User.IsInRole("Admin") && !string.IsNullOrWhiteSpace(request.Doctor)
            ? request.Doctor.Trim()
            : User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
        return UpdatedResponse(() => Clinic.UpdateEncounter(id, request), "Cập nhật lượt khám thành công.");
    }
}
