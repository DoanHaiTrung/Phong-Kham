using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using System;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize(Roles = "Bác sĩ,Admin")]
[Route("api/bacsi")]
public sealed class BacSiController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    [HttpGet("lichhen/getall")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<IReadOnlyList<ClinicAppointmentModel>> GetAppointments()
    {
        try
        {
            var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            var staff = Clinic.GetStaff().FirstOrDefault(x => x.AccountId == accountId);
            if (staff is null || string.IsNullOrWhiteSpace(staff.Department)) return Forbid();
            var appointments = Clinic.GetAppointments(null, null)
                .Where(item => item.Status is "Đã check-in" or "Đang khám")
                .Where(item => string.Equals(item.Specialty?.Trim(), staff.Department.Trim(), StringComparison.OrdinalIgnoreCase))
                .Where(item => IsUnassignedDoctor(item.Doctor) || IsCurrentDoctor(item.Doctor))
                .ToList();
            return Ok(appointments);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách lịch hẹn.");
        }
    }

    [HttpGet("lichhen/{id}")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<ClinicAppointmentModel> GetAppointment(string id)
    {
        try
        {
            var appointment = Clinic.GetAppointment(id);
            if (appointment is null) return NotFound();
            if (User.IsInRole("Bác sĩ"))
            {
                var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                var staff = Clinic.GetStaff().FirstOrDefault(x => x.AccountId == accountId);
                if (staff is null || !string.Equals(appointment.Specialty?.Trim(), staff.Department?.Trim(), StringComparison.OrdinalIgnoreCase))
                    return Forbid();
                if (appointment.Status is not ("Đã check-in" or "Đang khám")) return Forbid();
                try { Clinic.ConfirmAppointment(id, CurrentDoctorName); }
                catch (InvalidOperationException) { return Conflict(new { message = "Hồ sơ đã được bác sĩ khác tiếp nhận." }); }
                appointment = Clinic.GetAppointment(id);
            }
            return Ok(appointment);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin lịch hẹn.");
        }
    }

    [HttpGet("benhnhan/{id}")]
    [PermissionAuthorize("Bệnh nhân")]
    public ActionResult<ClinicPatientModel> GetPatient(string id)
    {
        try
        {
            var patient = Clinic.GetPatient(id);
            if (patient is null) return NotFound();
            if (!User.IsInRole("Admin")) patient.CitizenId = "";
            return Ok(patient);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin bệnh nhân.");
        }
    }

    [HttpGet("benhnhan/{patientId}/lichsu")]
    [PermissionAuthorize("Bệnh nhân")]
    public ActionResult<IReadOnlyList<ClinicPatientHistoryModel>> GetPatientHistory(string patientId)
    {
        try
        {
            if (Clinic.GetPatient(patientId) is null) return NotFound();
            return Ok(Clinic.GetPatientHistory(patientId));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy lịch sử khám.");
        }
    }

    [HttpGet("benhnhan/{patientId}/canlamsang")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<IReadOnlyList<ClinicClinicalTestModel>> GetClinicalTests(string patientId)
    {
        try
        {
            if (Clinic.GetPatient(patientId) is null) return NotFound();
            return Ok(Clinic.GetClinicalTests(patientId));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy kết quả cận lâm sàng.");
        }
    }

    [HttpPost("canlamsang")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Create)]
    public ActionResult CreateClinicalTest([FromBody] CreateClinicClinicalTestRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.EncounterId)
                || string.IsNullOrWhiteSpace(request.Type) || request.Price < 0)
                return BadRequest("Bệnh nhân, lượt khám, loại xét nghiệm và giá hợp lệ là bắt buộc.");
            if (Clinic.GetPatient(request.PatientId) is null) return NotFound("Không tìm thấy bệnh nhân.");
            var encounter = Clinic.GetEncounter(request.EncounterId);
            if (encounter is null) return NotFound("Không tìm thấy lượt khám.");
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
            Clinic.CreateClinicalTest(request, CurrentDoctorName);
            return StatusCode(StatusCodes.Status201Created);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thêm chỉ định cận lâm sàng.");
        }
    }

    [HttpGet("lankham/getall")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<IReadOnlyList<ClinicEncounterModel>> GetEncounters()
    {
        try
        {
            var encounters = Clinic.GetEncounters(null, null, null, doctor: null);
            if (User.IsInRole("Bác sĩ"))
                encounters = encounters.Where(item => IsCurrentDoctor(item.Doctor)).ToList();
            return Ok(encounters);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách lượt khám.");
        }
    }

    [HttpGet("lankham/{id}")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<ClinicEncounterModel> GetEncounter(string id)
    {
        try
        {
            var encounter = Clinic.GetEncounter(id);
            if (encounter is not null && User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor))
                return Forbid();
            return encounter is null ? NotFound() : Ok(encounter);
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
            if (Clinic.GetPatient(request.PatientId) is null)
                return NotFound("Không tìm thấy hồ sơ bệnh nhân.");
            if (!string.IsNullOrWhiteSpace(request.AppointmentId))
            {
                var appointment = Clinic.GetAppointment(request.AppointmentId.Trim());
                if (appointment is null) return NotFound("Không tìm thấy lịch hẹn.");
                if (!string.Equals(appointment.PatientId, request.PatientId, StringComparison.Ordinal))
                    return BadRequest("Lịch hẹn không thuộc bệnh nhân đã chọn.");
                if (appointment.Status is not ("Đã check-in" or "Đang khám"))
                    return Conflict("Lịch hẹn chưa được lễ tân check-in.");
                var existingEncounter = Clinic.GetEncounters(null, null, request.PatientId, doctor: null)
                    .FirstOrDefault(item => string.Equals(item.AppointmentId, appointment.Id, StringComparison.OrdinalIgnoreCase));
                if (existingEncounter is not null && !IsUnassignedDoctor(existingEncounter.Doctor))
                    return Conflict("Lịch hẹn này đã được một bác sĩ khác nhận khám.");
                Clinic.ConfirmAppointment(appointment.Id, CurrentDoctorName);
                request.AppointmentId = appointment.Id;
            }
            request.Doctor = User.IsInRole("Admin") && !string.IsNullOrWhiteSpace(request.Doctor)
                ? request.Doctor.Trim()
                : CurrentDoctorName;
            Clinic.CreateEncounter(request);
            return StatusCode(StatusCodes.Status201Created, new { message = "Đã tạo lượt khám." });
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
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor))
                return Forbid();
            if ((request.Status is "Hoàn thành" or "Đã hoàn thành") && string.IsNullOrWhiteSpace(request.Symptoms))
                return BadRequest("Vui lòng ghi triệu chứng trước khi hoàn tất lượt khám.");
            if (request.UpdatePatientProfile && (request.History.Length > 1000 || request.Allergy.Length > 1000))
                return BadRequest("Tiền sử và dị ứng không được vượt quá 1000 ký tự.");
            request.Symptoms = request.Symptoms?.Trim() ?? "";
            request.Doctor = User.IsInRole("Admin")
                ? (string.IsNullOrWhiteSpace(request.Doctor) ? encounter.Doctor : request.Doctor.Trim())
                : CurrentDoctorName;
            return UpdatedResponse(() => Clinic.UpdateEncounter(id, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật lượt khám.");
        }
    }

    [HttpDelete("lankham/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Delete)]
    public ActionResult DeleteEncounter(string id)
    {
        try
        {
            return DeletedResponse(() => Clinic.DeleteEncounter(id));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xóa lượt khám.");
        }
    }

    [HttpGet("thuoc/getall")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<IReadOnlyList<ClinicDrugModel>> GetDrugs()
    {
        try
        {
            return Ok(Clinic.GetDrugs().Where(drug => drug.IsActive).ToList());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách thuốc.");
        }
    }

    [HttpGet("donthuoc/getall")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<IReadOnlyList<ClinicPrescriptionModel>> GetPrescriptions()
    {
        try
        {
            var prescriptions = Clinic.GetPrescriptions();
            if (User.IsInRole("Bác sĩ")) prescriptions = prescriptions.Where(item => IsCurrentDoctor(item.Doctor)).ToList();
            return Ok(prescriptions);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách đơn thuốc.");
        }
    }

    [HttpGet("donthuoc/{id}")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<ClinicPrescriptionModel> GetPrescription(string id)
    {
        try
        {
            var prescription = Clinic.GetPrescription(id);
            if (prescription is null) return NotFound();
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(prescription.Doctor)) return Forbid();
            return Ok(prescription);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin đơn thuốc.");
        }
    }

    [HttpPost("donthuoc")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Create)]
    public ActionResult CreatePrescription([FromBody] CreateClinicPrescriptionRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.EncounterId)
                || request.Items is null || request.Items.Count == 0
                || request.Items.Any(item => string.IsNullOrWhiteSpace(item.DrugId)
                    || item.Quantity <= 0 || item.Days <= 0
                    || string.IsNullOrWhiteSpace(item.Dosage) || string.IsNullOrWhiteSpace(item.Route)))
                return BadRequest("Thông tin bệnh nhân, lượt khám, bác sĩ và ít nhất một dòng thuốc hợp lệ là bắt buộc.");

            var encounter = Clinic.GetEncounter(request.EncounterId);
            if (encounter is null || !string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
                return BadRequest("Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn.");
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
            if (encounter.Status is "Hoàn thành" or "Đã hoàn thành")
                return Conflict("Lượt khám đã hoàn tất, không thể kê thêm đơn thuốc.");
            if (string.IsNullOrWhiteSpace(encounter.Symptoms) || string.IsNullOrWhiteSpace(encounter.Diagnosis))
                return Conflict("Bác sĩ cần lưu triệu chứng và kết luận khám trước khi kê đơn.");
            if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
                return Conflict("Lượt khám đã có đơn thuốc; chỉ được sửa đơn hiện có.");
            if (Clinic.GetInvoices(request.PatientId, null, null, null, null).Any(invoice => invoice.EncounterId == request.EncounterId))
                return Conflict("Lượt khám đã có hóa đơn và không thể nhận thêm đơn thuốc.");

            request.Doctor = CurrentDoctorName;
            Clinic.CreatePrescription(request);
            return StatusCode(StatusCodes.Status201Created);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể tạo đơn thuốc.");
        }
    }

    private string CurrentDoctorName
        => User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";

    private static bool IsUnassignedDoctor(string? doctor)
    {
        var value = doctor?.Trim() ?? "";
        return value.Length == 0 || value.Equals("Chưa phân công", StringComparison.OrdinalIgnoreCase);
    }
}

