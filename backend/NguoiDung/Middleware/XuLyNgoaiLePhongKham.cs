using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace PhongKham.API.Middleware;

public sealed class ClinicExceptionHandler(ILogger<ClinicExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        var (status, title, detail) = PhanLoai(exception);

        if (status == StatusCodes.Status500InternalServerError)
            logger.LogError(exception, "Unhandled API exception for {Path}", context.Request.Path);
        else
            logger.LogWarning(exception, "Handled API exception {StatusCode} for {Path}", status, context.Request.Path);

        context.Response.StatusCode = status;
        await context.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = detail,
            Instance = context.Request.Path,
            Extensions =
            {
                ["traceId"] = context.TraceIdentifier,
                ["message"] = detail
            }
        }, cancellationToken);
        return true;
    }

    /// Lấy câu thông báo do thủ tục SQL đặt ra (mã 50000 trở lên), bỏ toàn bộ phần dò vết lỗi.
    public static string? LyDoSql(Exception exception)
    {
        if (!System.Text.RegularExpressions.Regex.IsMatch(exception.Message, @"Error Number:5\d{4}\b")) return null;
        var match = System.Text.RegularExpressions.Regex.Match(exception.Message, @"SqlException \(0x[0-9A-Fa-f]+\): (?<text>[^\r\n]+)");
        if (!match.Success) return null;
        return System.Text.RegularExpressions.Regex.Replace(match.Groups["text"].Value, @"^\[\d+\]\s*", "").Trim();
    }

    public static (int Status, string Title, string Detail) PhanLoai(Exception exception)
    {
        var (status, title, detail) = TheoMa(exception);
        var reason = LyDoSql(exception);
        if (reason is null) return (status, title, detail);
        return status == StatusCodes.Status500InternalServerError
            ? (StatusCodes.Status409Conflict, "Không thể thực hiện", reason)
            : (status, title, reason);
    }

    private static (int Status, string Title, string Detail) TheoMa(Exception exception) => exception switch
    {
        KeyNotFoundException => (StatusCodes.Status404NotFound, "Không tìm thấy dữ liệu", "Bản ghi được yêu cầu không tồn tại."),
        ArgumentException => (StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Kiểm tra lại dữ liệu gửi lên."),
        InvalidOperationException when exception.Message.Contains("Could not find stored procedure", StringComparison.OrdinalIgnoreCase) =>
            (StatusCodes.Status503ServiceUnavailable, "Cơ sở dữ liệu chưa được cập nhật", "Thiếu thủ tục xử lý dữ liệu. Hãy kiểm tra và chạy script database/02-thu-tuc-ham.sql."),
        InvalidOperationException when exception.Message.Contains("50011", StringComparison.Ordinal) =>
            (StatusCodes.Status409Conflict, "Trùng lịch hẹn", "Bác sĩ đã có lịch trong khung giờ này."),
        InvalidOperationException when exception.Message.Contains("50015", StringComparison.Ordinal) =>
            (StatusCodes.Status409Conflict, "Lịch đang được cập nhật", "Không thể phân công lịch lúc này; vui lòng tải lại và thử lại."),
        InvalidOperationException when exception.Message.Contains("50016", StringComparison.Ordinal)
            || exception.Message.Contains("50017", StringComparison.Ordinal) =>
            (StatusCodes.Status409Conflict, "Lịch hẹn đã thay đổi", "Lịch không còn ở trạng thái chờ hoặc đã được chuyển cho bác sĩ khác."),
        InvalidOperationException when exception.Message.Contains("50012", StringComparison.Ordinal) =>
            (StatusCodes.Status409Conflict, "Thông tin đã được sử dụng", "Email, số điện thoại hoặc tên đăng nhập đã tồn tại."),
        InvalidOperationException when exception.Message.Contains("50014", StringComparison.Ordinal) =>
            (StatusCodes.Status400BadRequest, "Token không hợp lệ", "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn."),
        InvalidOperationException when exception.Message.Contains("50001", StringComparison.Ordinal) =>
            (StatusCodes.Status404NotFound, "Không tìm thấy dữ liệu", "Bản ghi được yêu cầu không tồn tại."),
        InvalidOperationException when exception.Message.Contains("50101", StringComparison.Ordinal)
            || exception.Message.Contains("50111", StringComparison.Ordinal)
            || exception.Message.Contains("50112", StringComparison.Ordinal)
            || exception.Message.Contains("50115", StringComparison.Ordinal) =>
            (StatusCodes.Status404NotFound, "Không tìm thấy dữ liệu", "Bản ghi không tồn tại hoặc không thuộc đối tượng đã chọn."),
        InvalidOperationException when exception.Message.Contains("50102", StringComparison.Ordinal)
            || exception.Message.Contains("50103", StringComparison.Ordinal)
            || exception.Message.Contains("50104", StringComparison.Ordinal)
            || exception.Message.Contains("50105", StringComparison.Ordinal)
            || exception.Message.Contains("50113", StringComparison.Ordinal)
            || exception.Message.Contains("50116", StringComparison.Ordinal) =>
            (StatusCodes.Status409Conflict, "Nghiệp vụ không thể hoàn tất", "Trạng thái hiện tại hoặc tồn kho không cho phép thực hiện thao tác."),
        InvalidOperationException when exception.Message.Contains("50110", StringComparison.Ordinal)
            || exception.Message.Contains("50114", StringComparison.Ordinal) =>
            (StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Kiểm tra phí khám hoặc phương thức thanh toán."),
        InvalidOperationException when exception.Message.Contains("50133", StringComparison.Ordinal) =>
            (StatusCodes.Status400BadRequest, "Dịch vụ không hợp lệ", "Danh sách dịch vụ không hợp lệ."),
        InvalidOperationException when exception.Message.Contains("50120", StringComparison.Ordinal) =>
            (StatusCodes.Status400BadRequest, "Giao dịch kho không hợp lệ", "Chọn loại giao dịch và số lượng thuốc hợp lệ."),
        InvalidOperationException when exception.Message.Contains("50132", StringComparison.Ordinal) =>
            (StatusCodes.Status409Conflict, "Trùng lịch hẹn", "Bệnh nhân đã có lịch khám trong ngày này."),
        InvalidOperationException when exception.Message.Contains("50131", StringComparison.Ordinal) =>
            (StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Thời gian khám phải ở tương lai."),
        InvalidOperationException when exception.Message.Contains("50134", StringComparison.Ordinal) =>
            (StatusCodes.Status409Conflict, "Dịch vụ không khả dụng", "Có dịch vụ không tồn tại hoặc đã ngừng hoạt động."),
        _ => (StatusCodes.Status500InternalServerError, "Lỗi máy chủ", "Yêu cầu chưa thể được xử lý.")
    };
}
