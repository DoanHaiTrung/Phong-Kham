using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using System;
using System.Data;
using System.Data.SqlClient;

namespace PhongKham.API.Controllers;

/// <summary>Các API nghiệp vụ dành cho bác sĩ: lịch hẹn, hồ sơ, khám bệnh và kê đơn.</summary>
[ApiController]
[Authorize]
[Route("api/bacsi")]
public sealed class BacSiController(IClinicBusiness clinic, IConfiguration configuration) : ControllerNenPhongKham(clinic)
{
    private readonly string _connectionString = configuration["ConnectionStrings:DefaultConnection"]
        ?? "Server=localhost\\SQLEXPRESS;Database=PhongKhamm;Trusted_Connection=True;TrustServerCertificate=True;ConnectRetryCount=3;ConnectRetryInterval=5;";
    /// <summary>Xem các lịch đã được lễ tân xác nhận và chưa có bác sĩ nhận.</summary>
    [HttpGet("lichhen/getall")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<IReadOnlyList<ClinicAppointmentModel>> GetAppointments()
    {
        var claimedAppointmentIds = Clinic.GetEncounters(null, null, null, doctor: null)
            .Where(item => !string.IsNullOrWhiteSpace(item.AppointmentId) && !IsUnassignedDoctor(item.Doctor))
            .Select(item => item.AppointmentId!)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var appointments = Clinic.GetAppointments(null, doctor: null)
            .Where(item => item.Status == "Đã xác nhận" && IsUnassignedDoctor(item.Doctor)
                && !claimedAppointmentIds.Contains(item.Id))
            .ToList();
        return Ok(appointments);
    }

    /// <summary>Xem chi tiết một lịch hẹn.</summary>
    [HttpGet("lichhen/{id}")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<ClinicAppointmentModel> GetAppointment(string id)
    {
        var appointment = Clinic.GetAppointment(id);
        if (appointment is not null && User.IsInRole("Bác sĩ") && appointment.Status != "Đã xác nhận") return Forbid();
        if (appointment is not null && !IsCurrentDoctor(appointment.Doctor)
            && !(User.IsInRole("Bác sĩ") && appointment.Status == "Đã xác nhận")) return Forbid();
        return appointment is null ? NotFound() : Ok(appointment);
    }

    /// <summary>Xem hồ sơ bệnh nhân, gồm tiền sử và dị ứng.</summary>
    [HttpGet("benhnhan/{id}")]
    [PermissionAuthorize("Bệnh nhân")]
    public ActionResult<ClinicPatientModel> GetPatient(string id)
    {
        var patient = Clinic.GetPatient(id);
        return patient is null ? NotFound() : Ok(patient);
    }

    /// <summary>Xem các phiên bản thông tin hồ sơ bệnh nhân đã được lưu.</summary>
    [HttpGet("benhnhan/{patientId}/lichsu")]
    [PermissionAuthorize("Bệnh nhân")]
    public ActionResult<IReadOnlyList<ClinicPatientHistoryModel>> GetPatientHistory(string patientId)
    {
        if (Clinic.GetPatient(patientId) is null) return NotFound();
        return Ok(Clinic.GetPatientHistory(patientId));
    }

    /// <summary>Xem kết quả cận lâm sàng của bệnh nhân, có thể lọc theo lần khám.</summary>
    [HttpGet("benhnhan/{patientId}/canlamsang")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<IReadOnlyList<ClinicClinicalTestModel>> GetClinicalTests(string patientId)
    {
        if (Clinic.GetPatient(patientId) is null) return NotFound();
        return Ok(Clinic.GetClinicalTests(patientId));
    }

    /// <summary>Chỉ định một xét nghiệm/cận lâm sàng cho lượt khám.</summary>
    [HttpPost("canlamsang")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Create)]
    public ActionResult CreateClinicalTest([FromBody] CreateClinicClinicalTestRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.EncounterId)
            || string.IsNullOrWhiteSpace(request.Type) || request.Price < 0)
            return BadRequest("Bệnh nhân, lượt khám, loại xét nghiệm và giá hợp lệ là bắt buộc.");
        if (Clinic.GetPatient(request.PatientId) is null || Clinic.GetEncounter(request.EncounterId) is null)
            return NotFound("Không tìm thấy bệnh nhân hoặc lượt khám.");

        Clinic.CreateClinicalTest(request, CurrentDoctorName);
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Đã tạo chỉ định cận lâm sàng." });
    }

