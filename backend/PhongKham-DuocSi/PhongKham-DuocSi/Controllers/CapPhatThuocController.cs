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
public sealed class CapPhatThuocController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    [HttpPost("donthuoc/{id}/capphat")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    // Cấp phát làm thay đổi tồn kho, nên dùng quyền chỉnh sửa Kho thuốc.
    // Dược sĩ chỉ được xem Đơn thuốc; không được sửa nội dung đơn.
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    public ActionResult DispensePrescription(string id)
    {
        try
        {
            var prescription = Clinic.GetPrescription(id);
            if (prescription is null)
                return NotFound(new { success = false, message = "Không tìm thấy đơn thuốc cần cấp phát." });
            if (prescription.Status is "Đã cấp phát")
                return Conflict(new { success = false, message = "Đơn thuốc này đã được cấp phát trước đó." });

            var pharmacist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
            if (!Clinic.DispensePrescription(id, pharmacist))
                return Conflict(new { success = false, message = "Không thể cấp phát: kiểm tra trạng thái đơn và số lượng tồn kho còn hạn." });

            return Ok(new
            {
                success = true,
                message = "Đã cấp phát thuốc thành công. Tồn kho đã được cập nhật."
            });
        }
        catch (ArgumentException)
        {
            return BadRequest(new { success = false, message = "Mã đơn thuốc không hợp lệ." });
        }
        catch (Exception)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                success = false,
                message = "Hệ thống chưa thể cấp phát thuốc. Vui lòng thử lại sau."
            });
        }
    }

    public sealed record ReturnPrescriptionRequest(string Reason);

    [HttpPost("donthuoc/{id}/tralai")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    public ActionResult ReturnPrescriptionToDoctor(string id, [FromBody] ReturnPrescriptionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Reason))
            return BadRequest(new { success = false, message = "Vui lòng nhập lý do trả lại bác sĩ." });
        try
        {
            var prescription = Clinic.GetPrescription(id);
            if (prescription is null)
                return NotFound(new { success = false, message = "Không tìm thấy đơn thuốc." });
            if (prescription.Status is not "Chờ cấp phát")
                return Conflict(new { success = false, message = "Chỉ được trả lại đơn thuốc đang ở trạng thái Chờ cấp phát." });

            var pharmacist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
            if (!Clinic.ReturnPrescriptionToDoctor(id, request.Reason.Trim(), pharmacist))
                return Conflict(new { success = false, message = "Không thể trả lại đơn thuốc." });

            return Ok(new
            {
                success = true,
                message = "Đã trả lại đơn thuốc cho bác sĩ."
            });
        }
        catch (Exception)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                success = false,
                message = "Hệ thống chưa thể trả lại đơn thuốc. Vui lòng thử lại sau."
            });
        }
    }
}
