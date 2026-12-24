using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;

namespace PhongKham.API.Controllers;

/// <summary>Báo cáo vận hành và dữ liệu cho giao diện tự tạo tệp.</summary>
[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/baocao")]
public sealed class BaoCaoController(IClinicBusiness clinic) : ControllerBase
{
    private static readonly IReadOnlySet<string> AnalysisTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "revenue-by-doctor", "revenue-by-service", "no-show-rate", "top-drugs"
    };

    /// <summary>Chỉ số tổng hợp theo ngày cho biểu đồ báo cáo.</summary>
    [HttpGet("tongquanngay")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(IReadOnlyList<ClinicDailyReportModel>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ClinicDailyReportModel>> GetDailySummary(
        [FromQuery] DateOnly? from = null, [FromQuery] DateOnly? to = null)
    {
        if (from.HasValue && to.HasValue && from.Value > to.Value)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
        return Ok(clinic.GetDailyReport(from?.ToDateTime(TimeOnly.MinValue), to?.ToDateTime(TimeOnly.MinValue)));
    }

    /// <summary>Dữ liệu hóa đơn đã thu cho bộ lọc báo cáo.</summary>
    [HttpGet("hoadondathanhtoan")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(IReadOnlyList<ClinicInvoiceModel>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ClinicInvoiceModel>> GetPaidInvoices(
        [FromQuery] DateOnly from, [FromQuery] DateOnly to)
    {
        if (from == default || to == default || from > to)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
        return Ok(clinic.GetPaidInvoicesByPaymentDate(from.ToDateTime(TimeOnly.MinValue), to.ToDateTime(TimeOnly.MinValue)));
    }

    /// <summary>Dữ liệu doanh thu đã thanh toán, nhóm theo bác sĩ.</summary>
    [HttpGet("doanhthutheobacsi")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(IReadOnlyList<ClinicDoctorRevenueModel>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ClinicDoctorRevenueModel>> GetDoctorRevenue(
        [FromQuery] DateOnly from, [FromQuery] DateOnly to)
    {
        if (from == default || to == default || from > to)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
        return Ok(clinic.GetDoctorRevenue(from.ToDateTime(TimeOnly.MinValue), to.ToDateTime(TimeOnly.MinValue)));
    }

    /// <summary>Dữ liệu thô cho báo cáo phân tích; giao diện tự định dạng và xuất tệp.</summary>
    [HttpGet("phantich/{type}")]
    [PermissionAuthorize("Báo cáo")]
    [ProducesResponseType(typeof(IReadOnlyList<ClinicAnalysisReportModel>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ClinicAnalysisReportModel>> GetAnalysis(
        string type, [FromQuery] DateOnly from, [FromQuery] DateOnly to)
    {
        if (!AnalysisTypes.Contains(type))
            return BadRequest(new ProblemDetails { Status = 400, Title = "Loại báo cáo không được hỗ trợ" });
        if (from == default || to == default || from > to)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
        return Ok(clinic.GetAnalysisReport(type, from.ToDateTime(TimeOnly.MinValue), to.ToDateTime(TimeOnly.MinValue)));
    }
}
