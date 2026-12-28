using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/baocao")]
public sealed class BaoCaoController(IClinicBusiness clinic) : ControllerBase
{
    private static readonly IReadOnlySet<string> AnalysisTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "revenue-by-doctor", "revenue-by-service", "no-show-rate", "top-drugs"
    };

    [HttpGet("tongquanngay")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(IReadOnlyList<ClinicDailyReportModel>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ClinicDailyReportModel>> GetDailySummary(
        [FromQuery] DateOnly? from = null, [FromQuery] DateOnly? to = null)
    {
        try
        {
            if (from.HasValue && to.HasValue && from.Value > to.Value)
                return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
            return Ok(clinic.GetDailyReport(from?.ToDateTime(TimeOnly.MinValue), to?.ToDateTime(TimeOnly.MinValue)));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy báo cáo tổng quan ngày.");
        }
    }

    [HttpGet("hoadondathanhtoan")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(IReadOnlyList<ClinicInvoiceModel>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ClinicInvoiceModel>> GetPaidInvoices(
        [FromQuery] DateOnly from, [FromQuery] DateOnly to)
    {
        try
        {
            if (from == default || to == default || from > to)
                return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
            return Ok(clinic.GetPaidInvoicesByPaymentDate(from.ToDateTime(TimeOnly.MinValue), to.ToDateTime(TimeOnly.MinValue)));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy hóa đơn đã thanh toán.");
        }
    }

    [HttpGet("doanhthutheobacsi")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(IReadOnlyList<ClinicDoctorRevenueModel>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ClinicDoctorRevenueModel>> GetDoctorRevenue(
        [FromQuery] DateOnly from, [FromQuery] DateOnly to)
    {
        try
        {
            if (from == default || to == default || from > to)
                return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
            return Ok(clinic.GetDoctorRevenue(from.ToDateTime(TimeOnly.MinValue), to.ToDateTime(TimeOnly.MinValue)));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy doanh thu theo bác sĩ.");
        }
    }

    [HttpGet("phantich/{type}")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(IReadOnlyList<ClinicAnalysisReportModel>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ClinicAnalysisReportModel>> GetAnalysis(
        string type, [FromQuery] DateOnly from, [FromQuery] DateOnly to)
    {
        try
        {
            if (!AnalysisTypes.Contains(type))
                return BadRequest(new ProblemDetails { Status = 400, Title = "Loại báo cáo không được hỗ trợ" });
            if (from == default || to == default || from > to)
                return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
            return Ok(clinic.GetAnalysisReport(type, from.ToDateTime(TimeOnly.MinValue), to.ToDateTime(TimeOnly.MinValue)));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy báo cáo phân tích.");
        }
    }
}
