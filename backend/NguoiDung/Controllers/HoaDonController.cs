using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using Microsoft.AspNetCore.WebUtilities;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu hóa đơn phục vụ thu phí và quản trị.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class HoaDonController(
    IClinicBusiness clinic,
    VnPayPaymentService vnPay,
    ILogger<HoaDonController> logger) : ControllerNenPhongKham(clinic)
{
    // Nhân viên thu phí được xem danh sách hóa đơn.
    [HttpGet("hoadon/getall")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<IReadOnlyList<ClinicInvoiceModel>> GetInvoices()
    {
        return Ok(Clinic.GetInvoices(patientId: null, keyword: null, status: null, from: null, to: null));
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
    [Authorize(Roles = "Admin")]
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
            if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
                return Conflict("Lượt khám có đơn thuốc; dược sĩ sẽ thu và lập hóa đơn tại nhà thuốc.");
        }
        var id = Clinic.CreateInvoice(request);
        return CreatedAtAction(nameof(GetInvoice), new { id }, new { success = true, id, message = "Đã lập hóa đơn thành công." });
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
        if (request.PaymentMethod.Trim().Equals("Sandbox online", StringComparison.OrdinalIgnoreCase)
            || request.PaymentMethod.Trim().Equals("VNPAY", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { success = false, message = "Thanh toán online phải được thực hiện qua cổng VNPay để xác minh kết quả." });
        if (!Clinic.PayInvoice(id, request.PaymentMethod.Trim()))
            return NotFound(new { success = false, message = "Không tìm thấy hóa đơn cần thanh toán." });
        var invoice = Clinic.GetInvoice(id);
        if (invoice is null)
            return NotFound(new { success = false, message = "Không tìm thấy hóa đơn sau khi thanh toán." });
        var message = "Thanh toán thành công. Hóa đơn đã được cập nhật.";
        return Ok(new { success = true, message, invoice });
    }

    /// <summary>Creates a signed VNPay payment URL after reserving the invoice against duplicate checkout.</summary>
    [HttpPost("hoadon/{id}/vnpay/checkout")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public ActionResult CreateVnPayCheckout(string id)
    {
        if (!vnPay.IsConfigured)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new
            {
                success = false,
                message = "Cổng VNPay chưa được cấu hình. Hãy kiểm tra VNPAY_ENABLED, VNPAY_TMN_CODE, VNPAY_HASH_SECRET, VNPAY_RETURN_URL và VNPAY_IPN_URL trong backend/.env."
            });

        try
        {
            var invoice = Clinic.GetInvoice(id);
            if (invoice is null)
                return NotFound(new { success = false, message = "Không tìm thấy hóa đơn cần thanh toán." });
            if (!string.Equals(invoice.Status, "Chưa thanh toán", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = "Hóa đơn không còn ở trạng thái chờ thanh toán." });
            if (invoice.Total < 5_000m)
                return BadRequest(new { success = false, message = "VNPay yêu cầu số tiền thanh toán tối thiểu 5.000 VNĐ." });

            var remoteAddress = HttpContext.Connection.RemoteIpAddress?.MapToIPv4().ToString() ?? "127.0.0.1";
            var checkout = vnPay.CreateCheckout(invoice.Id, invoice.Total, remoteAddress);
            var startResult = Clinic.StartVnPayPaymentAttempt(
                invoice.Id, checkout.TransactionReference, invoice.Total, checkout.ExpiresAtUtc);
            if (startResult != "STARTED")
            {
                var message = startResult switch
                {
                    "NOT_FOUND" => "Không tìm thấy hóa đơn cần thanh toán.",
                    "ALREADY_PAID" => "Hóa đơn đã được thanh toán hoặc không còn công nợ.",
                    "AMOUNT_CHANGED" => "Số tiền hóa đơn đã thay đổi. Vui lòng tải lại hóa đơn rồi thử lại.",
                    "PAYMENT_IN_PROGRESS" => "Hóa đơn đang có một giao dịch VNPay chờ xử lý. Hoàn tất giao dịch đó hoặc chờ tối đa 15 phút để thử lại.",
                    _ => "Không thể khởi tạo giao dịch VNPay. Vui lòng thử lại."
                };
                var status = startResult == "PAYMENT_IN_PROGRESS" || startResult == "ALREADY_PAID"
                    ? StatusCodes.Status409Conflict
                    : StatusCodes.Status400BadRequest;
                return StatusCode(status, new { success = false, message });
            }

            return Ok(new
            {
                success = true,
                paymentUrl = checkout.PaymentUrl,
                transactionReference = checkout.TransactionReference,
                expiresAt = checkout.ExpiresAtUtc,
                message = "Đã tạo giao dịch VNPay. Đang chuyển bạn đến cổng thanh toán an toàn."
            });
        }
        catch (ArgumentOutOfRangeException exception)
        {
            return BadRequest(new { success = false, message = exception.Message });
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Unable to create VNPay checkout for invoice {InvoiceId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                success = false,
                message = "Không thể khởi tạo thanh toán VNPay lúc này. Hóa đơn chưa bị ghi nhận đã thanh toán; vui lòng thử lại."
            });
        }
    }

    /// <summary>Receives VNPay's server-to-server payment notification (IPN).</summary>
    [AllowAnonymous]
    [HttpGet("hoadon/vnpay/ipn")]
    public IActionResult VnPayIpn()
    {
        try
        {
            if (!TryReadVnPayCallback(out var callback))
                return VnPayIpnResponse("97", "Invalid Checksum");

            var result = SettleVnPayCallback(callback!);
            return result switch
            {
                "PAID" or "FAILED" => VnPayIpnResponse("00", "Confirm Success"),
                "ALREADY_CONFIRMED" or "INVOICE_ALREADY_PAID" => VnPayIpnResponse("02", "Order already confirmed"),
                "NOT_FOUND" => VnPayIpnResponse("01", "Order not found"),
                "AMOUNT_MISMATCH" => VnPayIpnResponse("04", "Invalid Amount"),
                "EXPIRED" => VnPayIpnResponse("04", "Payment expired"),
                _ => VnPayIpnResponse("99", "Unknown error")
            };
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "VNPay IPN processing failed");
            return VnPayIpnResponse("99", "Unknown error");
        }
    }

    /// <summary>Verifies the customer return, settles the signed result and redirects to the configured UI page.</summary>
    [AllowAnonymous]
    [HttpGet("hoadon/vnpay/return")]
    public IActionResult VnPayReturn()
    {
        var invoiceId = string.Empty;
        var success = false;
        try
        {
            if (TryReadVnPayCallback(out var callback))
            {
                invoiceId = callback!.InvoiceId;
                var result = SettleVnPayCallback(callback);
                success = result is "PAID" or "ALREADY_CONFIRMED";
            }
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "VNPay return processing failed for invoice {InvoiceId}", invoiceId);
        }

        var destination = QueryHelpers.AddQueryString(vnPay.FrontendReturnUrl, new Dictionary<string, string?>
        {
            ["payment"] = success ? "success" : "failed",
            ["invoiceId"] = invoiceId
        });
        return Redirect(destination);
    }

    private bool TryReadVnPayCallback(out VnPayCallback? callback)
    {
        callback = null;
        var parameters = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var item in Request.Query)
        {
            if (item.Value.Count != 1)
                return false;
            parameters[item.Key] = item.Value.ToString();
        }
        return vnPay.TryVerifyCallback(parameters, out callback);
    }

    private string SettleVnPayCallback(VnPayCallback callback)
        => Clinic.ConfirmVnPayPayment(
            callback.InvoiceId,
            callback.TransactionReference,
            callback.AmountMinorUnits,
            callback.ResponseCode,
            callback.TransactionStatus,
            callback.ExternalTransactionId);

    private static JsonResult VnPayIpnResponse(string responseCode, string message)
        => new(new { RspCode = responseCode, Message = message });
}
