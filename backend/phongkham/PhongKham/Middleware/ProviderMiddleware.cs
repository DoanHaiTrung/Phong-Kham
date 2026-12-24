namespace PhongKham.API.Middleware;

/// <summary>Exposes the download filename header to the clinic frontend.</summary>
public sealed class ProviderMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(() =>
        {
            context.Response.Headers.AccessControlExposeHeaders = "Content-Disposition";
            return Task.CompletedTask;
        });

        await next(context);
    }
}

public static class ProviderMiddlewareExtensions
{
    public static IApplicationBuilder UseProviderMiddleware(this IApplicationBuilder builder) =>
        builder.UseMiddleware<ProviderMiddleware>();
}
