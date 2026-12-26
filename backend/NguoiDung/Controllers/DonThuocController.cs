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
        var prescriptions = Clinic.GetPrescriptions();
        if (User.IsInRole("Bác sĩ"))
            prescriptions = prescriptions.Where(item => IsCurrentDoctor(item.Doctor)).ToList();
        return Ok(prescriptions);
    }

    [HttpGet("donthuoc/count")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<long> GetPrescriptionCount()
    {
        return Ok(Clinic.CountPrescriptions(CurrentDoctorFilter));
    }

    // Trả thông tin và dòng thuốc của một đơn.
    [HttpGet("donthuoc/{id}")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<ClinicPrescriptionModel> GetPrescription(string id)
    {
        var prescription = Clinic.GetPrescription(id);
        if (prescription is null) return NotFound();
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(prescription.Doctor)) return Forbid();
        return Ok(prescription);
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
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
        if (encounter.Status is "Hoàn thành" or "Đã hoàn thành")
            return Conflict("Lượt khám đã hoàn tất, không thể kê thêm đơn thuốc.");
        if (string.IsNullOrWhiteSpace(encounter.Symptoms) || string.IsNullOrWhiteSpace(encounter.Diagnosis))
            return Conflict("Bác sĩ cần lưu triệu chứng và kết luận khám trước khi kê đơn.");
        if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
            return Conflict("Lượt khám đã có đơn thuốc; chỉ được sửa đơn hiện có.");
        if (Clinic.GetInvoices(request.PatientId, null, null, null, null).Any(invoice => invoice.EncounterId == request.EncounterId))
            return Conflict("Lượt khám đã có hóa đơn và không thể nhận thêm đơn thuốc.");

        request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
        Clinic.CreatePrescription(request);
        return StatusCode(StatusCodes.Status201Created, new { success = true });
    }

    /// <summary>Bác sĩ cập nhật đơn thuốc trước khi chuyển dược sĩ cấp phát.</summary>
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
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(current.Doctor)) return Forbid();
        if (current.Status != "Chờ cấp phát")
            return Conflict("Chỉ được sửa đơn trước khi dược sĩ xác nhận cấp phát.");
        return UpdatedResponse(() => Clinic.UpdatePrescription(id, request));
    }

    /// <summary>Bác sĩ xóa mềm đơn thuốc chưa thanh toán.</summary>
    [HttpDelete("donthuoc/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Delete)]
    public ActionResult DeletePrescription(string id)
    {
        var current = Clinic.GetPrescription(id);
        if (current is null) return NotFound();
        return DeletedResponse(() => Clinic.DeletePrescription(id));
    }

    /// <summary>Dược sĩ xác nhận cấp phát; nếu thiếu tồn kho, hệ thống ghi nhận chưa cấp và chuyển lễ tân.</summary>
    [HttpPost("donthuoc/{id}/capphat")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Edit)]
    public ActionResult DispensePrescription(string id)
    {
        var prescription = Clinic.GetPrescription(id);
        if (prescription is null) return NotFound();
        if (prescription.Status != "Chờ cấp phát")
            return Conflict(new { message = "Đơn thuốc không còn ở trạng thái chờ cấp phát." });
        var pharmacist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
        try
        {
            Clinic.DispensePrescription(id, pharmacist);
            return Ok(new { status = "Đã cấp phát", message = "Đã kiểm tra tồn kho và cấp đủ thuốc." });
        }
        catch (InvalidOperationException error)
        {
            var stockUnavailable = error.Message.Contains("50105", StringComparison.OrdinalIgnoreCase)
                || error.Message.Contains("50104", StringComparison.OrdinalIgnoreCase)
                || error.Message.Contains("Tồn kho không đủ", StringComparison.OrdinalIgnoreCase)
                || error.Message.Contains("Thuốc không tồn tại", StringComparison.OrdinalIgnoreCase);
            if (!stockUnavailable) return Conflict(new { message = error.Message });
            // Chỉ lỗi tồn kho/thuốc ngừng hoạt động mới được chuyển sang trạng thái chưa cấp.
            // Transaction cấp phát đã rollback trước khi đánh dấu trạng thái này.
            Clinic.MarkPrescriptionNotDispensed(id, pharmacist);
            return Ok(new { status = "Chưa cấp", message = error.Message + " Đơn đã chuyển lễ tân để thanh toán phần dịch vụ." });
        }
    }

    /// <summary>Lễ tân thu phí sau khi dược sĩ đã xác nhận cấp phát hoặc ghi nhận chưa cấp.</summary>
    [HttpPost("donthuoc/{id}/thanhtoan")]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult SettlePrescription(string id, [FromBody] SettleClinicPrescriptionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PaymentMethod))
            return BadRequest("Phương thức thanh toán là bắt buộc.");
        var prescription = Clinic.GetPrescription(id);
        if (prescription is null) return NotFound();
        if (prescription.Status is "Đã thanh toán" or "Chưa cấp - Đã thanh toán")
            return Conflict("Đơn thuốc đã được thanh toán.");
        if (prescription.Status is not "Đã cấp phát" and not "Chưa cấp")
            return Conflict("Dược sĩ phải xác nhận đã cấp hoặc ghi nhận chưa cấp trước khi chuyển lễ tân thu phí.");
        var receptionist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Lễ tân";
        string invoiceId;
        try { invoiceId = Clinic.SettlePrescription(id, request.PaymentMethod.Trim(), receptionist); }
        catch (InvalidOperationException error) { return Conflict(new { message = error.Message }); }
        return Ok(new { invoiceId, invoice = Clinic.GetInvoice(invoiceId) });
    }

}
