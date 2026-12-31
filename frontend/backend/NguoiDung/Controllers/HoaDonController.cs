using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class HoaDonController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Nhân viên thu phí được xem danh sách hóa đơn.
    [HttpGet("hoadon/getall")]
    [ThongDiep("Tải danh sách hóa đơn thành công.")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<IReadOnlyList<ClinicInvoiceModel>> GetInvoices()
    {
        try
        {
            return Ok(Clinic.GetInvoices(patientId: null, keyword: null, status: null, from: null, to: null));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách hóa đơn.");
        }
    }

    [HttpGet("hoadon/choketien")]
    [ThongDiep("Tải danh sách chờ thu phí thành công.")]
    [PermissionAuthorize("Hóa đơn", Roles = "Lễ tân,Admin")]
    public ActionResult GetCompletedEncountersAwaitingInvoice()
    {
        try
        {
            // Gom mã lượt khám đã có hóa đơn/đơn thuốc một lần, rồi tra nhanh cho từng lượt khám.
            var daXuLy = Clinic.GetInvoices(null, null, null, null, null).Select(x => x.EncounterId)
                .Concat(Clinic.GetPrescriptions().Select(x => x.EncounterId))
                .ToHashSet();
            var ready = Clinic.GetEncounters()
                .Where(x => x.Status is "Hoàn thành" or "Đã hoàn thành" && !daXuLy.Contains(x.Id))
                .ToList();
            return Ok(ready);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách lượt khám chờ lập hóa đơn.");
        }
    }

    // Trả chi tiết hóa đơn theo mã.
    [HttpGet("hoadon/{MaHoaDon}")]
    [ThongDiep("Tải hóa đơn thành công.")]
    [PermissionAuthorize("Hóa đơn")]
    public ActionResult<ClinicInvoiceModel> GetInvoice([FromRoute(Name = "MaHoaDon")] string id)
    {
        try
        {
            var invoice = Clinic.GetInvoice(id);
            return invoice is null ? NotFound() : Ok(invoice);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin hóa đơn.");
        }
    }

    [HttpPost("hoadon")]
    [ThongDiep("Đã thêm hóa đơn.")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Create, Roles = "Lễ tân,Admin")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult CreateInvoice([FromBody] CreateClinicInvoiceRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PatientId) || request.ExaminationFee < 0)
                return BadRequest(new { message = "Mã bệnh nhân và phí khám hợp lệ là bắt buộc để lập hóa đơn." });
            if (User.IsInRole("Lễ tân") && string.IsNullOrWhiteSpace(request.EncounterId))
                return BadRequest(new { message = "Lễ tân chỉ lập hóa đơn cho lượt khám đã hoàn thành." });
            if (!string.IsNullOrWhiteSpace(request.EncounterId))
            {
                var encounter = Clinic.GetEncounter(request.EncounterId);
                if (encounter is null || !string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
                    return BadRequest(new { message = "Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn." });
                if (encounter.Status is not ("Hoàn thành" or "Đã hoàn thành"))
                    return Conflict(new { message = "Chỉ lập hóa đơn sau khi bác sĩ hoàn tất hồ sơ khám." });
                if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
                    return Conflict(new { message = "Lượt khám có đơn thuốc; chờ dược sĩ xác nhận cấp phát hoặc ghi nhận chưa cấp, sau đó thu phí đơn thuốc." });
            }
            var id = Clinic.CreateInvoice(request);
            return CreatedAtAction(nameof(GetInvoice), new { MaHoaDon = id }, new { id });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lập hóa đơn.");
        }
    }

    [HttpPut("hoadon/{MaHoaDon}/thanhtoan")]
    [ThongDiep("Thanh toán thành công.")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit, Roles = "Lễ tân,Admin")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult PayInvoice([FromRoute(Name = "MaHoaDon")] string id, [FromBody] PayClinicInvoiceRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PaymentMethod)) return BadRequest(new { message = "Phương thức thanh toán là bắt buộc." });
            if (!Clinic.PayInvoice(id, request.PaymentMethod.Trim())) return NotFound();
            var invoice = Clinic.GetInvoice(id);
            return invoice is null ? NotFound() : Ok(invoice);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thanh toán hóa đơn.");
        }
    }
}
