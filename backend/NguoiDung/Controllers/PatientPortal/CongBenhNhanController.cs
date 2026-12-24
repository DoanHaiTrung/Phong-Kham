using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>Các dữ liệu riêng của bệnh nhân đang đăng nhập; không nhận mã hồ sơ từ trình duyệt.</summary>
[ApiController]
[Authorize(Roles = "Bệnh nhân")]
[Route("api/benhnhan")]
public sealed class CongBenhNhanController(IClinicBusiness clinic) : ControllerBase
{
    private string? PatientId => User.FindFirst("patient_id")?.Value;

    [HttpGet("hoso")]
    public ActionResult<ClinicPatientModel> GetProfile()
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound(new { message = "Tài khoản chưa được liên kết với hồ sơ bệnh nhân." });
        var profile = clinic.GetPatient(patientId);
        return profile is null ? NotFound() : Ok(profile);
    }

    [HttpGet("lichhen/getall")]
    public ActionResult<IReadOnlyList<ClinicAppointmentModel>> GetAppointments()
    {
        var patientId = PatientId;
        return string.IsNullOrWhiteSpace(patientId) ? NotFound() : Ok(clinic.GetAppointments(patientId, null));
    }

    /// <summary>Xem chi tiết lịch hẹn thuộc hồ sơ bệnh nhân đang đăng nhập.</summary>
    [HttpGet("lichhen/{id}")]
    public ActionResult<ClinicAppointmentModel> GetAppointment(string id)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
        var appointment = clinic.GetAppointment(id);
        if (appointment is null) return NotFound();
        return string.Equals(appointment.PatientId, patientId, StringComparison.Ordinal)
            ? Ok(appointment)
            : Forbid();
    }

    /// <summary>Đặt lịch cho hồ sơ gắn với tài khoản đang đăng nhập.</summary>
    [HttpPost("lichhen")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public ActionResult CreateAppointment([FromBody] SaveClinicAppointmentRequest request)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound(new { message = "Tài khoản chưa được liên kết với hồ sơ bệnh nhân." });
        if (request.StartAt <= DateTime.UtcNow || string.IsNullOrWhiteSpace(request.Specialty))
            return BadRequest(new { message = "Vui lòng chọn chuyên khoa và thời gian khám trong tương lai." });
        var appointmentId = clinic.CreatePatientAppointment(patientId, request);
        return string.IsNullOrWhiteSpace(appointmentId)
            ? Conflict(new { message = "Không thể tạo lịch hẹn. Vui lòng thử lại sau." })
            : Created($"/api/benhnhan/lichhen/{appointmentId}", new { id = appointmentId });
    }

    /// <summary>Hủy mềm một lịch hẹn thuộc hồ sơ bệnh nhân đang đăng nhập.</summary>
    [HttpDelete("lichhen/{id}")]
    public ActionResult CancelAppointment(string id)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
        var appointment = clinic.GetAppointment(id);
        if (appointment is null) return NotFound();
        if (!string.Equals(appointment.PatientId, patientId, StringComparison.Ordinal)) return Forbid();
        if (DateTime.Compare(appointment.StartAt, DateTime.UtcNow) <= 0) return Conflict(new { message = "Không thể hủy lịch đã bắt đầu." });
        clinic.DeleteAppointment(id);
        return NoContent();
    }

    [HttpGet("lankham/getall")]
    public ActionResult<IReadOnlyList<ClinicEncounterModel>> GetEncounters()
    {
        var patientId = PatientId;
        return string.IsNullOrWhiteSpace(patientId) ? NotFound() : Ok(clinic.GetEncounters(patientId: patientId));
    }

    /// <summary>Xem các chỉ định và kết quả cận lâm sàng của bệnh nhân đang đăng nhập.</summary>
    [HttpGet("canlamsang/getall")]
    public ActionResult<IReadOnlyList<ClinicClinicalTestModel>> GetClinicalTests([FromQuery] string? encounterId = null)
    {
        var patientId = PatientId;
        return string.IsNullOrWhiteSpace(patientId) ? NotFound() : Ok(clinic.GetClinicalTests(patientId, encounterId));
    }

    /// <summary>Xem chi tiết lần khám và ghi chú điều trị của bác sĩ trong hồ sơ bệnh nhân.</summary>
    [HttpGet("lankham/{id}")]
    public ActionResult<ClinicEncounterModel> GetEncounter(string id)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
        var encounter = clinic.GetEncounter(id);
        if (encounter is null) return NotFound();
        return string.Equals(encounter.PatientCode, patientId, StringComparison.Ordinal)
            ? Ok(encounter)
            : Forbid();
    }

    [HttpGet("donthuoc/getall")]
    public ActionResult<IReadOnlyList<ClinicPrescriptionModel>> GetPrescriptions()
    {
        var patientId = PatientId;
        return string.IsNullOrWhiteSpace(patientId) ? NotFound() : Ok(clinic.GetPrescriptions(patientId));
    }

    [HttpGet("donthuoc/{id}")]
    public ActionResult<ClinicPrescriptionModel> GetPrescription(string id)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
        var prescription = clinic.GetPrescription(id);
        if (prescription is null) return NotFound();
        return string.Equals(prescription.PatientId, patientId, StringComparison.Ordinal)
            ? Ok(prescription)
            : Forbid();
    }

    [HttpGet("hoadon/getall")]
    public ActionResult<IReadOnlyList<ClinicInvoiceModel>> GetInvoices()
    {
        var patientId = PatientId;
        return string.IsNullOrWhiteSpace(patientId) ? NotFound() : Ok(clinic.GetInvoices(patientId, null, null, null, null));
    }

    [HttpGet("hoadon/{id}")]
    public ActionResult<ClinicInvoiceModel> GetInvoice(string id)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
        var invoice = clinic.GetInvoice(id);
        if (invoice is null) return NotFound();
        return string.Equals(invoice.PatientId, patientId, StringComparison.Ordinal)
            ? Ok(invoice)
            : Forbid();
    }
}