    /// <summary>Nhập kết quả cho chỉ định cận lâm sàng.</summary>
    [HttpPut("canlamsang/{id}/ketqua")]
    [Authorize(Roles = "Admin,Bác sĩ")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Edit)]
    public ActionResult UpdateClinicalTestResult(string id, [FromBody] UpdateClinicClinicalTestResultRequest request)
    {
        var encounter = Clinic.GetEncounter(request.EncounterId);
        if (encounter is null) return NotFound(new { success = false, message = "Không tìm thấy lượt khám." });
        if (!string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
            return BadRequest(new { success = false, message = "Lượt khám không thuộc bệnh nhân đã chọn." });
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor))
            return Forbid();

        var actor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Nhân viên y tế";
        var doctor = User.IsInRole("Bác sĩ") ? actor : null;
        if (!Clinic.UpdateClinicalTestResult(id, request, actor, doctor))
            return NotFound(new { success = false, message = "Không tìm thấy chỉ định cận lâm sàng." });
        return Ok(new { success = true, message = "Đã lưu kết quả cận lâm sàng." });
    }

    /// <summary>Tìm các lượt khám theo từ khóa hoặc trạng thái.</summary>
    [HttpGet("lankham/getall")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<IReadOnlyList<ClinicEncounterModel>> GetEncounters()
    {
        var encounters = Clinic.GetEncounters(null, null, null, doctor: null);
        if (User.IsInRole("Bác sĩ"))
            encounters = encounters
                .Where(item => IsCurrentDoctor(item.Doctor))
                .ToList();
        return Ok(encounters);
    }

    /// <summary>Xem chi tiết hồ sơ một lượt khám.</summary>
    [HttpGet("lankham/{id}")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<ClinicEncounterModel> GetEncounter(string id)
    {
        var encounter = Clinic.GetEncounter(id);
        if (encounter is not null && User.IsInRole("Bác sĩ")
            && !IsCurrentDoctor(encounter.Doctor) && !IsUnassignedDoctor(encounter.Doctor))
            return Forbid();
        return encounter is null ? NotFound() : Ok(encounter);
    }

    /// <summary>Tạo hồ sơ khám mới.</summary>
    [HttpPost("lankham")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Create)]
    public ActionResult CreateEncounter([FromBody] SaveClinicEncounterRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId))
            return BadRequest("Mã bệnh nhân là bắt buộc.");
        request.PatientId = request.PatientId.Trim();
        if (Clinic.GetPatient(request.PatientId) is null)
            return NotFound("Không tìm thấy hồ sơ bệnh nhân.");
        if (!string.IsNullOrWhiteSpace(request.AppointmentId))
        {
            request.AppointmentId = request.AppointmentId.Trim();
            using var connection = new SqlConnection(_connectionString);
            connection.Open();
            using var transaction = connection.BeginTransaction(IsolationLevel.Serializable);
            string? appointmentPatientId;
            string? assignedDoctor;
            string? appointmentStatus;
            using (var appointmentCommand = new SqlCommand(@"
                SELECT MaBenhNhan,BacSi,TrangThai
                FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
                WHERE MaLichHen=@MaLichHen AND DaXoa=0;",
                connection, transaction))
            {
                appointmentCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = request.AppointmentId;
                using var reader = appointmentCommand.ExecuteReader();
                if (!reader.Read()) return NotFound("Không tìm thấy lịch hẹn.");
                appointmentPatientId = reader.GetString(0);
                assignedDoctor = reader.GetString(1);
                appointmentStatus = reader.GetString(2);
            }
            if (!string.Equals(appointmentPatientId, request.PatientId, StringComparison.Ordinal))
                return BadRequest("Lịch hẹn không thuộc bệnh nhân đã chọn.");
            if (appointmentStatus != "Đã xác nhận")
                return Conflict("Lịch hẹn chưa được lễ tân xác nhận.");
            if (!IsUnassignedDoctor(assignedDoctor) && !IsCurrentDoctor(assignedDoctor))
                return Conflict("Lịch hẹn này đã được một bác sĩ khác nhận khám.");
            using (var assignCommand = new SqlCommand(@"
                UPDATE dbo.LichHen SET BacSi=@BacSi WHERE MaLichHen=@MaLichHen AND DaXoa=0;
                UPDATE dbo.LanKham SET BacSi=@BacSi
                WHERE MaLichHen=@MaLichHen AND DaXoa=0
                  AND (NULLIF(LTRIM(RTRIM(BacSi)),N'') IS NULL OR BacSi=N'Chưa phân công');",
                connection, transaction))
            {
                assignCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = request.AppointmentId;
                assignCommand.Parameters.Add("@BacSi", SqlDbType.NVarChar, 150).Value = CurrentDoctorName;
                assignCommand.ExecuteNonQuery();
            }
            transaction.Commit();
            Clinic.InvalidateAppointmentCaches();
        }
        request.Doctor = User.IsInRole("Admin") && !string.IsNullOrWhiteSpace(request.Doctor)
            ? request.Doctor.Trim()
            : CurrentDoctorName;
        Clinic.CreateEncounter(request);
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Đã tạo lượt khám thành công." });
    }

    /// <summary>Cập nhật triệu chứng, dấu hiệu sinh tồn, chẩn đoán và lời dặn.</summary>
    [HttpPut("lankham/{id}")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Edit)]
    public ActionResult UpdateEncounter(string id, [FromBody] SaveClinicEncounterRequest request)
    {
        var encounter = Clinic.GetEncounter(id);
        if (encounter is null) return NotFound();
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor) && !IsUnassignedDoctor(encounter.Doctor))
            return Forbid();
        if ((request.Status is "Hoàn thành" or "Đã hoàn thành") && string.IsNullOrWhiteSpace(request.Symptoms))
            return BadRequest("Vui lòng ghi triệu chứng trước khi hoàn tất lượt khám.");
        if (request.UpdatePatientProfile && (request.History.Length > 1000 || request.Allergy.Length > 1000))
            return BadRequest("Tiền sử và dị ứng không được vượt quá 1000 ký tự.");
        request.Symptoms = request.Symptoms?.Trim() ?? "";
        request.Doctor = User.IsInRole("Admin")
            ? (string.IsNullOrWhiteSpace(request.Doctor) ? encounter.Doctor : request.Doctor.Trim())
            : CurrentDoctorName;
        return UpdatedResponse(() => Clinic.UpdateEncounter(id, request), "Cập nhật lượt khám thành công.");
    }

    /// <summary>Xóa mềm hồ sơ khám.</summary>
    [HttpDelete("lankham/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Delete)]
    public ActionResult DeleteEncounter(string id)
        => DeletedResponse(() => Clinic.DeleteEncounter(id), "Đã xóa lượt khám.");

    /// <summary>Tra cứu các thuốc đang có trong danh mục để kê đơn.</summary>
    [HttpGet("thuoc/getall")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<IReadOnlyList<ClinicDrugModel>> GetDrugs()
        => Ok(Clinic.GetDrugs().Where(drug => drug.IsActive).ToList());

    /// <summary>Xem các đơn thuốc đã kê.</summary>
    [HttpGet("donthuoc/getall")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<IReadOnlyList<ClinicPrescriptionModel>> GetPrescriptions()
    {
        var prescriptions = Clinic.GetPrescriptions();
        if (User.IsInRole("Bác sĩ"))
            prescriptions = prescriptions.Where(item => IsCurrentDoctor(item.Doctor)).ToList();
        return Ok(prescriptions);
    }

    /// <summary>Xem thông tin và các dòng thuốc của một đơn.</summary>
    [HttpGet("donthuoc/{id}")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<ClinicPrescriptionModel> GetPrescription(string id)
    {
        var prescription = Clinic.GetPrescription(id);
        if (prescription is not null && User.IsInRole("Bác sĩ") && !IsCurrentDoctor(prescription.Doctor))
            return Forbid();
        return prescription is null ? NotFound() : Ok(prescription);
    }

    /// <summary>Kê đơn thuốc cho một lượt khám.</summary>
    [HttpPost("donthuoc")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Create)]
    public ActionResult CreatePrescription([FromBody] CreateClinicPrescriptionRequest request)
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
        if (encounter.Status is "Hoàn thành" or "Đã hoàn thành")
            return Conflict("Lượt khám đã hoàn tất, không thể kê thêm đơn thuốc.");
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor))
            return Forbid();
        if (string.IsNullOrWhiteSpace(encounter.Symptoms) || string.IsNullOrWhiteSpace(encounter.Diagnosis))
            return Conflict("Bác sĩ cần lưu triệu chứng và kết luận khám trước khi kê đơn.");
        if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
            return Conflict("Lượt khám đã có đơn thuốc; chỉ được sửa đơn hiện có.");
        if (Clinic.GetInvoices(request.PatientId, null, null, null, null).Any(invoice => invoice.EncounterId == request.EncounterId))
            return Conflict("Lượt khám đã có hóa đơn và không thể nhận thêm đơn thuốc.");

        request.Doctor = CurrentDoctorName;
        Clinic.CreatePrescription(request);
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Kê đơn thuốc thành công." });
    }

    private string CurrentDoctorName
        => User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";

    private static bool IsUnassignedDoctor(string? doctor)
    {
        var value = doctor?.Trim() ?? "";
        return value.Length == 0 || value.Equals("Chưa phân công", StringComparison.OrdinalIgnoreCase);
    }
}

