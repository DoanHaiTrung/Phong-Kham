using System.Diagnostics;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API.Controllers.Attributes;

namespace PhongKham.API.Middleware;

/// <summary>
/// Allows a configured service API key as an alternative to JWT for protected API endpoints
/// and writes a structured request log without recording credentials or query-string data.
/// </summary>
public sealed class ApiKeyMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, IConfiguration configuration, ILogger<ApiKeyMiddleware> logger)
    {
        if (HttpMethods.IsOptions(context.Request.Method))
        {
            await next(context);
            return;
        }

        var endpoint = context.GetEndpoint();
        var requiresAuthorization = endpoint?.Metadata.GetOrderedMetadata<IAuthorizeData>().Count > 0;
        var allowsAnonymous = endpoint?.Metadata.GetMetadata<IAllowAnonymous>() is not null;
        if (!requiresAuthorization || allowsAnonymous)
        {
            await next(context);
            return;
        }

        var configuredKey = configuration[ApiKeyAuthentication.ConfigurationKey];
        var suppliedKey = context.Request.Headers[ApiKeyAuthentication.HeaderName].ToString();
        var hasValidKey = ApiKeyAuthentication.IsValid(configuredKey, suppliedKey);
        var hasValidToken = context.User.Identity?.IsAuthenticated == true;

        if (!hasValidKey && !hasValidToken)
        {
            var statusCode = string.IsNullOrWhiteSpace(suppliedKey)
                ? StatusCodes.Status401Unauthorized
                : StatusCodes.Status403Forbidden;

            logger.LogWarning(
                "API request rejected: {Method} {Path}; CredentialType={CredentialType}; StatusCode={StatusCode}",
                context.Request.Method,
                context.Request.Path,
                string.IsNullOrWhiteSpace(suppliedKey) ? "None" : "ApiKey",
                statusCode);

            context.Response.StatusCode = statusCode;
            await context.Response.WriteAsJsonAsync(new ProblemDetails
            {
                Status = statusCode,
                Title = statusCode == StatusCodes.Status401Unauthorized
                    ? "A bearer token or API key is required."
                    : "The API key is invalid."
            });
            return;
        }

        var credentialType = hasValidToken ? "BearerToken" : "ApiKey";
        context.Items["CredentialType"] = credentialType;
        if (hasValidKey && !hasValidToken)
        {
            var identity = new ClaimsIdentity("ApiKey");
            identity.AddClaim(new Claim(ClaimTypes.NameIdentifier, "api-key-client"));
            context.User.AddIdentity(identity);
        }

        var startedAt = Stopwatch.GetTimestamp();
        await next(context);

        logger.LogInformation(
            "API request {Method} {Path} completed with {StatusCode} in {ElapsedMs:0.000} ms; CredentialType={CredentialType}; Subject={Subject}",
            context.Request.Method,
            context.Request.Path,
            context.Response.StatusCode,
            Stopwatch.GetElapsedTime(startedAt).TotalMilliseconds,
            credentialType,
            context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? context.User.FindFirst("sub")?.Value
                ?? "anonymous");
    }
}

public static class ApiKeyMiddlewareExtensions
{
    public static IApplicationBuilder UseApiKeyMiddleware(this IApplicationBuilder builder) =>
        builder.UseMiddleware<ApiKeyMiddleware>();
}
