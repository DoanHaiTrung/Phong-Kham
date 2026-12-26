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
public sealed class BacSiController(IClinicBusiness clinic, IConfiguration configuration, IWebHostEnvironment environment) : ControllerNenPhongKham(clinic)
{
    private readonly string _connectionString = configuration["ConnectionStrings:DefaultConnection"]
        ?? "Server=localhost\\SQLEXPRESS;Database=PhongKhamm;Trusted_Connection=True;TrustServerCertificate=True;ConnectRetryCount=3;ConnectRetryInterval=5;";
    /// <summary>Xem các hồ sơ đã check-in và chưa được bác sĩ khác nhận.</summary>
    [HttpGet("lichhen/getall")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<IReadOnlyList<ClinicAppointmentModel>> GetAppointments()
    {
        var claimedAppointmentIds = Clinic.GetEncounters(null, null, null, doctor: null)
            .Where(item => !string.IsNullOrWhiteSpace(item.AppointmentId) && !IsUnassignedDoctor(item.Doctor))
            .Select(item => item.AppointmentId!)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var appointments = Clinic.GetAppointments(null, doctor: null)
            .Where(item => item.Status == "Đã tiếp nhận"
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
        if (appointment is not null && User.IsInRole("Bác sĩ") && appointment.Status != "Đã tiếp nhận") return Forbid();
        if (appointment is not null && !IsCurrentDoctor(appointment.Doctor)
            && !(User.IsInRole("Bác sĩ") && appointment.Status == "Đã tiếp nhận")) return Forbid();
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

    [HttpPost("canlamsang/{id}/tepketqua")]
    [Authorize(Roles = "Admin,Bác sĩ")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Edit)]
    [RequestSizeLimit(10_485_760)]
    [Consumes("multipart/form-data")]
    public async Task<ActionResult> UploadClinicalTestResultFile(string id, IFormFile file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length is <= 0 or > 10_485_760)
            return BadRequest(new { message = "Tệp kết quả bắt buộc và không được vượt quá 10 MB." });
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        var allowedTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            [".pdf"] = "application/pdf", [".png"] = "image/png", [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg"
        };
        if (!allowedTypes.TryGetValue(extension, out var expectedType)
            || !string.Equals(file.ContentType, expectedType, StringComparison.OrdinalIgnoreCase))
            return StatusCode(StatusCodes.Status415UnsupportedMediaType, new { message = "Chỉ nhận PDF, PNG hoặc JPEG." });

        var test = Clinic.GetClinicalTest(id);
        if (test is null) return NotFound(new { message = "Không tìm thấy chỉ định cận lâm sàng." });
        var encounter = Clinic.GetEncounter(test.EncounterId);
        if (encounter is null) return NotFound(new { message = "Không tìm thấy lượt khám." });
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();

        var directory = ClinicalResultFiles.DirectoryPath(environment);
        Directory.CreateDirectory(directory);
        var fileName = $"{Guid.NewGuid():N}{extension}";
        var fullPath = Path.Combine(directory, fileName);
        try
        {
            await using (var stream = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None,
                bufferSize: 64 * 1024, useAsync: true))
                await file.CopyToAsync(stream, cancellationToken);

            var actor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Nhân viên y tế";
            var doctor = User.IsInRole("Bác sĩ") ? actor : null;
            var request = new UpdateClinicClinicalTestResultRequest
            {
                PatientId = test.PatientId,
                EncounterId = test.EncounterId,
                Result = test.Result,
                Unit = test.Unit,
                ResultFile = fileName
            };
            Clinic.UpdateClinicalTestResult(id, request, actor, doctor);
            return Ok(new { success = true, resultFile = $"/bac-si/can-lam-sang/{Uri.EscapeDataString(id)}/tep-ket-qua" });
        }
        catch
        {
            if (System.IO.File.Exists(fullPath)) System.IO.File.Delete(fullPath);
            throw;
        }
    }

