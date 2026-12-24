using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using System;
using System.Data;
using System.Data.SqlClient;
using System.Security.Claims;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu và quản lý lịch hẹn khám.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class LichHenController(IClinicBusiness clinic, IConfiguration configuration) : ControllerNenPhongKham(clinic)
{
    private readonly string _connectionString = configuration["ConnectionStrings:DefaultConnection"]
        ?? "Server=localhost\\SQLEXPRESS;Database=PhongKhamm;Trusted_Connection=True;TrustServerCertificate=True;ConnectRetryCount=3;ConnectRetryInterval=5;";

    // Giới hạn lịch theo bệnh nhân hoặc bác sĩ đang đăng nhập khi vai trò yêu cầu.
    [HttpGet("lichhen/getall")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<IReadOnlyList<ClinicAppointmentModel>> GetAppointments()
    {
        var doctor = CurrentDoctorFilter;
        var doctorView = User.IsInRole("Bác sĩ");
        if (doctorView) doctor = null;
        var patientId = User.IsInRole("Bệnh nhân") ? User.FindFirst("patient_id")?.Value : null;
        if (User.IsInRole("Bệnh nhân") && string.IsNullOrWhiteSpace(patientId)) return Forbid();
        using var connection = new SqlConnection(_connectionString);
        connection.Open();
        using var command = new SqlCommand(@"
            SELECT h.MaLichHen AS Id,h.MaLichHen AS Code,h.MaBenhNhan AS PatientId,
                   h.MaBenhNhan AS PatientCode,b.HoTen AS PatientName,
                   ISNULL(b.SoDienThoai,N'') AS PatientPhone,ISNULL(b.Email,N'') AS PatientEmail,
                   h.ThoiGianHen AS StartAt,ISNULL(h.ChuyenKhoa,N'') AS Specialty,
                   h.BacSi AS Doctor,ISNULL(h.LyDoKham,N'') AS Reason,h.TrangThai AS Status
            FROM dbo.LichHen h
            INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan=h.MaBenhNhan
            WHERE h.DaXoa=0 AND b.DaXoa=0
              AND (@MaBenhNhan IS NULL OR h.MaBenhNhan=@MaBenhNhan)
              AND (@BacSi IS NULL OR h.BacSi=@BacSi)
              AND (@BacSiView=0 OR h.TrangThai=N'Đã xác nhận')
            ORDER BY h.ThoiGianHen DESC,h.MaLichHen DESC;",
            connection);
        command.Parameters.Add("@MaBenhNhan", SqlDbType.NVarChar, 30).Value = (object?)patientId ?? DBNull.Value;
        command.Parameters.Add("@BacSi", SqlDbType.NVarChar, 150).Value = (object?)doctor ?? DBNull.Value;
        command.Parameters.Add("@BacSiView", SqlDbType.Bit).Value = doctorView;
        using var reader = command.ExecuteReader();
        var appointments = new List<ClinicAppointmentModel>();
        while (reader.Read()) appointments.Add(ReadAppointment(reader));
        return Ok(appointments);
    }

    // Trả chi tiết lịch hẹn theo mã.
    [HttpGet("lichhen/{id}")]
    [PermissionAuthorize("Lịch hẹn")]
    public ActionResult<ClinicAppointmentModel> GetAppointment(string id)
    {
        ClinicAppointmentModel? appointment;
        using (var connection = new SqlConnection(_connectionString))
        {
            connection.Open();
            using var command = new SqlCommand(@"
                SELECT h.MaLichHen AS Id,h.MaLichHen AS Code,h.MaBenhNhan AS PatientId,
                       h.MaBenhNhan AS PatientCode,b.HoTen AS PatientName,
                       ISNULL(b.SoDienThoai,N'') AS PatientPhone,ISNULL(b.Email,N'') AS PatientEmail,
                       h.ThoiGianHen AS StartAt,ISNULL(h.ChuyenKhoa,N'') AS Specialty,
                       h.BacSi AS Doctor,ISNULL(h.LyDoKham,N'') AS Reason,h.TrangThai AS Status
                FROM dbo.LichHen h
                INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan=h.MaBenhNhan
                WHERE h.MaLichHen=@MaLichHen AND h.DaXoa=0 AND b.DaXoa=0;",
                connection);
            command.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            using var reader = command.ExecuteReader();
            appointment = reader.Read() ? ReadAppointment(reader) : null;
        }
        if (appointment is not null && User.IsInRole("Bác sĩ") && appointment.Status != "Đã xác nhận") return Forbid();
        if (appointment is not null && User.IsInRole("Bác sĩ")
            && !IsCurrentDoctor(appointment.Doctor) && !IsUnassignedDoctor(appointment.Doctor)) return Forbid();
        if (appointment is not null && User.IsInRole("Bệnh nhân") &&
            !string.Equals(appointment.PatientId, User.FindFirst("patient_id")?.Value, StringComparison.Ordinal))
            return Forbid();
        return appointment is null ? NotFound() : Ok(appointment);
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
        if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.Specialty))
            return BadRequest(new { message = "Mã bệnh nhân và chuyên khoa là bắt buộc." });
        if (request.StartAt <= DateTime.UtcNow)
            return BadRequest(new { message = "Thời gian hẹn phải nằm trong tương lai." });
        // Lễ tân xác nhận trước; sau đó lịch mới xuất hiện trong danh sách bác sĩ.
        request.PatientId = request.PatientId.Trim();
        request.Specialty = request.Specialty.Trim();
        request.Reason = request.Reason?.Trim() ?? "";

        using var connection = new SqlConnection(_connectionString);
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.ReadCommitted);

        using (var patientCommand = new SqlCommand(
                   "SELECT COUNT_BIG(1) FROM dbo.BenhNhan WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0;",
                   connection, transaction))
        {
            patientCommand.Parameters.Add("@MaBenhNhan", SqlDbType.NVarChar, 30).Value = request.PatientId;
            if (Convert.ToInt64(patientCommand.ExecuteScalar()) == 0)
                return NotFound(new { success = false, message = "Không tìm thấy hồ sơ bệnh nhân." });
        }

        string appointmentId;
        using (var insertCommand = new SqlCommand(@"
            INSERT dbo.LichHen(MaBenhNhan,BacSi,ChuyenKhoa,ThoiGianHen,LyDoKham,TrangThai)
            OUTPUT INSERTED.MaLichHen
            VALUES(@MaBenhNhan,N'Chưa phân công',@ChuyenKhoa,@ThoiGianHen,@LyDoKham,N'Chờ xác nhận');",
                   connection, transaction))
        {
            insertCommand.Parameters.Add("@MaBenhNhan", SqlDbType.NVarChar, 30).Value = request.PatientId;
            insertCommand.Parameters.Add("@ChuyenKhoa", SqlDbType.NVarChar, 150).Value = request.Specialty;
            insertCommand.Parameters.Add("@ThoiGianHen", SqlDbType.DateTime2).Value = DateTime.SpecifyKind(request.StartAt, DateTimeKind.Utc);
            insertCommand.Parameters.Add("@LyDoKham", SqlDbType.NVarChar, 500).Value = request.Reason;
            appointmentId = Convert.ToString(insertCommand.ExecuteScalar())
                ?? throw new InvalidOperationException("Không nhận được mã lịch hẹn sau khi lưu.");
        }

        QueueAppointmentReminders(connection, transaction, appointmentId, request.PatientId, request.Specialty, request.StartAt);
        transaction.Commit();
        Clinic.InvalidateAppointmentCaches();
        return StatusCode(StatusCodes.Status201Created, new
        {
            success = true,
            message = "Đặt lịch thành công. Lịch hẹn đang chờ phòng khám xác nhận.",
            id = appointmentId
        });
    }

    /// <summary>Lễ tân xác nhận đã tiếp nhận yêu cầu đặt lịch.</summary>
    [HttpPost("letan/lichhen/{id}/xacnhan")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult ReceptionConfirmAppointment(string id)
    {
        using var connection = new SqlConnection(_connectionString);
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.Serializable);
        string? patientId;
        string? status;
        using (var lockCommand = new SqlCommand(@"
            SELECT MaBenhNhan,TrangThai FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;", connection, transaction))
        {
            lockCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            using var reader = lockCommand.ExecuteReader();
            if (!reader.Read()) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
            patientId = reader.GetString(0);
            status = reader.GetString(1);
        }
        if (status is not ("Chờ xác nhận" or "Chờ phân công"))
            return Conflict(new { success = false, message = "Lịch hẹn không còn chờ lễ tân xác nhận." });

        using (var updateCommand = new SqlCommand(@"
            UPDATE dbo.LichHen SET TrangThai=N'Đã xác nhận' WHERE MaLichHen=@MaLichHen AND DaXoa=0;
            IF NOT EXISTS (SELECT 1 FROM dbo.LanKham WITH (UPDLOCK,HOLDLOCK) WHERE MaLichHen=@MaLichHen AND DaXoa=0)
                INSERT dbo.LanKham(MaBenhNhan,MaLichHen,BacSi,TrangThai)
                VALUES(@MaBenhNhan,@MaLichHen,N'Chưa phân công',N'Đang khám');",
                   connection, transaction))
        {
            updateCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            updateCommand.Parameters.Add("@MaBenhNhan", SqlDbType.NVarChar, 30).Value = patientId!;
            updateCommand.ExecuteNonQuery();
        }
        transaction.Commit();
        Clinic.InvalidateAppointmentCaches();
        return Ok(new { success = true, message = "Lịch hẹn đã được duyệt và tiếp nhận." });
    }

    /// <summary>Lễ tân từ chối yêu cầu đặt lịch do bệnh nhân gửi.</summary>
    [HttpPost("letan/lichhen/{id}/tuchoi")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult ReceptionRejectAppointment(string id)
    {
        using var connection = new SqlConnection(_connectionString);
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.Serializable);
        using (var lockCommand = new SqlCommand(
                   "SELECT TrangThai FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK) WHERE MaLichHen=@MaLichHen AND DaXoa=0;",
                   connection, transaction))
        {
            lockCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            var status = Convert.ToString(lockCommand.ExecuteScalar());
            if (status is null) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
            if (status is not ("Chờ xác nhận" or "Chờ phân công"))
                return Conflict(new { success = false, message = "Lịch hẹn không còn chờ lễ tân tiếp nhận." });
        }
        using (var updateCommand = new SqlCommand(@"
            UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
            WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
            UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
            WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');
            UPDATE dbo.LichHen SET TrangThai=N'Đã từ chối' WHERE MaLichHen=@MaLichHen AND DaXoa=0;",
                   connection, transaction))
        {
            updateCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            updateCommand.ExecuteNonQuery();
        }
        transaction.Commit();
        Clinic.InvalidateAppointmentCaches();
        return Ok(new { success = true, message = "Đã từ chối lịch hẹn." });
    }

    // Lễ tân được đổi lịch đã tiếp nhận; chỉ Admin có thể sửa trạng thái nghiệp vụ.
    [HttpPut("letan/lichhen/{id}")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Edit)]
    public ActionResult UpdateAppointment(string id, [FromBody] SaveClinicAppointmentRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Specialty) || request.StartAt <= DateTime.UtcNow)
            return BadRequest(new { success = false, message = "Chọn chuyên khoa và thời gian hẹn trong tương lai." });

        using var connection = new SqlConnection(_connectionString);
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.Serializable);
        string patientId;
        string? status;
        using (var lockCommand = new SqlCommand(@"
            SELECT MaBenhNhan,TrangThai FROM dbo.LichHen WITH(UPDLOCK,HOLDLOCK)
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;",
                   connection, transaction))
        {
            lockCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            using var reader = lockCommand.ExecuteReader();
            if (!reader.Read()) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
            patientId = reader.GetString(0);
            status = reader.GetString(1);
        }
        if (status is "Đã hủy" or "Đã huỷ" or "Đã hoàn thành" or "Hoàn thành" or "Đã từ chối")
            return Conflict(new { success = false, message = "Lịch hẹn đã kết thúc hoặc bị hủy, không thể đổi lịch." });

        using (var updateCommand = new SqlCommand(@"
            UPDATE dbo.LichHen
            SET ChuyenKhoa=@ChuyenKhoa,ThoiGianHen=@ThoiGianHen,LyDoKham=@LyDoKham
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;
            SELECT MaBenhNhan FROM dbo.LichHen WHERE MaLichHen=@MaLichHen AND DaXoa=0;",
                   connection, transaction))
        {
            updateCommand.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            updateCommand.Parameters.Add("@ChuyenKhoa", SqlDbType.NVarChar, 150).Value = request.Specialty.Trim();
            updateCommand.Parameters.Add("@ThoiGianHen", SqlDbType.DateTime2).Value = DateTime.SpecifyKind(request.StartAt, DateTimeKind.Utc);
            updateCommand.Parameters.Add("@LyDoKham", SqlDbType.NVarChar, 500).Value = (object?)(request.Reason?.Trim()) ?? DBNull.Value;
            patientId = Convert.ToString(updateCommand.ExecuteScalar()) ?? "";
        }
        if (string.IsNullOrWhiteSpace(patientId)) return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        CancelPendingAppointmentReminders(connection, transaction, id);
        QueueAppointmentReminders(connection, transaction, id, patientId, request.Specialty.Trim(), request.StartAt);
        transaction.Commit();
        Clinic.InvalidateAppointmentCaches();
        return Ok(new { success = true, message = "Cập nhật lịch hẹn thành công." });
    }

    // Hủy lịch bằng xóa mềm.
    [HttpDelete("quantri/lichhen/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Lịch hẹn", PermissionAction.Delete)]
    public ActionResult DeleteAppointment(string id)
    {
        using var connection = new SqlConnection(_connectionString);
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.ReadCommitted);
        using (var command = new SqlCommand(@"
            UPDATE dbo.LichHen SET DaXoa=1,TrangThai=N'Đã hủy'
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;
            SELECT @@ROWCOUNT;", connection, transaction))
        {
            command.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
            if (Convert.ToInt32(command.ExecuteScalar()) == 0)
                return NotFound(new { success = false, message = "Không tìm thấy lịch hẹn." });
        }
        CancelPendingAppointmentReminders(connection, transaction, id);
        transaction.Commit();
        Clinic.InvalidateAppointmentCaches();
        return Ok(new { success = true, message = "Đã hủy lịch hẹn." });
    }

    internal static void CancelPendingAppointmentReminders(SqlConnection connection, SqlTransaction transaction, string id)
    {
        using var command = new SqlCommand(@"
            UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
            WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
            UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
            WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');",
            connection, transaction);
        command.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
        command.ExecuteNonQuery();
    }

    internal static void QueueAppointmentReminders(SqlConnection connection, SqlTransaction transaction,
        string id, string patientId, string specialty, DateTime startAt)
    {
        using var command = new SqlCommand(@"
            DECLARE @Now DATETIME2=SYSUTCDATETIME();
            INSERT dbo.LichHenNhac(MaLichHen,Kenh,ThoiGianDuKien,DiaChiNhan,TrangThai,NoiDung)
            SELECT @MaLichHen,x.Kenh,m.ThoiGianDuKien,x.DiaChiNhan,N'CHO_GUI',m.NoiDung
            FROM dbo.BenhNhan b
            CROSS APPLY
            (
                SELECT N'EMAIL' AS Kenh,CONVERT(NVARCHAR(150),NULLIF(LTRIM(RTRIM(b.Email)),N'')) AS DiaChiNhan
                UNION ALL
                SELECT N'SMS',CONVERT(NVARCHAR(150),NULLIF(LTRIM(RTRIM(b.SoDienThoai)),N''))
            ) x
            CROSS APPLY
            (
                VALUES (@Now,CONCAT(N'Bạn đã đặt lịch khám ',@ChuyenKhoa,N' vào ',CONVERT(NVARCHAR(20),@ThoiGianHen,120),N'.')),
                       (DATEADD(HOUR,-24,@ThoiGianHen),CONCAT(N'Nhắc bạn có lịch khám ',@ChuyenKhoa,N' vào ',CONVERT(NVARCHAR(20),@ThoiGianHen,120),N'.'))
            ) m(ThoiGianDuKien,NoiDung)
            WHERE b.MaBenhNhan=@MaBenhNhan AND b.DaXoa=0
              AND x.DiaChiNhan IS NOT NULL AND m.ThoiGianDuKien>=@Now;",
            connection, transaction);
        command.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
        command.Parameters.Add("@MaBenhNhan", SqlDbType.NVarChar, 30).Value = patientId;
        command.Parameters.Add("@ChuyenKhoa", SqlDbType.NVarChar, 150).Value = specialty;
        command.Parameters.Add("@ThoiGianHen", SqlDbType.DateTime2).Value = DateTime.SpecifyKind(startAt, DateTimeKind.Utc);
        command.ExecuteNonQuery();
    }

    private static ClinicAppointmentModel ReadAppointment(SqlDataReader reader) => new()
    {
        Id = reader["Id"] as string ?? "",
        Code = reader["Code"] as string ?? "",
        PatientId = reader["PatientId"] as string ?? "",
        PatientCode = reader["PatientCode"] as string ?? "",
        PatientName = reader["PatientName"] as string ?? "",
        PatientPhone = reader["PatientPhone"] as string ?? "",
        PatientEmail = reader["PatientEmail"] as string ?? "",
        StartAt = DateTime.SpecifyKind(Convert.ToDateTime(reader["StartAt"]), DateTimeKind.Utc),
        Specialty = reader["Specialty"] as string ?? "",
        Doctor = reader["Doctor"] as string ?? "",
        Reason = reader["Reason"] as string ?? "",
        Status = reader["Status"] as string ?? ""
    };

    private static bool IsUnassignedDoctor(string? doctor)
    {
        var value = doctor?.Trim() ?? "";
        return value.Length == 0 || value.Equals("Chưa phân công", StringComparison.OrdinalIgnoreCase);
    }
}
