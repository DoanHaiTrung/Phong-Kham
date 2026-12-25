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
        "revenue-by-doctor", "revenue-by-service", "no-show-rate", "top-drugs", "patient-activity"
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

    [HttpGet("hoadon/export")]
    [PermissionAuthorize("Báo cáo")]
    [Produces("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")]
    public ActionResult ExportInvoicesXlsx([FromQuery] DateOnly? from = null, [FromQuery] DateOnly? to = null,
        [FromQuery] string? status = null)
    {
        if (from.HasValue != to.HasValue || (from.HasValue && from.Value > to!.Value))
            return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });
        var invoices = clinic.GetInvoices(null, null, string.IsNullOrWhiteSpace(status) ? null : status,
            from?.ToDateTime(TimeOnly.MinValue), to?.ToDateTime(TimeOnly.MinValue));
        var headers = new[] { "Mã hóa đơn", "Bệnh nhân", "Mã bệnh nhân", "Ngày lập / thanh toán", "Phương thức",
            "Trạng thái", "Phí khám", "Tiền thuốc", "Dịch vụ", "Tổng tiền" };
        var rows = invoices.Select(invoice => (IReadOnlyList<string>)new[]
        {
            invoice.Code, invoice.PatientName, invoice.PatientCode, invoice.CreatedAt.ToString("yyyy-MM-dd HH:mm:ss"),
            invoice.PaymentMethod, invoice.Status, ReportSpreadsheetBuilder.Number(invoice.ExaminationFee),
            ReportSpreadsheetBuilder.Number(invoice.MedicineFee), ReportSpreadsheetBuilder.Number(invoice.ServiceFee),
            ReportSpreadsheetBuilder.Number(invoice.Total)
        });
        var bytes = ReportSpreadsheetBuilder.Create("invoices", headers, rows);
        var fromName = from?.ToString("yyyyMMdd") ?? "all";
        var toName = to?.ToString("yyyyMMdd") ?? "all";
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"hoa-don-{fromName}-{toName}.xlsx");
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

    [HttpGet("phantich/{type}/export")]
    [PermissionAuthorize("Báo cáo")]
    [Produces("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")]
    public ActionResult ExportAnalysisXlsx(string type, [FromQuery] DateOnly from, [FromQuery] DateOnly to)
    {
        if (!AnalysisTypes.Contains(type)) return BadRequest(new ProblemDetails { Status = 400, Title = "Loại báo cáo không được hỗ trợ" });
        if (from == default || to == default || from > to)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Khoảng ngày không hợp lệ" });

        var headers = type switch
        {
            "revenue-by-doctor" => new[] { "Bác sĩ", "Số hóa đơn", "Phí khám", "Tiền thuốc", "Dịch vụ", "Tổng doanh thu" },
            "revenue-by-service" => new[] { "Dịch vụ", "Số hóa đơn", "Doanh thu" },
            "no-show-rate" => new[] { "Ngày", "Lịch đủ điều kiện", "Không đến", "Tỷ lệ bỏ hẹn (%)" },
            "top-drugs" => new[] { "Thuốc", "Số lượng kê", "Số đơn thuốc" },
            _ => new[] { "Nhóm bệnh nhân", "Lượt khám", "Số bệnh nhân" }
        };
        var report = clinic.GetAnalysisReport(type, from.ToDateTime(TimeOnly.MinValue), to.ToDateTime(TimeOnly.MinValue));
        IEnumerable<IReadOnlyList<string>> rows = type switch
        {
            "revenue-by-doctor" => report.Select(row => (IReadOnlyList<string>)new[]
            {
                row.Label, ReportSpreadsheetBuilder.Number(row.Count), ReportSpreadsheetBuilder.Number(row.ExaminationFee),
                ReportSpreadsheetBuilder.Number(row.MedicineFee), ReportSpreadsheetBuilder.Number(row.ServiceFee),
                ReportSpreadsheetBuilder.Number(row.Total)
            }),
            "revenue-by-service" => report.Select(row => (IReadOnlyList<string>)new[]
            {
                row.Label, ReportSpreadsheetBuilder.Number(row.Count), ReportSpreadsheetBuilder.Number(row.Total)
            }),
            "no-show-rate" => report.Select(row => (IReadOnlyList<string>)new[]
            {
                row.Label, ReportSpreadsheetBuilder.Number(row.Count), ReportSpreadsheetBuilder.Number(row.Amount),
                ReportSpreadsheetBuilder.Number(row.Rate)
            }),
            _ => report.Select(row => (IReadOnlyList<string>)new[]
            {
                row.Label, ReportSpreadsheetBuilder.Number(row.Count), ReportSpreadsheetBuilder.Number(row.Amount)
            })
        };
        var bytes = ReportSpreadsheetBuilder.Create(type, headers, rows);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"{type}-{from:yyyyMMdd}-{to:yyyyMMdd}.xlsx");
    }
}
