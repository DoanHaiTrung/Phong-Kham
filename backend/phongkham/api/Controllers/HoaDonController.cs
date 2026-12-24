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

    /// <summary>Trả một trang hóa đơn để tránh tải toàn bộ bảng về trình duyệt.</summary>
    [HttpGet("hoadon/paged")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn")]
    [ProducesResponseType(typeof(ClinicPagedResponse<ClinicInvoiceModel>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public ActionResult<ClinicPagedResponse<ClinicInvoiceModel>> GetInvoicesPage(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        [FromQuery] string? keyword = null,
        [FromQuery] string? status = null,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null)
    {
        if (page < 1) return BadRequest(new { message = "Số trang phải lớn hơn 0." });
        if (pageSize is < 1 or > 100) return BadRequest(new { message = "Kích thước trang phải từ 1 đến 100." });
        if (from is not null && to is not null && from >= to)
            return BadRequest(new { message = "Khoảng ngày lọc hóa đơn không hợp lệ." });

        return Ok(Clinic.GetInvoicesPage(page, pageSize, keyword, status, from, to));
    }

    // Trả chi tiết hóa đơn theo mã.
    [HttpGet("hoadon/{id}")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<ClinicInvoiceModel> GetInvoice(string id)
    {
        var invoice = Clinic.GetInvoice(id);
        return invoice is null ? NotFound() : Ok(invoice);
    }

    [HttpGet("hoadon/luot-kham-chua-thu")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult GetBillableEncounters()
    {
        var billedEncounterIds = Clinic.GetInvoices(patientId: null, keyword: null, status: null, from: null, to: null)
            .Where(item => item.EncounterId is not null)
            .Select(item => item.EncounterId!).ToHashSet(StringComparer.Ordinal);
        var encounters = Clinic.GetEncounters()
            .Where(item => !billedEncounterIds.Contains(item.Id))
            .OrderByDescending(item => item.ExaminedAt);
        return Ok(encounters);
    }

    [HttpGet("hoadon/bang-gia-kham")]
    [Authorize(Roles = "Admin")]
    public ActionResult<IReadOnlyList<ClinicExaminationFeeModel>> GetExaminationFees()
        => Ok(Clinic.GetExaminationFees());

    [HttpPost("hoadon/bang-gia-kham")]
    [Authorize(Roles = "Admin")]
    public ActionResult CreateExaminationFee([FromBody] SaveClinicExaminationFeeRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Doctor) && string.IsNullOrWhiteSpace(request.Specialty))
            return BadRequest("Cần cấu hình phí theo bác sĩ hoặc chuyên khoa.");
        return CreatedResponse(() => Clinic.CreateExaminationFee(request));
    }

    /// <summary>Lập hóa đơn cho bệnh nhân, tùy chọn gắn với lượt khám.</summary>
    [HttpPost("hoadon")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Create)]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult CreateInvoice([FromBody] CreateClinicInvoiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId))
            return BadRequest("Mã bệnh nhân là bắt buộc để lập hóa đơn.");
        if (request.RequestedDiscount > 0 && string.IsNullOrWhiteSpace(request.DiscountReason))
            return BadRequest("Giảm giá cần có lý do và chờ người có quyền duyệt.");
        if (!string.IsNullOrWhiteSpace(request.EncounterId))
        {
            var encounter = Clinic.GetEncounter(request.EncounterId);
            if (encounter is null || !string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
                return BadRequest("Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn.");
        }
        var id = Clinic.CreateInvoice(request);
        return CreatedAtAction(nameof(GetInvoice), new { id }, new { id });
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
        if (string.IsNullOrWhiteSpace(request.PaymentMethod) || request.Amount <= 0) return BadRequest("Phương thức và số tiền thanh toán là bắt buộc.");
        var cashier = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Lễ tân";
        if (!Clinic.PayInvoice(id, request.Amount, request.PaymentMethod.Trim(), cashier)) return NotFound();
        var invoice = Clinic.GetInvoice(id);
        return invoice is null ? NotFound() : Ok(invoice);
    }

    [HttpPost("hoadon/{id}/giam-gia/duyet")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit)]
    public ActionResult ApproveDiscount(string id, [FromBody] ApproveClinicInvoiceDiscountRequest request)
    {
        var approver = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Admin";
        Clinic.ApproveInvoiceDiscount(id, approver, request.Reason.Trim());
        return Ok(Clinic.GetInvoice(id));
    }

    [HttpPost("hoadon/{id}/hoan-tien")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit)]
    public ActionResult Refund(string id, [FromBody] RefundClinicInvoiceRequest request)
    {
        var cashier = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Lễ tân";
        Clinic.RefundInvoice(id, request.Amount, request.Reason.Trim(), cashier);
        return Ok(Clinic.GetInvoice(id));
    }

    [HttpPost("hoadon/{id}/sandbox/checkout")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit)]
    public ActionResult CreateSandboxCheckout(string id)
    {
        var secret = _configuration["Payments:SandboxWebhookSecret"];
        if (string.IsNullOrWhiteSpace(secret)) return Problem("Sandbox webhook secret is not configured.", statusCode: 503);
        var invoice = Clinic.GetInvoice(id);
        if (invoice is null) return NotFound();
        if (invoice.BalanceDue <= 0) return Conflict("Hóa đơn không còn công nợ.");
        var payload = new ClinicSandboxPaymentWebhookRequest
        {
            EventId = $"evt_{Guid.NewGuid():N}", InvoiceId = id, PaymentId = $"pay_{Guid.NewGuid():N}",
            Amount = invoice.BalanceDue, Status = "SUCCEEDED"
        };
        var signature = SignSandboxPayload(payload, secret);
        return Ok(new { payload, signature, webhook = Url.Action(nameof(SandboxWebhook), "HoaDon") });
    }

    [AllowAnonymous]
    [HttpPost("hoadon/sandbox/webhook")]
    public ActionResult SandboxWebhook([FromBody] ClinicSandboxPaymentWebhookRequest request, [FromHeader(Name = "X-Sandbox-Signature")] string? signature)
    {
        var secret = _configuration["Payments:SandboxWebhookSecret"];
        if (string.IsNullOrWhiteSpace(secret)) return Problem("Sandbox webhook secret is not configured.", statusCode: 503);
        if (string.IsNullOrWhiteSpace(signature)) return Unauthorized();
        byte[] supplied;
        try { supplied = Convert.FromHexString(signature); }
        catch (FormatException) { return Unauthorized(); }
        var expected = Convert.FromHexString(SignSandboxPayload(request, secret));
        if (supplied.Length != expected.Length || !CryptographicOperations.FixedTimeEquals(supplied, expected)) return Unauthorized();
        Clinic.ProcessSandboxPayment(request);
        return Ok(new { accepted = true, duplicateSafe = true });
    }

    private static string SignSandboxPayload(ClinicSandboxPaymentWebhookRequest request, string secret)
    {
        var value = string.Join("|", request.EventId, request.InvoiceId, request.PaymentId,
            request.Amount.ToString("0.00", CultureInfo.InvariantCulture), request.Status);
        return Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(value)));
    }
}
