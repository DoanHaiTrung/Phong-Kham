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
    [HttpPut("hoadon/{id}/giamgia")]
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
    [HttpPost("hoadon/{id}/hoantien")]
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
}
