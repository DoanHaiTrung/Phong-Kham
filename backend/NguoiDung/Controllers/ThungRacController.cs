using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

// Thùng rác: dữ liệu đã xóa được giữ 30 ngày, quá hạn mới xóa cứng.
[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/thungrac")]
public sealed class ThungRacController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    [HttpGet("getall")]
    [ThongDiep("Tải thùng rác thành công.")]
    public ActionResult<IReadOnlyList<ClinicTrashModel>> GetAll()
    {
        try
        {
            return Ok(Clinic.GetTrash());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể tải thùng rác.");
        }
    }

    [HttpPost("{MaThungRac:int}/khoiphuc")]
    [ThongDiep("Đã khôi phục dữ liệu.")]
    public ActionResult Restore([FromRoute(Name = "MaThungRac")] int id)
    {
        try
        {
            Clinic.RestoreTrash(id);
            return Ok(new { success = true });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể khôi phục dữ liệu.");
        }
    }
}
