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

    /// <summary>Danh sách hồ sơ đã khám xong, không có đơn thuốc và chưa lập hóa đơn để lễ tân lập phí.</summary>
    [HttpGet("hoadon/choketien")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult GetCompletedEncountersAwaitingInvoice()
    {
        var encounters = Clinic.GetEncounters()
            .Where(x => x.Status is "Hoàn thành" or "Đã hoàn thành")
            .ToList();
        var invoices = Clinic.GetInvoices(null, null, null, null, null);
        var prescriptions = Clinic.GetPrescriptions();
        var ready = encounters.Where(encounter =>
            !invoices.Any(invoice => invoice.EncounterId == encounter.Id)
            && !prescriptions.Any(prescription => prescription.EncounterId == encounter.Id));
        return Ok(ready);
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
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Create)]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult CreateInvoice([FromBody] CreateClinicInvoiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId) || request.ExaminationFee < 0)
            return BadRequest("Mã bệnh nhân và phí khám hợp lệ là bắt buộc để lập hóa đơn.");
        if (User.IsInRole("Lễ tân") && string.IsNullOrWhiteSpace(request.EncounterId))
            return BadRequest("Lễ tân chỉ lập hóa đơn cho lượt khám đã hoàn thành.");
        if (!string.IsNullOrWhiteSpace(request.EncounterId))
        {
            var encounter = Clinic.GetEncounter(request.EncounterId);
            if (encounter is null || !string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
                return BadRequest("Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn.");
            if (encounter.Status is not ("Hoàn thành" or "Đã hoàn thành"))
                return Conflict("Chỉ lập hóa đơn sau khi bác sĩ hoàn tất hồ sơ khám.");
            if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
                return Conflict("Lượt khám có đơn thuốc; chờ dược sĩ xác nhận cấp phát hoặc ghi nhận chưa cấp, sau đó thu phí đơn thuốc.");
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
        if (string.IsNullOrWhiteSpace(request.PaymentMethod)) return BadRequest("Phương thức thanh toán là bắt buộc.");
        if (!Clinic.PayInvoice(id, request.PaymentMethod.Trim())) return NotFound();
        var invoice = Clinic.GetInvoice(id);
        return invoice is null ? NotFound() : Ok(invoice);
    }
}
