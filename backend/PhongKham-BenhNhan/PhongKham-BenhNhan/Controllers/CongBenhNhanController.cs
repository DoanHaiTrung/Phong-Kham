using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using PhongKham.Model;
using System.Data;
using System.Data.SqlClient;

namespace PhongKham.API.Controllers;

/// <summary>Các dữ liệu riêng của bệnh nhân đang đăng nhập; không nhận mã hồ sơ từ trình duyệt.</summary>
[ApiController]
[Authorize(Roles = "Bệnh nhân")]
[Route("api/benhnhan")]
public sealed class CongBenhNhanController(IClinicBusiness clinic, IConfiguration configuration, IWebHostEnvironment environment) : ControllerBase
{
    private string? PatientId => User.FindFirst("patient_id")?.Value;
    private readonly string _connectionString = configuration["ConnectionStrings:DefaultConnection"]
        ?? "Server=localhost\\SQLEXPRESS;Database=PhongKhamm;Trusted_Connection=True;TrustServerCertificate=True;ConnectRetryCount=3;ConnectRetryInterval=5;";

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

    [HttpGet("lichhen/danhmuc")]
    public ActionResult GetAppointmentDirectory()
    {
        var doctors = clinic.GetDoctorDirectory();
        return Ok(new
        {
            specialties = doctors.Select(item => item.Specialty).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(item => item),
            doctors
        });
    }

    [HttpGet("lichhen/khunggio")]
    public ActionResult<IReadOnlyList<ClinicAppointmentSlotModel>> GetAppointmentSlots(
        [FromQuery] DateOnly date, [FromQuery] string specialty, [FromQuery] string? doctor = null)
    {
        if (date == default || string.IsNullOrWhiteSpace(specialty)) return BadRequest("Ngày và chuyên khoa là bắt buộc.");
        return Ok(clinic.GetAvailableAppointmentSlots(date, specialty, doctor));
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
        if (request.StartAt <= DateTime.UtcNow || string.IsNullOrWhiteSpace(request.Specialty)
            || string.IsNullOrWhiteSpace(request.Doctor))
            return BadRequest(new { message = "Vui lòng chọn chuyên khoa, bác sĩ và khung giờ trong tương lai." });
        request.Specialty = request.Specialty.Trim();
        request.Doctor = request.Doctor.Trim();
        request.Reason = request.Reason?.Trim() ?? "";
        var appointmentId = clinic.CreatePatientAppointment(patientId, request);
        if (string.IsNullOrWhiteSpace(appointmentId))
            return NotFound(new { success = false, message = "Tài khoản chưa được liên kết với hồ sơ bệnh nhân hợp lệ." });
        return Created($"/api/benhnhan/lichhen/{appointmentId}", new
        {
            success = true,
            id = appointmentId,
            message = "Đặt lịch thành công. Lịch hẹn đang chờ phòng khám xác nhận."
        });
    }

    /// <summary>Đổi lịch cho lịch hẹn còn chờ xác nhận hoặc đã được tiếp nhận.</summary>
    [HttpPut("lichhen/{id}")]
    public ActionResult RescheduleAppointment(string id, [FromBody] SaveClinicAppointmentRequest request)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
        try
        {
            clinic.UpdatePatientAppointment(id, patientId, request);
            return Ok(new { success = true, message = "Đã gửi yêu cầu đổi lịch; lịch đang chờ phòng khám xác nhận." });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new { message = exception.Message });
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    /// <summary>Hủy mềm một lịch hẹn thuộc hồ sơ bệnh nhân đang đăng nhập.</summary>
    [HttpDelete("lichhen/{id}")]
    public ActionResult CancelAppointment(string id)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
        using var connection = new SqlConnection(_connectionString);
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.Serializable);
        string? ownerId;
        string? status;
        DateTime startAt;
        using (var readCommand = new SqlCommand(@"
            SELECT MaBenhNhan,ThoiGianHen,TrangThai FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;", connection, transaction))
        {
            readCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            using var reader = readCommand.ExecuteReader();
            if (!reader.Read()) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
            ownerId = reader.GetString(0);
            startAt = DateTime.SpecifyKind(reader.GetDateTime(1), DateTimeKind.Utc);
            status = reader.IsDBNull(2) ? null : reader.GetString(2);
        }
        if (!string.Equals(ownerId, patientId, StringComparison.Ordinal)) return Forbid();
        if (status is not ("Chờ xác nhận" or "Đã xác nhận"))
            return Conflict(new { success = false, message = "Không thể hủy lịch hẹn đã tiếp nhận hoặc đã được xử lý." });
        if (startAt <= DateTime.UtcNow)
            return Conflict(new { success = false, message = "Không thể hủy lịch đã bắt đầu." });
        using (var updateCommand = new SqlCommand(@"
            UPDATE dbo.LichHen SET DaXoa=1,TrangThai=N'Đã hủy'
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;", connection, transaction))
        {
            updateCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            updateCommand.ExecuteNonQuery();
        }
        NhacLichHen.CancelPendingAppointmentReminders(connection, transaction, id);
        transaction.Commit();
        clinic.InvalidateAppointmentCaches();
        return Ok(new { success = true, message = "Đã hủy lịch hẹn thành công." });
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

    [HttpGet("canlamsang/{id}/tepketqua")]
    public ActionResult DownloadClinicalTestResultFile(string id)
    {
        var patientId = PatientId;
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
        var test = clinic.GetClinicalTest(id);
        if (test is null || !string.Equals(test.PatientId, patientId, StringComparison.Ordinal)) return NotFound();
        var path = ClinicalResultFiles.Resolve(environment, test.ResultFile);
        return path is null ? NotFound() : PhysicalFile(path, ClinicalResultFiles.ContentType(path), Path.GetFileName(path));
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
