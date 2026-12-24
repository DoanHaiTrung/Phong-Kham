using System.Security.Claims;
using Microsoft.AspNetCore.Mvc.Filters;
using PhongKham.BLL;

namespace PhongKham.API;

/// <summary>Ghi nhận thao tác thay đổi và lượt xem dữ liệu y tế nhạy cảm.</summary>
public sealed class AuditLogActionFilter(IClinicBusiness clinic, ILogger<AuditLogActionFilter> logger) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        await next();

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
             path.Contains("/patients/", StringComparison.OrdinalIgnoreCase));
        var writeAction = method switch
        {
            "POST" => "Tạo",
            "PUT" or "PATCH" => "Cập nhật",
            "DELETE" => "Xóa",
            _ => null
        };
        if (writeAction is null && !sensitiveRead) return;

        var actor = context.HttpContext.User.FindFirst("display_name")?.Value
            ?? context.HttpContext.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? "anonymous";
        var segments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var recordCode = context.RouteData.Values.TryGetValue("id", out var id) ? id?.ToString() : null;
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
