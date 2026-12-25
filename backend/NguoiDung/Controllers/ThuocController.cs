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

    // Dược sĩ thêm thuốc vào danh mục.
    [HttpPost("duocsi/thuoc")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Create)]
    public ActionResult CreateDrug([FromBody] SaveClinicDrugRequest request) => CreatedResponse(() => Clinic.CreateDrug(request), "Đã thêm thuốc vào danh mục.");

    // Cập nhật thông tin và tồn kho thuốc.
    [HttpPut("duocsi/thuoc/{id}")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    public ActionResult UpdateDrug(string id, [FromBody] SaveClinicDrugRequest request) => UpdatedResponse(() => Clinic.UpdateDrug(id, request), "Đã cập nhật thông tin thuốc.");

    /// <summary>Ghi nhận nhập hoặc xuất kho và cập nhật tồn kho nguyên tử.</summary>
    [HttpPost("duocsi/kho/giaodich")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult MoveStock([FromBody] CreateClinicStockMovementRequest request)
    {
        var changedBy = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
        if (!Clinic.MoveDrugStock(request, changedBy))
            return Conflict(new { success = false, message = "Không thể cập nhật tồn kho; vui lòng tải lại và thử lại." });
        var message = request.Type == "NHAP"
            ? "Đã nhập kho và cập nhật số lượng."
            : request.Type == "DIEU_CHINH"
                ? "Đã điều chỉnh tồn kho thành công."
                : "Đã xuất kho và cập nhật số lượng.";
        return Ok(new { success = true, message });
    }

    // Ngừng hoạt động thuốc khỏi danh mục.
    [HttpDelete("duocsi/thuoc/{id}")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Delete)]
    public ActionResult DeleteDrug(string id) => DeletedResponse(() => Clinic.DeleteDrug(id), "Đã xóa thuốc khỏi danh mục.");
}
