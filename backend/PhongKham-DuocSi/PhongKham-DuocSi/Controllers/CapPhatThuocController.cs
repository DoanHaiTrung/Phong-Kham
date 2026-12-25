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
