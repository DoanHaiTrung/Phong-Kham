using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace PhongKham.API.Middleware;

/// <summary>Ánh xạ lỗi nghiệp vụ thành RFC 7807 Problem Details an toàn.</summary>
public sealed class ClinicExceptionHandler(ILogger<ClinicExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        var (status, title, detail) = exception switch
        {
            KeyNotFoundException => (StatusCodes.Status404NotFound, "Không tìm thấy dữ liệu", "Bản ghi được yêu cầu không tồn tại."),
            ArgumentException => (StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Kiểm tra lại dữ liệu gửi lên."),
            InvalidOperationException when exception.Message.Contains("50011", StringComparison.Ordinal) =>
                (StatusCodes.Status409Conflict, "Trùng lịch hẹn", "Bác sĩ đã có lịch trong khung giờ này."),
            InvalidOperationException when exception.Message.Contains("50015", StringComparison.Ordinal) =>
                (StatusCodes.Status409Conflict, "Lịch đang được cập nhật", "Không thể phân công lịch lúc này; vui lòng tải lại và thử lại."),
            InvalidOperationException when exception.Message.Contains("50018", StringComparison.Ordinal) =>
                (StatusCodes.Status400BadRequest, "Bác sĩ không khả dụng", "Bác sĩ không có lịch làm việc hoặc không thuộc chuyên khoa đã chọn."),
            InvalidOperationException when exception.Message.Contains("50019", StringComparison.Ordinal) =>
                (StatusCodes.Status409Conflict, "Khung giờ vừa được đặt", "Khung giờ này vừa được đặt; vui lòng chọn thời gian khác."),
            InvalidOperationException when exception.Message.Contains("50021", StringComparison.Ordinal) =>
                (StatusCodes.Status409Conflict, "Chưa đến giờ hẹn", "Chỉ có thể đánh dấu không đến sau thời gian hẹn."),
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
            InvalidOperationException when exception.Message.Contains("50120", StringComparison.Ordinal) =>
                (StatusCodes.Status400BadRequest, "Giao dịch kho không hợp lệ", "Chọn loại giao dịch và số lượng thuốc hợp lệ."),
            InvalidOperationException when exception.Message.Contains("50002", StringComparison.Ordinal)
                || exception.Message.Contains("50004", StringComparison.Ordinal)
                || exception.Message.Contains("50121", StringComparison.Ordinal)
                || exception.Message.Contains("50131", StringComparison.Ordinal)
                || exception.Message.Contains("50140", StringComparison.Ordinal)
                || exception.Message.Contains("50141", StringComparison.Ordinal)
                || exception.Message.Contains("50201", StringComparison.Ordinal)
                || exception.Message.Contains("50202", StringComparison.Ordinal)
                || exception.Message.Contains("50203", StringComparison.Ordinal) =>
                (StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Kiểm tra lại thông tin gửi lên rồi thử lại."),
            InvalidOperationException when exception.Message.Contains("50003", StringComparison.Ordinal)
                || exception.Message.Contains("50117", StringComparison.Ordinal)
                || exception.Message.Contains("50118", StringComparison.Ordinal)
                || exception.Message.Contains("50130", StringComparison.Ordinal)
                || exception.Message.Contains("50204", StringComparison.Ordinal)
                || exception.Message.Contains("50205", StringComparison.Ordinal)
                || exception.Message.Contains("50206", StringComparison.Ordinal)
                || exception.Message.Contains("50307", StringComparison.Ordinal)
                || exception.Message.Contains("50308", StringComparison.Ordinal)
                || exception.Message.Contains("50309", StringComparison.Ordinal)
                || exception.Message.Contains("50310", StringComparison.Ordinal)
                || exception.Message.Contains("50311", StringComparison.Ordinal)
                || exception.Message.Contains("51003", StringComparison.Ordinal)
                || exception.Message.Contains("52002", StringComparison.Ordinal) =>
                (StatusCodes.Status409Conflict, "Thao tác không thể hoàn tất", "Dữ liệu đã thay đổi hoặc trạng thái hiện tại không cho phép thao tác."),
            InvalidOperationException when exception.Message.Contains("52001", StringComparison.Ordinal) =>
                (StatusCodes.Status400BadRequest, "Thông tin tài khoản không hợp lệ", "Kiểm tra vai trò và thông tin tài khoản được gửi lên."),
            InvalidOperationException when exception.Message.Contains("50013", StringComparison.Ordinal)
                || exception.Message.Contains("50301", StringComparison.Ordinal)
                || exception.Message.Contains("50306", StringComparison.Ordinal)
                || exception.Message.Contains("51001", StringComparison.Ordinal)
                || exception.Message.Contains("51002", StringComparison.Ordinal)
                || exception.Message.Contains("52003", StringComparison.Ordinal)
                || exception.Message.Contains("52004", StringComparison.Ordinal) =>
                (StatusCodes.Status404NotFound, "Không tìm thấy dữ liệu", "Bản ghi được yêu cầu không tồn tại hoặc đã bị xóa."),
            InvalidOperationException when exception.Message.Contains("50302", StringComparison.Ordinal)
                || exception.Message.Contains("50303", StringComparison.Ordinal)
                || exception.Message.Contains("50304", StringComparison.Ordinal)
                || exception.Message.Contains("50305", StringComparison.Ordinal) =>
                (StatusCodes.Status400BadRequest, "Lịch làm việc không hợp lệ", "Kiểm tra chuyên khoa, ngày và khung giờ làm việc."),
            _ => (StatusCodes.Status500InternalServerError, "Lỗi máy chủ", "Yêu cầu chưa thể được xử lý.")
        };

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
                ["success"] = false,
                ["message"] = detail,
                ["traceId"] = context.TraceIdentifier
            }
        }, cancellationToken);
        return true;
    }
}
