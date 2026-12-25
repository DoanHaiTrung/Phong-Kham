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

    [HttpGet("duocsi/kho/lo")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicDrugLotModel>> GetDrugLots()
        => Ok(Clinic.GetDrugLots());

    [HttpGet("duocsi/kho/canh-bao")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicInventoryAlertModel>> GetDrugStockAlerts()
        => Ok(Clinic.GetDrugStockAlerts());

    // Dược sĩ thêm thuốc vào danh mục.
    [HttpPost("duocsi/thuoc")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Create)]
    public ActionResult CreateDrug([FromBody] SaveClinicDrugRequest request)
        => CreatedResponse(() => Clinic.CreateDrug(request), "Thêm thuốc thành công.");

    // Cập nhật thông tin và tồn kho thuốc.
    [HttpPut("duocsi/thuoc/{id}")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    public ActionResult UpdateDrug(string id, [FromBody] SaveClinicDrugRequest request)
        => UpdatedResponse(() => Clinic.UpdateDrug(id, request), "Cập nhật thuốc thành công.");

    /// <summary>Ghi nhận nhập hoặc xuất kho và cập nhật tồn kho nguyên tử.</summary>
    [HttpPost("duocsi/kho/giaodich")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult MoveStock([FromBody] CreateClinicStockMovementRequest request)
    {
        if (request.Quantity == 0
            || request.Type is not ("NHAP" or "XUAT" or "DIEU_CHINH")
            || (request.Type != "DIEU_CHINH" && request.Quantity < 0))
            return BadRequest(new { success = false, message = "Loại giao dịch hoặc số lượng không hợp lệ." });
        if (request.Type is "NHAP" or "DIEU_CHINH")
        {
            if (string.IsNullOrWhiteSpace(request.BatchNumber) || !request.ExpiryDate.HasValue)
                return BadRequest(new { success = false, message = "Nhập kho và điều chỉnh tồn cần số lô cùng hạn sử dụng." });
            if (request.Quantity > 0 && request.ExpiryDate.Value.Date < DateTime.UtcNow.Date)
                return BadRequest(new { success = false, message = "Không thể nhập lô thuốc đã hết hạn." });
        }

        var changedBy = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
        Clinic.MoveDrugStock(request, changedBy);
        return Ok(new { success = true, message = "Cập nhật tồn kho thành công." });
    }

    // Ngừng hoạt động thuốc khỏi danh mục.
    [HttpDelete("duocsi/thuoc/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Delete)]
    public ActionResult DeleteDrug(string id)
        => DeletedResponse(() => Clinic.DeleteDrug(id), "Đã xóa thuốc khỏi danh mục.");
}
