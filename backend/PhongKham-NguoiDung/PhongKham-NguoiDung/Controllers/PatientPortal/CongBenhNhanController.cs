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
public sealed class CongBenhNhanController(IClinicBusiness clinic, IConfiguration configuration) : ControllerBase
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
        request.Specialty = request.Specialty.Trim();
        request.Reason = request.Reason?.Trim() ?? "";
        using var connection = new SqlConnection(_connectionString);
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.ReadCommitted);
        string appointmentId;
        using (var insertCommand = new SqlCommand(@"
            INSERT dbo.LichHen(MaBenhNhan,BacSi,ChuyenKhoa,ThoiGianHen,LyDoKham,TrangThai)
            OUTPUT INSERTED.MaLichHen
            SELECT @MaBenhNhan,N'Chưa phân công',@ChuyenKhoa,@ThoiGianHen,@LyDoKham,N'Chờ xác nhận'
            WHERE EXISTS (SELECT 1 FROM dbo.BenhNhan WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0);",
                   connection, transaction))
        {
            insertCommand.Parameters.Add("@MaBenhNhan", SqlDbType.NVarChar, 30).Value = patientId;
            insertCommand.Parameters.Add("@ChuyenKhoa", SqlDbType.NVarChar, 150).Value = request.Specialty;
            insertCommand.Parameters.Add("@ThoiGianHen", SqlDbType.DateTime2).Value = DateTime.SpecifyKind(request.StartAt, DateTimeKind.Utc);
            insertCommand.Parameters.Add("@LyDoKham", SqlDbType.NVarChar, 500).Value = request.Reason;
            appointmentId = Convert.ToString(insertCommand.ExecuteScalar()) ?? "";
        }
        if (string.IsNullOrWhiteSpace(appointmentId))
            return NotFound(new { success = false, message = "Tài khoản chưa được liên kết với hồ sơ bệnh nhân hợp lệ." });

        LichHenController.QueueAppointmentReminders(connection, transaction, appointmentId,
            patientId, request.Specialty, request.StartAt);
        transaction.Commit();
        clinic.InvalidateAppointmentCaches();
        return Created($"/api/benhnhan/lichhen/{appointmentId}", new
        {
            success = true,
            id = appointmentId,
            message = "Đặt lịch thành công. Lịch hẹn đang chờ phòng khám xác nhận."
        });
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
        DateTime startAt;
        using (var readCommand = new SqlCommand(@"
            SELECT MaBenhNhan,ThoiGianHen FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;", connection, transaction))
        {
            readCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            using var reader = readCommand.ExecuteReader();
            if (!reader.Read()) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
            ownerId = reader.GetString(0);
            startAt = DateTime.SpecifyKind(reader.GetDateTime(1), DateTimeKind.Utc);
        }
        if (!string.Equals(ownerId, patientId, StringComparison.Ordinal)) return Forbid();
        if (startAt <= DateTime.UtcNow)
            return Conflict(new { success = false, message = "Không thể hủy lịch đã bắt đầu." });
        using (var updateCommand = new SqlCommand(@"
            UPDATE dbo.LichHen SET DaXoa=1,TrangThai=N'Đã hủy'
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;", connection, transaction))
        {
            updateCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            updateCommand.ExecuteNonQuery();
        }
        LichHenController.CancelPendingAppointmentReminders(connection, transaction, id);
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
