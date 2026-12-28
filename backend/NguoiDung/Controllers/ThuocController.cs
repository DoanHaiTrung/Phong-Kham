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
public sealed class ThuocController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Nhân viên y tế được xem danh mục thuốc.
    [HttpGet("thuoc/getall")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicDrugModel>> GetDrugs()
    {
        try
        {
            return Ok(Clinic.GetDrugs());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách thuốc.");
        }
    }

    [HttpGet("thuoc/count")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<long> GetDrugCount()
    {
        try
        {
            return Ok(Clinic.CountDrugs());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể đếm thuốc.");
        }
    }

    // Trả chi tiết thuốc theo mã.
    [HttpGet("thuoc/{id}")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<ClinicDrugModel> GetDrug(string id)
    {
        try
        {
            var drug = Clinic.GetDrug(id);
            return drug is null ? NotFound() : Ok(drug);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin thuốc.");
        }
    }

    // Dược sĩ thêm thuốc vào danh mục.
    [HttpPost("duocsi/thuoc")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Create)]
    public ActionResult CreateDrug([FromBody] SaveClinicDrugRequest request)
    {
        try
        {
            return CreatedResponse(() => Clinic.CreateDrug(request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thêm thuốc.");
        }
    }

    // Cập nhật thông tin và tồn kho thuốc.
    [HttpPut("duocsi/thuoc/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    public ActionResult UpdateDrug(string id, [FromBody] SaveClinicDrugRequest request)
    {
        try
        {
            return UpdatedResponse(() => Clinic.UpdateDrug(id, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật thuốc.");
        }
    }

    [HttpPost("duocsi/kho/giaodich")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult MoveStock([FromBody] CreateClinicStockMovementRequest request)
    {
        try
        {
            if (User.IsInRole("Dược sĩ") && request.Type != "NHAP")
                return Forbid();
            var changedBy = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
            Clinic.MoveDrugStock(request, changedBy);
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể ghi giao dịch kho.");
        }
    }

    // Ngừng hoạt động thuốc khỏi danh mục.
    [HttpDelete("duocsi/thuoc/{id}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Delete)]
    public ActionResult DeleteDrug(string id)
    {
        try
        {
            return DeletedResponse(() => Clinic.DeleteDrug(id));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xóa thuốc.");
        }
    }
}
