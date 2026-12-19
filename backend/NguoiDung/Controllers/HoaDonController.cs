using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu hóa đơn phục vụ thu phí và quản trị.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class HoaDonController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Nhân viên thu phí được xem danh sách hóa đơn.
    [HttpGet("invoices")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<IReadOnlyList<ClinicInvoiceModel>> GetInvoices(
        [FromQuery] string? keyword = null, [FromQuery] string? status = null,
        [FromQuery] DateTime? from = null, [FromQuery] DateTime? to = null)
    {
        if (from.HasValue && to.HasValue && from.Value >= to.Value)
            return BadRequest("Ngày bắt đầu không thể sau ngày kết thúc.");
        return Ok(Clinic.GetInvoices(patientId: null, keyword: keyword, status: status, from: from, to: to));
    }

    /// <summary>Gets a filtered page of invoices for the cashier list.</summary>
    [HttpGet("invoices/page")]
    [PermissionAuthorize("Hóa đơn")]
    [ProducesResponseType(typeof(ClinicPagedResponse<ClinicInvoiceModel>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public ActionResult<ClinicPagedResponse<ClinicInvoiceModel>> GetInvoicesPage(
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25,
        [FromQuery] string? keyword = null, [FromQuery] string? status = null,
        [FromQuery] DateTime? from = null, [FromQuery] DateTime? to = null)
    {
        if (page < 1 || pageSize is < 1 or > 100)
            return BadRequest("page phải từ 1 trở lên và pageSize phải từ 1 đến 100.");
        if (from.HasValue && to.HasValue && from.Value >= to.Value)
            return BadRequest("Ngày bắt đầu không thể sau ngày kết thúc.");
        return Ok(Clinic.GetInvoicesPage(page, pageSize, keyword, status, from, to));
    }

    // Trả chi tiết hóa đơn theo mã.
    [HttpGet("invoices/{id}")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<ClinicInvoiceModel> GetInvoice(string id)
    {
        var invoice = Clinic.GetInvoice(id);
        return invoice is null ? NotFound() : Ok(invoice);
    }

    /// <summary>Lập hóa đơn cho bệnh nhân, tùy chọn gắn với lượt khám.</summary>
    [HttpPost("invoices")]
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
        return CreatedAtAction(nameof(GetInvoice), new { id }, new { id });
    }

    /// <summary>Xác nhận thu tiền; hóa đơn đã thanh toán không thể thanh toán lần nữa.</summary>
    [HttpPut("invoices/{id}/payment")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult PayInvoice(string id, [FromBody] PayClinicInvoiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PaymentMethod)) return BadRequest("Phương thức thanh toán là bắt buộc.");
        if (!Clinic.PayInvoice(id, request.PaymentMethod.Trim())) return NotFound();
        var invoice = Clinic.GetInvoice(id);
        return invoice is null ? NotFound() : Ok(invoice);
    }
}
