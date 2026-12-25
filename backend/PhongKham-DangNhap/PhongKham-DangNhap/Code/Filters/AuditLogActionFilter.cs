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
        if (path.StartsWith("/api/accounts/", StringComparison.OrdinalIgnoreCase)
            && path.EndsWith("/status", StringComparison.OrdinalIgnoreCase)) return;
        var sensitiveRead = HttpMethods.IsGet(method) &&
            (path.Contains("/portal/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/benhnhan/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/benh-nhan/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/patients/", StringComparison.OrdinalIgnoreCase) ||
             path.Contains("/bacsi/benhnhan/", StringComparison.OrdinalIgnoreCase));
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
        var recordCode = GetRecordCode(context);
        var objectName = GetObjectName(path);
        try
        {
            clinic.WriteAuditLog(actor, writeAction ?? "Xem hồ sơ", objectName, recordCode);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Failed to persist audit event for {Path}", path);
        }
    }

    private static string? GetRecordCode(ActionExecutingContext context)
    {
        foreach (var key in new[] { "id", "patientId", "patientID" })
        {
            if (context.RouteData.Values.TryGetValue(key, out var value)
                && !string.IsNullOrWhiteSpace(value?.ToString()))
                return value!.ToString();
        }

        return context.HttpContext.User.FindFirst("patient_id")?.Value;
    }

    private static string GetObjectName(string path)
    {
        if (path.Contains("/benhnhan/", StringComparison.OrdinalIgnoreCase)
            || path.Contains("/benh-nhan/", StringComparison.OrdinalIgnoreCase)
            || path.Contains("/patients/", StringComparison.OrdinalIgnoreCase)
            || path.Contains("/portal/", StringComparison.OrdinalIgnoreCase))
            return "Bệnh nhân";

        var segments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var resource = segments.Skip(1).FirstOrDefault(segment =>
            !segment.Equals("bacsi", StringComparison.OrdinalIgnoreCase)
            && !segment.Equals("letan", StringComparison.OrdinalIgnoreCase)
            && !segment.Equals("quantri", StringComparison.OrdinalIgnoreCase));
        return resource ?? "api";
    }
}
