using Microsoft.AspNetCore.Mvc;
using PhongKham.API.Middleware;

namespace PhongKham.API.Controllers;

public static class XuLyLoi
{
    // Dùng trong khối catch của mọi API: ghi log và trả thông điệp, không lộ chi tiết lỗi hệ thống.
    public static ObjectResult Loi(this ControllerBase controller, Exception exception, string message)
    {
        var (status, title, detail) = ClinicExceptionHandler.PhanLoai(exception);
        var logger = controller.HttpContext.RequestServices.GetRequiredService<ILoggerFactory>()
            .CreateLogger(controller.GetType());
        if (status == StatusCodes.Status500InternalServerError)
            logger.LogError(exception, "{Message} ({Path})", message, controller.Request.Path);
        else
            logger.LogWarning(exception, "{Message} ({Path}, {StatusCode})", message, controller.Request.Path, status);

        // Lỗi nghiệp vụ đã biết thì trả lý do cụ thể, lỗi khác thì trả thông điệp của chức năng.
        var text = ClinicExceptionHandler.LyDoSql(exception)
            ?? (status == StatusCodes.Status500InternalServerError ? message : $"{message} {detail}");
        var problem = new ProblemDetails { Status = status, Title = title, Detail = text };
        problem.Extensions["message"] = text;
        problem.Extensions["traceId"] = controller.HttpContext.TraceIdentifier;
        return new ObjectResult(problem) { StatusCode = status };
    }
}
