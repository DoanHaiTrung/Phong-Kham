using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using PhongKham.API.Middleware;
using PhongKham.API.Services;
using PhongKham.BLL;
using PhongKham.DAL;
using PhongKham.DAL.Helper;
using Serilog;

namespace PhongKham.API;

/// <summary>Cấu hình dùng chung cho các dịch vụ API theo vai trò của hệ thống Phòng khám.</summary>
public static class ClinicApiBootstrap
{
    public static WebApplicationBuilder AddClinicApiDefaults(
        this WebApplicationBuilder builder,
        string apiTitle,
        bool includeNotificationWorker = false)
    {
        Log.Logger = new LoggerConfiguration()
            .MinimumLevel.Information()
            .WriteTo.Console()
            .WriteTo.File("Logs/log-.txt", rollingInterval: RollingInterval.Day)
            .CreateLogger();

        builder.Host.UseSerilog();

        var redisConnection = builder.Configuration["Redis:ConnectionString"];
        if (string.IsNullOrWhiteSpace(redisConnection))
            builder.Services.AddDistributedMemoryCache();
        else
            builder.Services.AddStackExchangeRedisCache(options =>
            {
                options.Configuration = redisConnection;
                options.InstanceName = "MedCare:";
            });

        builder.Services.AddMemoryCache();
        builder.Services.AddResponseCompression(options => options.EnableForHttps = true);
        builder.Services.AddCors(options =>
        {
            var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
            options.AddPolicy("PhongKhamFrontend", policy => policy
                .WithOrigins(origins)
                .AllowAnyMethod()
                .AllowAnyHeader()
                .SetPreflightMaxAge(TimeSpan.FromMinutes(10)));
        });

        builder.Services.AddTransient<IDatabaseHelper, DatabaseHelper>();
        builder.Services.AddTransient<IClinicRepository, ClinicRepository>();
        builder.Services.AddTransient<IClinicBusiness, ClinicBusiness>();

        var jwtSecret = builder.Configuration["Jwt:Secret"];
        if (string.IsNullOrWhiteSpace(jwtSecret) || Encoding.UTF8.GetByteCount(jwtSecret) < 32)
            throw new InvalidOperationException("Configure Jwt:Secret (at least 32 bytes) with User Secrets or an environment variable.");

        var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "MedCare";
        var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "MedCare.UI";
        builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options => options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
                ValidateIssuer = true,
                ValidIssuer = jwtIssuer,
                ValidateAudience = true,
                ValidAudience = jwtAudience,
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromMinutes(1)
            });

        builder.Services.AddAuthorization();
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy("auth", context => RateLimitPartition.GetFixedWindowLimiter(
                context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 10,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                    AutoReplenishment = true
                }));
        });

        builder.Services.AddScoped<AuditLogActionFilter>();
        builder.Services.AddControllers(options => options.Filters.AddService<AuditLogActionFilter>());
        builder.Services.AddHealthChecks();
        if (includeNotificationWorker)
            builder.Services.AddHostedService<NotificationWorker>();

        builder.Services.AddExceptionHandler<ClinicExceptionHandler>();
        builder.Services.AddProblemDetails();
        builder.Services.AddEndpointsApiExplorer();
        builder.Services.AddSwaggerGen(options =>
        {
            options.SwaggerDoc("v1", new OpenApiInfo { Title = apiTitle, Version = "v1" });
            options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
            {
                Description = "JWT Authorization header using the Bearer scheme. Example: 'Bearer {token}'",
                Name = "Authorization",
                In = ParameterLocation.Header,
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                BearerFormat = "JWT"
            });
            options.AddSecurityRequirement(new OpenApiSecurityRequirement
            {
                {
                    new OpenApiSecurityScheme
                    {
                        Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
                    },
                    Array.Empty<string>()
                }
            });
        });

        return builder;
    }

    public static WebApplication UseClinicApiPipeline(this WebApplication app)
    {
        app.UseExceptionHandler();
        app.UseStatusCodePages(async statusCodeContext =>
        {
            var response = statusCodeContext.HttpContext.Response;
            var message = response.StatusCode switch
            {
                StatusCodes.Status400BadRequest => "Dữ liệu gửi lên không hợp lệ.",
                StatusCodes.Status401Unauthorized => "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
                StatusCodes.Status403Forbidden => "Bạn không có quyền thực hiện thao tác này.",
                StatusCodes.Status404NotFound => "Không tìm thấy API hoặc dữ liệu được yêu cầu.",
                StatusCodes.Status405MethodNotAllowed => "Phương thức gọi API không được hỗ trợ.",
                _ => "Yêu cầu chưa thể được xử lý. Vui lòng thử lại."
            };
            await response.WriteAsJsonAsync(new { success = false, message }, statusCodeContext.HttpContext.RequestAborted);
        });
        app.UseResponseCompression();
        app.Use(async (context, next) =>
        {
            context.Response.Headers["X-Content-Type-Options"] = "nosniff";
            context.Response.Headers["X-Frame-Options"] = "DENY";
            context.Response.Headers["Referrer-Policy"] = "no-referrer";
            var swaggerPage = context.Request.Path.StartsWithSegments("/swagger", StringComparison.OrdinalIgnoreCase);
            context.Response.Headers["Content-Security-Policy"] = swaggerPage
                ? "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'"
                : "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'";
            await next();
        });

        if (!app.Environment.IsDevelopment())
        {
            app.UseHsts();
            app.UseHttpsRedirection();
        }

        var swaggerEnabled = app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("Swagger:Enabled");
        if (swaggerEnabled && !app.Environment.IsDevelopment())
        {
            if (string.IsNullOrWhiteSpace(app.Configuration["Swagger:Username"])
                || string.IsNullOrWhiteSpace(app.Configuration["Swagger:Password"]))
                throw new InvalidOperationException("Production Swagger requires Swagger:Username and Swagger:Password when enabled.");

            app.UseWhen(context => context.Request.Path.StartsWithSegments("/swagger"), branch =>
                branch.Use(async (context, next) =>
                {
                    var authorized = false;
                    var authorization = context.Request.Headers.Authorization.ToString();
                    if (authorization.StartsWith("Basic ", StringComparison.OrdinalIgnoreCase))
                    {
                        try
                        {
                            var decoded = Encoding.UTF8.GetString(Convert.FromBase64String(authorization[6..]));
                            var separator = decoded.IndexOf(':');
                            if (separator >= 0)
                            {
                                var userBytes = Encoding.UTF8.GetBytes(decoded[..separator]);
                                var passwordBytes = Encoding.UTF8.GetBytes(decoded[(separator + 1)..]);
                                var expectedUser = Encoding.UTF8.GetBytes(app.Configuration["Swagger:Username"]!);
                                var expectedPassword = Encoding.UTF8.GetBytes(app.Configuration["Swagger:Password"]!);
                                authorized = userBytes.Length == expectedUser.Length && passwordBytes.Length == expectedPassword.Length
                                    && CryptographicOperations.FixedTimeEquals(userBytes, expectedUser)
                                    && CryptographicOperations.FixedTimeEquals(passwordBytes, expectedPassword);
                            }
                        }
                        catch (FormatException) { }
                    }

                    if (!authorized)
                    {
                        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        context.Response.Headers.WWWAuthenticate = "Basic realm=\"PhongKham Swagger\", charset=\"UTF-8\"";
                        context.Response.Headers.CacheControl = "no-store";
                        return;
                    }
                    await next();
                }));
        }

        if (swaggerEnabled)
        {
            app.UseSwagger();
            app.UseSwaggerUI();
        }

        app.UseRouting();
        app.UseCors("PhongKhamFrontend");
        app.UseProviderMiddleware();
        app.UseRateLimiter();
        app.UseAuthentication();
        app.UseApiKeyMiddleware();
        app.UseAuthorization();
        app.MapControllers();
        app.MapHealthChecks("/health");

        return app;
    }
}
