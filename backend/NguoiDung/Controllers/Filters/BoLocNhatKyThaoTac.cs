using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using PhongKham.BLL;

namespace PhongKham.API;

public sealed class AuditLogActionFilter(IClinicBusiness clinic, ILogger<AuditLogActionFilter> logger) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var executed = await next();

        // Không ghi nhận thao tác thất bại như thể đã thay đổi dữ liệu thành công.
        if (executed.Exception is not null && !executed.ExceptionHandled) return;
        if (executed.Result is ForbidResult or ChallengeResult) return;
        // Kết quả chưa được ghi ra response ở bước này, nên lấy mã trạng thái từ kết quả trước.
        var statusCode = (executed.Result as IStatusCodeActionResult)?.StatusCode
            ?? context.HttpContext.Response.StatusCode;
        if (statusCode < 200 || statusCode >= 300) return;

        var request = context.HttpContext.Request;
        var path = request.Path.Value ?? "";
        if (!path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase)) return;
        var method = request.Method;
        // Account status is audited in the same transaction as the status change.
        if (path.StartsWith("/api/accounts/", StringComparison.OrdinalIgnoreCase)
            && path.EndsWith("/status", StringComparison.OrdinalIgnoreCase)) return;
        var sensitiveRead = HttpMethods.IsGet(method) &&
            (path.Contains("/portal/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/benh-nhan/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/benhnhan/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/lankham/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/lichhen/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/donthuoc/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/hoadon/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/canlamsang/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/patients/", StringComparison.OrdinalIgnoreCase));
        var writeAction = method switch
        {
            "POST" => "Tạo",
            "PUT" or "PATCH" => "Cập nhật",
            "DELETE" => "Xóa",
            _ => null
        };
        if (writeAction is null && !sensitiveRead) return;

        var accountId = context.HttpContext.User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? "unknown";
        var username = context.HttpContext.User.Identity?.Name ?? "unknown";
        var displayName = context.HttpContext.User.FindFirst("display_name")?.Value ?? username;
        // Lưu cả mã tài khoản + username + tên hiển thị để truy vết đúng tài khoản,
        // tránh nhầm hai nhân viên trùng họ tên.
        var actor = $"{accountId}|{username}|{displayName}";
        if (actor.Length > 150) actor = actor[..150];
        var segments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var recordCode = context.RouteData.Values.FirstOrDefault(x => x.Key.StartsWith("Ma", StringComparison.Ordinal)).Value?.ToString();
        try
        {
            clinic.WriteAuditLog(actor, writeAction ?? "Xem hồ sơ", segments.Length > 1 ? segments[1] : "api", recordCode);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Failed to persist audit event for {Path}", path);
        }
    }
}
