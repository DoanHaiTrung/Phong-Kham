using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu và tạo đơn thuốc theo lượt khám.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class DonThuocController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Nhân viên chuyên môn xem danh sách đơn thuốc.
    [HttpGet("donthuoc/getall")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<IReadOnlyList<ClinicPrescriptionModel>> GetPrescriptions()
    {
        return Ok(Clinic.GetPrescriptions());
    }

    [HttpGet("donthuoc/count")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<long> GetPrescriptionCount()
    {
        return Ok(Clinic.CountPrescriptions(User.IsInRole("Bác sĩ") ? null : CurrentDoctorFilter));
    }

    // Trả thông tin và dòng thuốc của một đơn.
    [HttpGet("donthuoc/{id}")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<ClinicPrescriptionModel> GetPrescription(string id)
    {
        var prescription = Clinic.GetPrescription(id);
        return prescription is null ? NotFound() : Ok(prescription);
    }

    // Bác sĩ tạo đơn thuốc có ít nhất một dòng thuốc.
    [HttpPost("donthuoc")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Create)]
    public ActionResult CreatePrescription([FromBody] CreateClinicPrescriptionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.EncounterId)
            || request.Items is null || request.Items.Count == 0
            || request.Items.Any(item => string.IsNullOrWhiteSpace(item.DrugId)
                || item.Quantity <= 0 || item.Days <= 0
                || string.IsNullOrWhiteSpace(item.Dosage) || string.IsNullOrWhiteSpace(item.Route)))
            return BadRequest("Bệnh nhân, lượt khám và ít nhất một dòng thuốc hợp lệ là bắt buộc.");

        var encounter = Clinic.GetEncounter(request.EncounterId);
        if (encounter is null || !string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
            return BadRequest("Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn.");
        if (encounter.Status is "Hoàn thành" or "Đã hoàn thành")
            return Conflict("Lượt khám đã hoàn tất, không thể kê thêm đơn thuốc.");
        if (string.IsNullOrWhiteSpace(encounter.Symptoms) || string.IsNullOrWhiteSpace(encounter.Diagnosis))
            return Conflict("Bác sĩ cần lưu triệu chứng và kết luận khám trước khi kê đơn.");
        if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
            return Conflict("Lượt khám đã có đơn thuốc; chỉ được sửa đơn hiện có.");
        if (Clinic.GetInvoices(request.PatientId, null, null, null, null).Any(invoice => invoice.EncounterId == request.EncounterId))
            return Conflict("Lượt khám đã có hóa đơn và không thể nhận thêm đơn thuốc.");

        request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
        if (!Clinic.CreatePrescription(request))
            return Conflict(new { success = false, message = "Không thể lưu đơn thuốc ở trạng thái hiện tại." });
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Đã tạo đơn thuốc thành công." });
    }

    /// <summary>Bác sĩ cập nhật đơn thuốc trước khi dược sĩ thu tiền.</summary>
    [HttpPut("donthuoc/{id}")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Edit)]
    public ActionResult UpdatePrescription(string id, [FromBody] CreateClinicPrescriptionRequest request)
    {
        if (request.Items is null || request.Items.Count == 0
            || request.Items.Any(item => string.IsNullOrWhiteSpace(item.DrugId)
                || item.Quantity <= 0 || item.Days <= 0
                || string.IsNullOrWhiteSpace(item.Dosage) || string.IsNullOrWhiteSpace(item.Route)))
            return BadRequest("Đơn thuốc phải có ít nhất một dòng thuốc hợp lệ.");

        var current = Clinic.GetPrescription(id);
        if (current is null) return NotFound();
        return UpdatedResponse(() => Clinic.UpdatePrescription(id, request), "Đã cập nhật đơn thuốc.");
    }

    /// <summary>Bác sĩ xóa mềm đơn thuốc chưa thanh toán.</summary>
    [HttpDelete("donthuoc/{id}")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Delete)]
    public ActionResult DeletePrescription(string id)
    {
        var current = Clinic.GetPrescription(id);
        if (current is null) return NotFound();
        return DeletedResponse(() => Clinic.DeletePrescription(id), "Đã xóa đơn thuốc.");
    }

    /// <summary>Dược sĩ thu tiền và cấp phát đơn trong cùng một giao dịch.</summary>
    [HttpPost("donthuoc/{id}/thanhtoan")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult SettlePrescription(string id, [FromBody] SettleClinicPrescriptionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PaymentMethod))
            return BadRequest("Phương thức thanh toán là bắt buộc.");
        var prescription = Clinic.GetPrescription(id);
        if (prescription is null) return NotFound();
        if (prescription.Status is "Đã thanh toán" or "Đã cấp phát")
            return Conflict("Đơn thuốc đã được thanh toán.");
        if (prescription.Status is not "Chờ thanh toán" and not "Chờ cấp phát" and not "Đã lập hóa đơn")
            return Conflict("Đơn thuốc không ở trạng thái chờ thanh toán.");
        var pharmacist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
        var invoiceId = Clinic.SettlePrescription(id, request.PaymentMethod.Trim(), pharmacist);
        return Ok(new
        {
            success = true,
            message = "Thanh toán đơn thuốc thành công. Đơn đã được cấp phát.",
            invoiceId,
            invoice = Clinic.GetInvoice(invoiceId)
        });
    }

    // Giữ action cũ để các caller nội bộ chuyển tiếp; không ánh xạ thành HTTP endpoint.
    [NonAction]
    public ActionResult DispensePrescription(string id)
    {
        var pharmacist = User.Identity?.Name ?? User.FindFirst("display_name")?.Value ?? "Không xác định";
        return UpdatedResponse(() => Clinic.DispensePrescription(id, pharmacist), "Đã cấp phát thuốc thành công.");
    }
}
