using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu và quản lý danh mục thuốc.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class ThuocController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Nhân viên y tế được xem danh mục thuốc.
    [HttpGet("thuoc/getall")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicDrugModel>> GetDrugs() => Ok(Clinic.GetDrugs());

    [HttpGet("duocsi/kho/lo")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicStockBatchModel>> GetStockBatches() => Ok(Clinic.GetStockBatches());

    [HttpGet("duocsi/kho/canh-bao")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicStockAlertModel>> GetStockAlerts() => Ok(Clinic.GetStockAlerts());

    [HttpGet("thuoc/count")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<long> GetDrugCount() => Ok(Clinic.CountDrugs());

    // Trả chi tiết thuốc theo mã.
    [HttpGet("thuoc/{id}")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<ClinicDrugModel> GetDrug(string id)
    {
        var drug = Clinic.GetDrug(id);
        return drug is null ? NotFound() : Ok(drug);
    }

    // Dược sĩ thêm thuốc vào danh mục.
    [HttpPost("duocsi/thuoc")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Create)]
    public ActionResult CreateDrug([FromBody] SaveClinicDrugRequest request)
    {
        request.Stock = 0;
        request.ExpiryDate = null;
        return CreatedResponse(() => Clinic.CreateDrug(request));
    }

    // Chỉ cập nhật danh mục; mọi điều chỉnh tồn được ghi qua giao dịch kho.
    [HttpPut("duocsi/thuoc/{id}")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    public ActionResult UpdateDrug(string id, [FromBody] SaveClinicDrugRequest request)
    {
        request.Stock = Clinic.GetDrug(id)?.Stock ?? 0;
        request.ExpiryDate = null;
        return UpdatedResponse(() => Clinic.UpdateDrug(id, request));
    }

    /// <summary>Ghi nhận nhập hoặc xuất kho và cập nhật tồn kho nguyên tử.</summary>
    [HttpPost("duocsi/kho/giaodich")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult MoveStock([FromBody] CreateClinicStockMovementRequest request)
    {
        var changedBy = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
        Clinic.MoveDrugStock(request, changedBy);
        return NoContent();
    }

}
