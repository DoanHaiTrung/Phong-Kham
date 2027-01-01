using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Text.RegularExpressions;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize(Roles = "Bệnh nhân")]
[Route("api/benhnhan")]
public sealed class CongBenhNhanController(
    IClinicBusiness clinic) : ControllerBase
{
    private string? PatientId => User.FindFirst("patient_id")?.Value;

    [HttpGet("hoso")]
    public ActionResult<ClinicPatientModel> GetProfile()
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound(new { message = "Tài khoản chưa được liên kết với hồ sơ bệnh nhân." });
            var profile = clinic.GetPatient(patientId);
            return profile is null ? NotFound() : Ok(profile);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy hồ sơ.");
        }
    }

    // Bệnh nhân chỉ sửa được họ tên, ngày sinh, điện thoại, email; CCCD không nằm trong yêu cầu.
    [HttpPut("hoso")]
    public ActionResult<ClinicPatientModel> UpdateProfile([FromBody] UpdateOwnProfileRequest request)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound(new { message = "Tài khoản chưa được liên kết với hồ sơ bệnh nhân." });
            request.Name = (request.Name ?? "").Trim();
            request.Phone = (request.Phone ?? "").Trim();
            request.Email = (request.Email ?? "").Trim();
            if (request.Name.Length is < 2 or > 150)
                return BadRequest(new { message = "Họ tên phải từ 2 đến 150 ký tự." });
            if (!Regex.IsMatch(request.Phone, @"^0\d{9}$"))
                return BadRequest(new { message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0." });
            if (request.Email.Length > 150 || (request.Email.Length > 0 && !Regex.IsMatch(request.Email, @"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")))
                return BadRequest(new { message = "Email không hợp lệ." });
            if (request.DateOfBirth is { } birth && (birth.Year < 1900 || birth.Date > DateTime.UtcNow.AddHours(7).Date))
                return BadRequest(new { message = "Ngày sinh không hợp lệ." });
            try
            {
                clinic.UpdateOwnProfile(patientId, request);
            }
            catch (InvalidOperationException ex) when (ex.Message.Contains("50012", StringComparison.Ordinal))
            {
                return Conflict(new { message = "Email hoặc số điện thoại đã được tài khoản khác sử dụng." });
            }
            return Ok(clinic.GetPatient(patientId));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật hồ sơ.");
        }
    }

    // Đặt nhắc lịch qua SMS hoặc email; thủ tục kiểm tra lịch thuộc đúng bệnh nhân.
    [HttpPost("lichhen/{MaLichHen}/nhac")]
    public ActionResult SetReminder([FromRoute(Name = "MaLichHen")] string id, [FromBody] AppointmentReminderRequest request)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var channel = (request.Channel ?? "").Trim().ToUpperInvariant();
            if (channel is not ("SMS" or "EMAIL")) return BadRequest(new { message = "Vui lòng chọn nhắc qua SMS hoặc email." });
            try
            {
                var reminder = clinic.SetAppointmentReminder(id, patientId, channel);
                return reminder is null ? Conflict(new { message = "Không thể đặt lịch nhắc." }) : Ok(reminder);
            }
            catch (InvalidOperationException ex) when (ex.Message.Contains("50001", StringComparison.Ordinal))
            {
                return NotFound(new { message = "Lịch hẹn không tồn tại hoặc không thuộc hồ sơ của bạn." });
            }
            catch (InvalidOperationException ex) when (ex.Message.Contains("50142", StringComparison.Ordinal))
            {
                return Conflict(new { message = "Lịch này đã qua hoặc đã đóng nên không thể đặt nhắc." });
            }
            catch (InvalidOperationException ex) when (ex.Message.Contains("50143", StringComparison.Ordinal))
            {
                return Conflict(new { message = channel == "SMS"
                    ? "Hồ sơ chưa có số điện thoại. Vui lòng bổ sung trong hồ sơ."
                    : "Hồ sơ chưa có email. Vui lòng bổ sung trong hồ sơ." });
            }
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể đặt lịch nhắc.");
        }
    }

    [HttpGet("lichhen/getall")]
    public ActionResult<IReadOnlyList<ClinicAppointmentModel>> GetAppointments()
    {
        try
        {
            var patientId = PatientId;
            return string.IsNullOrWhiteSpace(patientId) ? NotFound() : Ok(clinic.GetAppointments(patientId, null));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách lịch hẹn.");
        }
    }

    [HttpGet("lichhen/{MaLichHen}")]
    public ActionResult<ClinicAppointmentModel> GetAppointment([FromRoute(Name = "MaLichHen")] string id)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var appointment = clinic.GetAppointment(id);
            if (appointment is null) return NotFound();
            return string.Equals(appointment.PatientId, patientId, StringComparison.Ordinal)
                ? Ok(appointment)
                : Forbid();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin lịch hẹn.");
        }
    }

    [HttpPost("lichhen")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public ActionResult CreateAppointment([FromBody] SaveClinicAppointmentRequest request)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound(new { message = "Tài khoản chưa được liên kết với hồ sơ bệnh nhân." });
            if (request.StartAt <= DateTime.UtcNow || string.IsNullOrWhiteSpace(request.Specialty)
                || request.ServiceIds is null || request.ServiceIds.Count == 0)
                return BadRequest(new { message = "Vui lòng chọn chuyên khoa, thời gian khám và ít nhất một dịch vụ." });
            try
            {
                var appointmentId = clinic.CreatePatientAppointment(patientId, request);
                return string.IsNullOrWhiteSpace(appointmentId)
                    ? Conflict(new { message = "Không thể tạo lịch hẹn. Vui lòng thử lại sau." })
                    : Created($"/api/benhnhan/lichhen/{appointmentId}", new
                    {
                        id = appointmentId,
                        message = "Đặt lịch thành công. Vui lòng đến đúng giờ để lễ tân check-in."
                    });
            }
            catch (InvalidOperationException ex)
            {
                return this.Loi(ex, "Không thể xử lý lịch hẹn.");
            }
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể tạo lịch hẹn.");
        }
    }

    [HttpPut("lichhen/{MaLichHen}")]
    public ActionResult UpdateAppointment([FromRoute(Name = "MaLichHen")] string id, [FromBody] SaveClinicAppointmentRequest request)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var current = clinic.GetAppointment(id);
            if (current is null) return NotFound();
            if (!string.Equals(current.PatientId, patientId, StringComparison.Ordinal)) return Forbid();
            if (DateTime.UtcNow > current.BookedAt.AddMinutes(30))
                return Conflict(new { message = "Đã quá 30 phút kể từ lúc đăng ký, bạn không thể sửa lịch hẹn." });
            if (current.Status is not ("Đã đặt lịch"))
                return Conflict(new { message = "Lịch đã được lễ tân tiếp nhận nên không thể chỉnh sửa." });
            if (request.StartAt <= DateTime.UtcNow || string.IsNullOrWhiteSpace(request.Specialty)
                || request.ServiceIds is null || request.ServiceIds.Count == 0)
                return BadRequest(new { message = "Vui lòng chọn chuyên khoa, thời gian khám trong tương lai và ít nhất một dịch vụ." });
            try
            {
                clinic.UpdatePatientAppointment(id, patientId, request);
                return Ok(clinic.GetAppointment(id));
            }
            catch (InvalidOperationException ex) { return this.Loi(ex, "Không thể xử lý lịch hẹn."); }
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật lịch hẹn.");
        }
    }

    [HttpDelete("lichhen/{MaLichHen}")]
    public ActionResult CancelAppointment([FromRoute(Name = "MaLichHen")] string id)
    {
        try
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
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể hủy lịch hẹn.");
        }
    }

    [HttpGet("lankham/getall")]
    public ActionResult<IReadOnlyList<ClinicEncounterModel>> GetEncounters()
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var paidEncounterIds = PaidEncounterIds(patientId);
            return Ok(clinic.GetEncounters(patientId: patientId).Where(x => x.Id is not null && paidEncounterIds.Contains(x.Id)).ToList());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách lượt khám.");
        }
    }

    [HttpGet("canlamsang/getall")]
    public ActionResult<IReadOnlyList<ClinicClinicalTestModel>> GetClinicalTests([FromQuery(Name = "MaLanKham")] string? encounterId = null)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var paidEncounterIds = PaidEncounterIds(patientId);
            return Ok(clinic.GetClinicalTests(patientId, encounterId)
                .Where(x => paidEncounterIds.Contains(x.EncounterId)).ToList());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy kết quả cận lâm sàng.");
        }
    }

    [HttpGet("lankham/{MaLanKham}")]
    public ActionResult<ClinicEncounterModel> GetEncounter([FromRoute(Name = "MaLanKham")] string id)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var encounter = clinic.GetEncounter(id);
            if (encounter is null) return NotFound();
            if (!string.Equals(encounter.PatientCode, patientId, StringComparison.Ordinal)) return Forbid();
            return PaidEncounterIds(patientId).Contains(encounter.Id) ? Ok(encounter) : NotFound();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin lượt khám.");
        }
    }

    [HttpGet("donthuoc/getall")]
    public ActionResult<IReadOnlyList<ClinicPrescriptionModel>> GetPrescriptions()
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var paidEncounterIds = PaidEncounterIds(patientId);
            return Ok(clinic.GetPrescriptions(patientId)
                .Where(x => paidEncounterIds.Contains(x.EncounterId)).ToList());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách đơn thuốc.");
        }
    }

    [HttpGet("donthuoc/{MaDonThuoc}")]
    public ActionResult<ClinicPrescriptionModel> GetPrescription([FromRoute(Name = "MaDonThuoc")] string id)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var prescription = clinic.GetPrescription(id);
            if (prescription is null) return NotFound();
            if (!string.Equals(prescription.PatientId, patientId, StringComparison.Ordinal)) return Forbid();
            return PaidEncounterIds(patientId).Contains(prescription.EncounterId) ? Ok(prescription) : NotFound();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin đơn thuốc.");
        }
    }

    [HttpGet("hoadon/getall")]
    public ActionResult<IReadOnlyList<ClinicInvoiceModel>> GetInvoices()
    {
        try
        {
            var patientId = PatientId;
            return string.IsNullOrWhiteSpace(patientId) ? NotFound() : Ok(clinic.GetInvoices(patientId, null, null, null, null));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách hóa đơn.");
        }
    }

    [HttpGet("hoadon/{MaHoaDon}")]
    public ActionResult<ClinicInvoiceModel> GetInvoice([FromRoute(Name = "MaHoaDon")] string id)
    {
        try
        {
            var patientId = PatientId;
            if (string.IsNullOrWhiteSpace(patientId)) return NotFound();
            var invoice = clinic.GetInvoice(id);
            if (invoice is null) return NotFound();
            return string.Equals(invoice.PatientId, patientId, StringComparison.Ordinal)
                ? Ok(invoice)
                : Forbid();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin hóa đơn.");
        }
    }

    private HashSet<string> PaidEncounterIds(string patientId)
        => clinic.GetInvoices(patientId, null, null, null, null)
            .Where(invoice => invoice.Status == "Đã thanh toán" && !string.IsNullOrWhiteSpace(invoice.EncounterId))
            .Select(invoice => invoice.EncounterId!)
            .ToHashSet(StringComparer.Ordinal);
}