    [HttpGet("canlamsang/{id}/tepketqua")]
    [Authorize(Roles = "Admin,Bác sĩ")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult DownloadClinicalTestResultFile(string id)
    {
        var test = Clinic.GetClinicalTest(id);
        if (test is null) return NotFound();
        var encounter = Clinic.GetEncounter(test.EncounterId);
        if (encounter is null) return NotFound();
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
        var path = ClinicalResultFiles.Resolve(environment, test.ResultFile);
        return path is null ? NotFound() : PhysicalFile(path, ClinicalResultFiles.ContentType(path), Path.GetFileName(path));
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
    [Authorize(Roles = "Admin,Bác sĩ")]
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
            string? appointmentStatus;
            using (var appointmentCommand = new SqlCommand(@"
                SELECT MaBenhNhan,TrangThai
                FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
                WHERE MaLichHen=@MaLichHen AND DaXoa=0;",
                connection, transaction))
            {
                appointmentCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = request.AppointmentId;
                using var reader = appointmentCommand.ExecuteReader();
                if (!reader.Read()) return NotFound("Không tìm thấy lịch hẹn.");
                appointmentPatientId = reader.GetString(0);
                appointmentStatus = reader.GetString(1);
            }
            if (!string.Equals(appointmentPatientId, request.PatientId, StringComparison.Ordinal))
                return BadRequest("Lịch hẹn không thuộc bệnh nhân đã chọn.");
            if (appointmentStatus != "Đã tiếp nhận")
                return Conflict("Bệnh nhân chưa check-in hoặc hồ sơ đã được xử lý.");
            // BacSi trên lịch hẹn chỉ là bác sĩ dự kiến. Bác sĩ thực sự được xác định
            // atomically ở đây, khi người đầu tiên bấm Mở hồ sơ.
            string? currentEncounterDoctor;
            using (var encounterCommand = new SqlCommand(@"
                SELECT TOP (1) BacSi
                FROM dbo.LanKham WITH (UPDLOCK,HOLDLOCK)
                WHERE MaLichHen=@MaLichHen AND DaXoa=0;", connection, transaction))
            {
                encounterCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = request.AppointmentId;
                currentEncounterDoctor = encounterCommand.ExecuteScalar() as string;
            }
            if (!IsUnassignedDoctor(currentEncounterDoctor) && !IsCurrentDoctor(currentEncounterDoctor))
                return Conflict("Hồ sơ này đã được bác sĩ khác nhận.");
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

        var patient = Clinic.GetPatient(request.PatientId);
        if (patient is null) return NotFound("Không tìm thấy hồ sơ bệnh nhân.");
        var selectedDrugs = request.Items.Select(item => Clinic.GetDrug(item.DrugId)).ToList();
        if (selectedDrugs.Any(item => item is null)) return BadRequest("Đơn có thuốc không còn tồn tại hoặc đã ngừng bán.");
        var duplicateIngredients = selectedDrugs.Where(item => !string.IsNullOrWhiteSpace(item!.ActiveIngredient))
            .GroupBy(item => NormalizeIngredient(item!.ActiveIngredient), StringComparer.OrdinalIgnoreCase)
            .Where(group => group.Key.Length > 0 && group.Count() > 1)
            .Select(group => string.Join(", ", group.Select(item => item!.Name))).ToList();
        if (duplicateIngredients.Count > 0)
            return Conflict(new { code = "DUPLICATE_ACTIVE_INGREDIENT", message = "Phát hiện trùng hoạt chất trong đơn thuốc.", warnings = duplicateIngredients });
        var allergyText = patient.Allergy.Trim();
        var allergyWarnings = selectedDrugs.Where(item => item is not null && !string.IsNullOrWhiteSpace(item.ActiveIngredient)
                && allergyText.Contains(item.ActiveIngredient, StringComparison.OrdinalIgnoreCase))
            .Select(item => item!.ActiveIngredient).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (allergyWarnings.Count > 0)
            return Conflict(new
            {
                code = "PATIENT_ALLERGY_MATCH",
                message = $"Cảnh báo dị ứng mức {patient.AllergySeverity}: hồ sơ bệnh nhân ghi nhận dị ứng khớp hoạt chất kê đơn.",
                warnings = allergyWarnings
            });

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

    private static string NormalizeIngredient(string? value)
        => new string((value ?? "").Where(char.IsLetterOrDigit).Select(char.ToUpperInvariant).ToArray());

    private static bool IsUnassignedDoctor(string? doctor)
    {
        var value = doctor?.Trim() ?? "";
        return value.Length == 0 || value.Equals("Chưa phân công", StringComparison.OrdinalIgnoreCase);
    }
}

