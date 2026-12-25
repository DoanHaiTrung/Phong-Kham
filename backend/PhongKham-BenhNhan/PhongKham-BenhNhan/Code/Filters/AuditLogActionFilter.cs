using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc.Filters;
using PhongKham.BLL;

namespace PhongKham.API;

/// <summary>Ghi nhận thao tác thay đổi và lượt xem dữ liệu y tế nhạy cảm.</summary>
public sealed class AuditLogActionFilter(IClinicBusiness clinic, ILogger<AuditLogActionFilter> logger) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var request = context.HttpContext.Request;
        var path = request.Path.Value ?? "";
        if (!path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
        {
            await next();
            return;
        }
        var method = request.Method;
        if (path.StartsWith("/api/accounts/", StringComparison.OrdinalIgnoreCase)
            && path.EndsWith("/status", StringComparison.OrdinalIgnoreCase))
        {
            await next();
            return;
        }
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
        if (writeAction is null && !sensitiveRead)
        {
            await next();
            return;
        }

        var actor = context.HttpContext.User.FindFirst("display_name")?.Value
            ?? context.HttpContext.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? "anonymous";
        var segments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var recordCode = GetRecordCode(context);
        var objectName = GetObjectName(path);
        var oldValue = writeAction is null ? null : CaptureOldValue(path, recordCode);
        var newValue = writeAction is null ? null : CaptureNewValue(context);
        await next();
        if (context.HttpContext.Response.StatusCode >= StatusCodes.Status400BadRequest) return;

        var device = request.Headers.UserAgent.ToString();
        if (device.Length > 512) device = device[..512];
        try
        {
            clinic.WriteAuditLog(actor, writeAction ?? "Xem hồ sơ", objectName, recordCode,
                oldValue, newValue, context.HttpContext.Connection.RemoteIpAddress?.ToString(), device);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Failed to persist audit event for {Path}", path);
        }
    }

    private string? CaptureOldValue(string path, string? recordCode)
    {
        if (string.IsNullOrWhiteSpace(recordCode)) return null;
        object? current = path.Contains("benhnhan", StringComparison.OrdinalIgnoreCase)
            || path.Contains("benh-nhan", StringComparison.OrdinalIgnoreCase)
            || path.Contains("patients", StringComparison.OrdinalIgnoreCase)
            ? clinic.GetPatient(recordCode)
            : path.Contains("/quantri/bacsi/", StringComparison.OrdinalIgnoreCase)
                ? path.Contains("/lichlamviec", StringComparison.OrdinalIgnoreCase)
                    ? clinic.GetDoctorSchedules(recordCode)
                    : clinic.GetDoctorDirectory().Where(item => item.AccountId == recordCode).ToList()
            : path.Contains("lichhen", StringComparison.OrdinalIgnoreCase)
                || path.Contains("appointments", StringComparison.OrdinalIgnoreCase)
                ? clinic.GetAppointment(recordCode)
                : path.Contains("lankham", StringComparison.OrdinalIgnoreCase)
                    || path.Contains("encounters", StringComparison.OrdinalIgnoreCase)
                    ? clinic.GetEncounter(recordCode)
                    : path.Contains("donthuoc", StringComparison.OrdinalIgnoreCase)
                        || path.Contains("prescriptions", StringComparison.OrdinalIgnoreCase)
                        ? clinic.GetPrescription(recordCode)
                        : path.Contains("hoadon", StringComparison.OrdinalIgnoreCase)
                            || path.Contains("invoices", StringComparison.OrdinalIgnoreCase)
                            ? clinic.GetInvoice(recordCode)
                            : null;
        return SerializeSafe(current);
    }

    private static string? CaptureNewValue(ActionExecutingContext context)
    {
        var snapshot = new JsonObject();
        foreach (var (key, value) in context.ActionArguments)
        {
            if (value is null || IsSensitiveName(key) || value is IFormFile) continue;
            var typeName = value.GetType().Name;
            if (typeName.Contains("Login", StringComparison.OrdinalIgnoreCase)
                || typeName.Contains("Password", StringComparison.OrdinalIgnoreCase)
                || typeName.Contains("Token", StringComparison.OrdinalIgnoreCase)) continue;
            snapshot[key] = JsonSerializer.SerializeToNode(value, value.GetType());
        }
        RedactSensitiveProperties(snapshot);
        return snapshot.Count == 0 ? null : snapshot.ToJsonString();
    }

    private static string? SerializeSafe(object? value)
    {
        if (value is null) return null;
        var node = JsonSerializer.SerializeToNode(value, value.GetType());
        RedactSensitiveProperties(node);
        return node?.ToJsonString();
    }

    private static void RedactSensitiveProperties(JsonNode? node)
    {
        if (node is JsonObject obj)
        {
            foreach (var key in obj.Select(pair => pair.Key).ToList())
            {
                if (IsSensitiveName(key)) obj.Remove(key);
                else RedactSensitiveProperties(obj[key]);
            }
        }
        else if (node is JsonArray array)
        {
            foreach (var item in array) RedactSensitiveProperties(item);
        }
    }

    private static bool IsSensitiveName(string name)
        => name.Contains("password", StringComparison.OrdinalIgnoreCase)
            || name.Contains("secret", StringComparison.OrdinalIgnoreCase)
            || name.Contains("token", StringComparison.OrdinalIgnoreCase)
            || name.Contains("authorization", StringComparison.OrdinalIgnoreCase)
            || name.Contains("otp", StringComparison.OrdinalIgnoreCase);

    private static string? GetRecordCode(ActionExecutingContext context)
    {
        foreach (var key in new[] { "id", "accountId", "patientId", "patientID" })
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
