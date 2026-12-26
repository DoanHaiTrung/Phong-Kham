using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu hóa đơn phục vụ thu phí và quản trị.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class HoaDonController(IClinicBusiness clinic, IConfiguration configuration) : ControllerNenPhongKham(clinic)
{
    private readonly IConfiguration _configuration = configuration;
    // Nhân viên thu phí được xem danh sách hóa đơn.
    [HttpGet("hoadon/getall")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<IReadOnlyList<ClinicInvoiceModel>> GetInvoices()
    {
        return Ok(Clinic.GetInvoices(patientId: null, keyword: null, status: null, from: null, to: null));
    }

    [HttpGet("hoadon/paged")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<ClinicPagedResponse<ClinicInvoiceModel>> GetInvoicesPage(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        [FromQuery] string? keyword = null,
        [FromQuery] string? status = null,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null)
    {
        if (page < 1 || pageSize < 1 || pageSize > 200)
            return BadRequest(new { message = "Trang hoặc kích thước trang không hợp lệ." });
        if (from.HasValue && to.HasValue && from.Value > to.Value)
            return BadRequest(new { message = "Ngày bắt đầu không thể sau ngày kết thúc." });
        return Ok(Clinic.GetInvoicesPage(page, pageSize, keyword, status, from, to));
    }

    [HttpGet("hoadon/luot-kham-chua-thu")]
    [Authorize(Roles = "Admin,Lễ tân")]
    public ActionResult<IReadOnlyList<ClinicUncollectedEncounterModel>> GetUncollectedEncounters()
        => Ok(Clinic.GetUncollectedEncounters());

    [HttpGet("billing/encounters")]
    [Authorize(Roles = "Admin,Lễ tân")]
    public ActionResult<IReadOnlyList<ClinicUncollectedEncounterModel>> GetBillingEncounters()
        => Ok(Clinic.GetUncollectedEncounters());

    [HttpGet("hoadon/bang-gia-kham")]
    [Authorize(Roles = "Admin")]
    public ActionResult<IReadOnlyList<ClinicConsultationFeeModel>> GetConsultationFees()
        => Ok(Clinic.GetConsultationFees());

    [HttpPost("hoadon/bang-gia-kham")]
    [Authorize(Roles = "Admin")]
    public ActionResult CreateConsultationFee([FromBody] ClinicConsultationFeeModel request)
    {
        var doctor = string.IsNullOrWhiteSpace(request.Doctor) ? null : request.Doctor.Trim();
        var specialty = string.IsNullOrWhiteSpace(request.Specialty) ? null : request.Specialty.Trim();
        if (request.Price < 0 || (doctor is null && specialty is null))
            return BadRequest(new { message = "Chọn bác sĩ hoặc chuyên khoa và nhập đơn giá không âm." });
        Clinic.CreateConsultationFee(doctor, specialty, request.Price);
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Đã thêm bảng giá khám." });
    }

    // Trả chi tiết hóa đơn theo mã.
    [HttpGet("hoadon/{id}")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<ClinicInvoiceModel> GetInvoice(string id)
    {
        var invoice = Clinic.GetInvoice(id);
        return invoice is null ? NotFound() : Ok(invoice);
    }

    /// <summary>Lập hóa đơn cho bệnh nhân, tùy chọn gắn với lượt khám.</summary>
    [HttpPost("hoadon")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Create)]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult CreateInvoice([FromBody] CreateClinicInvoiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId) || request.ExaminationFee < 0)
            return BadRequest("Mã bệnh nhân và phí khám hợp lệ là bắt buộc để lập hóa đơn.");
        if (!string.IsNullOrWhiteSpace(request.EncounterId))
        {
            var encounter = Clinic.GetEncounter(request.EncounterId);
            if (encounter is null || !string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
                return BadRequest("Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn.");
            var prescriptions = Clinic.GetPrescriptions(request.PatientId)
                .Where(item => item.EncounterId == request.EncounterId)
                .ToList();
            if (prescriptions.Any(item => item.Status != "Đã cấp phát"))
                return Conflict(new { success = false, message = "Cần bác sĩ xác nhận và dược sĩ cấp phát đủ đơn trước khi lập hóa đơn." });
        }
        var id = Clinic.CreateInvoice(request);
        return CreatedAtAction(nameof(GetInvoice), new { id }, new
        {
            success = true,
            message = "Lập hóa đơn thành công.",
            id
        });
    }

    /// <summary>Xác nhận thu tiền; hóa đơn đã thanh toán không thể thanh toán lần nữa.</summary>
    [HttpPut("hoadon/{id}/thanhtoan")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult PayInvoice(string id, [FromBody] PayClinicInvoiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PaymentMethod)) return BadRequest("Phương thức thanh toán là bắt buộc.");
        var actor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Nhân viên thu phí";
        if (!Clinic.PayInvoice(id, request.PaymentMethod.Trim(), actor)) return NotFound();
        var invoice = Clinic.GetInvoice(id);
        return invoice is null
            ? NotFound()
            : Ok(new { success = true, message = "Thanh toán hóa đơn thành công.", invoice });
    }

    /// <summary>Duyệt số tiền giảm cho hóa đơn chưa thanh toán.</summary>
    [HttpPost("hoadon/{id}/giam-gia/duyet")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit)]
    public ActionResult ApproveDiscount(string id, [FromBody] ApproveClinicInvoiceDiscountRequest request)
    {
        var approver = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Admin";
        if (!Clinic.ApproveInvoiceDiscount(id, request, approver)) return NotFound();
        var invoice = Clinic.GetInvoice(id);
        return invoice is null
            ? NotFound()
            : Ok(new { success = true, message = "Đã duyệt giảm giá hóa đơn.", invoice });
    }

    /// <summary>Ghi nhận hoàn tiền có khóa hóa đơn để chống hoàn vượt số đã thu.</summary>
    [HttpPost("hoadon/{id}/hoan-tien")]
    [Authorize(Roles = "Admin,Lễ tân")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit)]
    public ActionResult RefundInvoice(string id, [FromBody] RefundClinicInvoiceRequest request)
    {
        var actor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Nhân viên thu phí";
        if (!Clinic.RefundInvoice(id, request, actor)) return NotFound();
        var invoice = Clinic.GetInvoice(id);
        return invoice is null
            ? NotFound()
            : Ok(new { success = true, message = "Hoàn tiền thành công.", invoice });
    }

    [HttpPost("hoadon/{id}/sandbox/checkout")]
    [Authorize(Roles = "Admin,Lễ tân")]
    public ActionResult CreateSandboxCheckout(string id)
    {
        if (!_configuration.GetValue<bool>("Payments:Sandbox:Enabled"))
            return NotFound(new { message = "Cổng thanh toán sandbox đã tắt." });
        var checkout = Clinic.CreateSandboxCheckout(id, $"sbx_{Guid.NewGuid():N}");
        if (checkout is null) return Conflict(new { message = "Hóa đơn không tồn tại hoặc không còn chờ thanh toán." });
        var secret = _configuration["Payments:Sandbox:WebhookSecret"];
        if (string.IsNullOrWhiteSpace(secret) || Encoding.UTF8.GetByteCount(secret) < 32)
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new { message = "Sandbox webhook signing is not configured." });

        var payload = new ClinicSandboxWebhookRequest
        {
            EventId = $"evt_{Guid.NewGuid():N}",
            PaymentId = checkout.PaymentId,
            InvoiceId = checkout.InvoiceId,
            Amount = checkout.Amount,
            Status = "SUCCEEDED"
        };
        return Ok(new { payload, signature = SignSandboxPayload(payload, secret) });
    }

    [HttpPost("hoadon/sandbox/webhook")]
    [AllowAnonymous]
    public ActionResult ReceiveSandboxWebhook([FromBody] ClinicSandboxWebhookRequest request)
    {
        if (!_configuration.GetValue<bool>("Payments:Sandbox:Enabled"))
            return NotFound(new { message = "Cổng thanh toán sandbox đã tắt." });
        var secret = _configuration["Payments:Sandbox:WebhookSecret"];
        if (string.IsNullOrWhiteSpace(secret) || Encoding.UTF8.GetByteCount(secret) < 32)
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new { message = "Sandbox webhook signing is not configured." });

        var provided = Request.Headers["X-Sandbox-Signature"].ToString();
        if (provided.StartsWith("sha256=", StringComparison.OrdinalIgnoreCase)) provided = provided[7..];
        byte[] providedBytes;
        try { providedBytes = Convert.FromHexString(provided); }
        catch (FormatException) { return Unauthorized(); }
        var expectedBytes = Convert.FromHexString(SignSandboxPayload(request, secret));
        if (providedBytes.Length != expectedBytes.Length
            || !CryptographicOperations.FixedTimeEquals(providedBytes, expectedBytes))
            return Unauthorized();

        Clinic.ProcessSandboxWebhook(request);
        return Ok(new { success = true, message = "Sandbox payment event processed." });
    }

    private static string SignSandboxPayload(ClinicSandboxWebhookRequest request, string secret)
    {
        var canonical = string.Join('\n', request.EventId, request.PaymentId, request.InvoiceId,
            request.Amount.ToString("G29", CultureInfo.InvariantCulture), request.Status);
        var hash = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(canonical));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }
}
