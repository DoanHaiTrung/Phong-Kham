using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using System.Security.Cryptography;
using System.Text;

namespace PhongKham.API.Controllers.Attributes;

/// Cho phép bảo vệ riêng một action bằng API key hoặc JWT hợp lệ
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class ApiKeyAttribute : Attribute, IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var configuration = context.HttpContext.RequestServices.GetRequiredService<IConfiguration>();
        var configuredKey = configuration[ApiKeyAuthentication.ConfigurationKey];
        var suppliedKey = context.HttpContext.Request.Headers[ApiKeyAuthentication.HeaderName].ToString();
        var hasValidKey = ApiKeyAuthentication.IsValid(configuredKey, suppliedKey);
        var hasValidToken = context.HttpContext.User.Identity?.IsAuthenticated == true;

        if (!hasValidKey && !hasValidToken)
        {
            context.Result = new ObjectResult(new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "A valid API key or bearer token is required."
            }) { StatusCode = StatusCodes.Status401Unauthorized };
            return;
        }

        await next();
    }
}

internal static class ApiKeyAuthentication
{
    internal const string ConfigurationKey = "Security:ApiKey";
    internal const string HeaderName = "MeiYuan@2004";

    internal static bool IsValid(string? configuredKey, string? suppliedKey)
    {
        if (string.IsNullOrWhiteSpace(configuredKey) || string.IsNullOrWhiteSpace(suppliedKey))
            return false;

        var expectedHash = SHA256.HashData(Encoding.UTF8.GetBytes(configuredKey));
        var suppliedHash = SHA256.HashData(Encoding.UTF8.GetBytes(suppliedKey));
        return CryptographicOperations.FixedTimeEquals(expectedHash, suppliedHash);
    }
}
