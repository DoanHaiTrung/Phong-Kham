using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api/baocao")]
public sealed class BaoCaoController(IClinicBusiness clinic) : ControllerBase
{
    // Trả toàn bộ số liệu (kèm ngày); giao diện tự lọc theo khoảng ngày bằng JavaScript.
    [HttpGet("getall")]
    [ThongDiep("Tải toàn bộ báo cáo thành công.")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(ClinicReportAllModel), StatusCodes.Status200OK)]
    public ActionResult<ClinicReportAllModel> GetAll()
    {
        try
        {
            return Ok(clinic.GetAllReports());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy báo cáo.");
        }
    }
}
