using System.Linq;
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
    [ThongDiep("Tải danh sách thuốc thành công.")]
    [PermissionAuthorize("Đơn thuốc|Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicDrugModel>> GetDrugs()
    {
        try
        {
            // Người kê đơn chỉ thấy thuốc đang dùng; người giữ kho thấy tất cả.
            var drugs = Clinic.GetDrugs();
            return Ok(User.IsInRole("Bác sĩ") ? drugs.Where(drug => drug.IsActive).ToList() : drugs);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách thuốc.");
        }
    }

    [HttpGet("thuoc/count")]
    [ThongDiep("Đã đếm số thuốc.")]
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
    [HttpGet("thuoc/{MaThuoc}")]
    [ThongDiep("Tải thuốc thành công.")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<ClinicDrugModel> GetDrug([FromRoute(Name = "MaThuoc")] string id)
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
    [HttpPost("thuoc")]
    [ThongDiep("Đã thêm thuốc.")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Create, Roles = "Admin")]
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
    [HttpPut("thuoc/{MaThuoc}")]
    [ThongDiep("Đã cập nhật thuốc.")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit, Roles = "Admin")]
    public ActionResult UpdateDrug([FromRoute(Name = "MaThuoc")] string id, [FromBody] SaveClinicDrugRequest request)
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

    [HttpPost("kho/giaodich")]
    [ThongDiep("Đã ghi nhận giao dịch kho.")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit, Roles = "Dược sĩ,Admin")]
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
    [HttpDelete("thuoc/{MaThuoc}")]
    [ThongDiep("Đã xóa thuốc.")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Delete, Roles = "Admin")]
    public ActionResult DeleteDrug([FromRoute(Name = "MaThuoc")] string id)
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
