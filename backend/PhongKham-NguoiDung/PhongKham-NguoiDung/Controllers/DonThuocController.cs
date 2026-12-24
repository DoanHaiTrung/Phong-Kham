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
        return Ok(Clinic.CountPrescriptions(User.IsInRole("Bác sĩ") ? CurrentDoctorFilter : null));
    }

    // Trả thông tin và dòng thuốc của một đơn.
    [HttpGet("donthuoc/{id}")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<ClinicPrescriptionModel> GetPrescription(string id)
    {
        var prescription = Clinic.GetPrescription(id);
        if (prescription is not null && User.IsInRole("Bác sĩ") && !IsCurrentDoctor(prescription.Doctor))
            return Forbid();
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
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor))
            return Forbid();
        if (string.IsNullOrWhiteSpace(encounter.Symptoms) || string.IsNullOrWhiteSpace(encounter.Diagnosis))
            return Conflict("Bác sĩ cần lưu triệu chứng và kết luận khám trước khi kê đơn.");
        if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
            return Conflict("Lượt khám đã có đơn thuốc; chỉ được sửa đơn hiện có.");
        if (Clinic.GetInvoices(request.PatientId, null, null, null, null).Any(invoice => invoice.EncounterId == request.EncounterId))
            return Conflict("Lượt khám đã có hóa đơn và không thể nhận thêm đơn thuốc.");

        request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
        Clinic.CreatePrescription(request);
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Kê đơn thuốc thành công." });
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
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(current.Doctor))
            return Forbid();
        if (current.Status is "Đã cấp phát" or "Đã thanh toán")
            return Conflict("Đơn thuốc đã được xử lý, không thể sửa.");
        return UpdatedResponse(() => Clinic.UpdatePrescription(id, request), "Cập nhật đơn thuốc thành công.");
    }

    /// <summary>Bác sĩ xóa mềm đơn thuốc chưa thanh toán.</summary>
    [HttpDelete("donthuoc/{id}")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Delete)]
    public ActionResult DeletePrescription(string id)
    {
        var current = Clinic.GetPrescription(id);
        if (current is null) return NotFound();
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(current.Doctor))
            return Forbid();
        if (current.Status is "Đã cấp phát" or "Đã thanh toán")
            return Conflict("Đơn thuốc đã được xử lý, không thể xóa.");
        return DeletedResponse(() => Clinic.DeletePrescription(id), "Đã xóa đơn thuốc.");
    }

    [HttpPost("donthuoc/{id}/xacnhan")]
    [Authorize(Roles = "Bác sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Edit)]
    public ActionResult ConfirmPrescription(string id)
    {
        var current = Clinic.GetPrescription(id);
        if (current is null) return NotFound();
        var doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
        if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(current.Doctor))
            return Forbid();
        if (!Clinic.ConfirmPrescription(id, doctor))
            return Conflict("Đơn thuốc không thể xác nhận.");
        return Ok(new { success = true, message = "Bác sĩ đã xác nhận đơn thuốc." });
    }

    [HttpPost("donthuoc/{id}/capphat")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Edit)]
    public ActionResult DispensePrescription(string id)
    {
        var prescription = Clinic.GetPrescription(id);
        if (prescription is null) return NotFound();
        if (prescription.Status is "Đã cấp phát")
            return Conflict("Đơn thuốc đã được cấp phát.");
        var pharmacist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
        try
        {
            if (!Clinic.DispensePrescription(id, pharmacist))
                return Conflict("Đơn thuốc không thể cấp phát.");
        }
        catch (InvalidOperationException error)
        {
            return Conflict(new { message = error.Message });
        }
        return Ok(new { success = true, message = "Đã cấp phát thuốc theo tồn kho còn hạn." });
    }

}
