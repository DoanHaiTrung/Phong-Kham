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
    public ActionResult<IReadOnlyList<ClinicDrugModel>> GetDrugs()
    {
        try { return Ok(Clinic.GetDrugs()); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể tải danh mục thuốc." }); }
    }

    [HttpGet("thuoc/count")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<long> GetDrugCount()
    {
        try { return Ok(Clinic.CountDrugs()); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể tải số lượng thuốc." }); }
    }

    // Trả chi tiết thuốc theo mã.
    [HttpGet("thuoc/{id}")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<ClinicDrugModel> GetDrug(string id)
    {
        try
        {
            var drug = Clinic.GetDrug(id);
            return drug is null
                ? NotFound(new { success = false, message = "Không tìm thấy thuốc." })
                : Ok(new { success = true, data = drug });
        }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể tải thông tin thuốc." }); }
    }

    [HttpGet("duocsi/kho/lo")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicDrugLotModel>> GetDrugLots()
    {
        try { return Ok(Clinic.GetDrugLots()); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể tải danh sách lô thuốc." }); }
    }

    [HttpGet("duocsi/kho/canh-bao")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc")]
    public ActionResult<IReadOnlyList<ClinicInventoryAlertModel>> GetDrugStockAlerts()
    {
        try { return Ok(Clinic.GetDrugStockAlerts()); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể tải cảnh báo kho." }); }
    }

    // Dược sĩ thêm thuốc vào danh mục.
    [HttpPost("duocsi/thuoc")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Create)]
    public ActionResult CreateDrug([FromBody] SaveClinicDrugRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.Name) || string.IsNullOrWhiteSpace(request.ActiveIngredient)
                || string.IsNullOrWhiteSpace(request.Strength) || string.IsNullOrWhiteSpace(request.Unit)
                || request.Price < 0)
                return BadRequest(new { success = false, message = "Tên thuốc, hoạt chất, hàm lượng, đơn vị và giá là bắt buộc." });
            return CreatedResponse(() => Clinic.CreateDrug(request), "Thêm thuốc thành công.");
        }
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = GetSafeMessage(exception, "Không thể thêm thuốc.") }); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể thêm thuốc." }); }
    }

    // Cập nhật thông tin và tồn kho thuốc.
    [HttpPut("duocsi/thuoc/{id}")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    public ActionResult UpdateDrug(string id, [FromBody] SaveClinicDrugRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(request.Name)
                || string.IsNullOrWhiteSpace(request.ActiveIngredient) || string.IsNullOrWhiteSpace(request.Strength)
                || string.IsNullOrWhiteSpace(request.Unit) || request.Price < 0)
                return BadRequest(new { success = false, message = "Thông tin thuốc cập nhật không hợp lệ." });
            return UpdatedResponse(() => Clinic.UpdateDrug(id, request), "Cập nhật thuốc thành công.");
        }
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = GetSafeMessage(exception, "Không thể cập nhật thuốc.") }); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể cập nhật thuốc." }); }
    }

    /// <summary>Ghi nhận nhập hoặc xuất kho và cập nhật tồn kho nguyên tử.</summary>
    [HttpPost("duocsi/kho/giaodich")]
    [Authorize(Roles = "Dược sĩ,Admin")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult MoveStock([FromBody] CreateClinicStockMovementRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.DrugId) || request.Quantity == 0
                || request.Type is not ("NHAP" or "XUAT" or "DIEU_CHINH")
                || (request.Type != "DIEU_CHINH" && request.Quantity < 0))
                return BadRequest(new { success = false, message = "Loại giao dịch, thuốc hoặc số lượng không hợp lệ." });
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
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = GetSafeMessage(exception, "Không thể cập nhật tồn kho.") }); }
        catch (ArgumentException) { return BadRequest(new { success = false, message = "Thông tin giao dịch kho không hợp lệ." }); }
        catch (Exception) { return StatusCode(500, new { success = false, message = "Không thể cập nhật tồn kho." }); }
    }

    // Ngừng hoạt động thuốc khỏi danh mục.
    private static string GetSafeMessage(Exception exception, string fallback)
    {
        var message = exception.Message;
        return message.Contains("[50", StringComparison.Ordinal) ? message : fallback;
    }
}
