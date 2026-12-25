using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using PhongKham.Gateway.Helpers;
using PhongKham.Gateway.Models;

namespace PhongKham.Gateway;

// Theo mau cua thay: Gateway tu xu ly dang nhap va cap JWT, cac request khac chuyen tiep cho Ocelot.
public sealed class JwtMiddleware(RequestDelegate next, IOptions<AppSettings> appSettings,
    IConfiguration configuration, ILogger<JwtMiddleware> logger)
{
    // "/Yuna/login": frontend dang dung. "/api/login": goi giong bai mau (form Taikhoan, Matkhau).
    private static readonly string[] LoginPaths = ["/Yuna/login", "/api/login"];
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly AppSettings _appSettings = appSettings.Value;
    private readonly PhongKhamContext _db = new(configuration);

    // Gioi han 10 lan dang nhap moi phut cho moi dia chi IP.
    private readonly PartitionedRateLimiter<string> _limiter = PartitionedRateLimiter.Create<string, string>(ip =>
        RateLimitPartition.GetFixedWindowLimiter(ip, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 10,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0
        }));

    public async Task Invoke(HttpContext context)
    {
        var path = (context.Request.Path.Value ?? "").TrimEnd('/');
        if (!LoginPaths.Contains(path, StringComparer.OrdinalIgnoreCase))
        {
            await next(context);
            return;
        }
        if (!HttpMethods.IsPost(context.Request.Method))
        {
            await WriteError(context, StatusCodes.Status405MethodNotAllowed, "Chỉ hỗ trợ POST.");
            return;
        }

        using var lease = _limiter.AttemptAcquire(context.Connection.RemoteIpAddress?.ToString() ?? "unknown");
        if (!lease.IsAcquired)
        {
            await WriteError(context, StatusCodes.Status429TooManyRequests, "Đăng nhập quá nhiều lần, vui lòng thử lại sau.");
            return;
        }
        await GenerateToken(context);
    }

    private async Task GenerateToken(HttpContext context)
    {
        var model = await ReadLogin(context);
        if (model is null || string.IsNullOrWhiteSpace(model.Username) || string.IsNullOrEmpty(model.Password) || model.Username.Length > 50)
        {
            await WriteError(context, StatusCodes.Status400BadRequest, "Vui lòng nhập tên đăng nhập và mật khẩu.");
            return;
        }

        TaiKhoan? user;
        try
        {
            user = await _db.TimTaiKhoanAsync(model.Username.Trim());
            if (user is null || !PasswordHelper.Verify(model.Password, user.PasswordHash))
            {
                await WriteError(context, StatusCodes.Status401Unauthorized, "Tên đăng nhập hoặc mật khẩu không chính xác.");
                return;
            }
            if (!PasswordHelper.IsHashed(user.PasswordHash))
                await _db.CapNhatMatKhauHashAsync(user.AccountId, PasswordHelper.Hash(model.Password));
        }
        catch (System.Data.SqlClient.SqlException exception)
        {
            logger.LogError(exception, "Loi CSDL khi dang nhap");
            await WriteError(context, StatusCodes.Status500InternalServerError, "Không kết nối được cơ sở dữ liệu.");
            return;
        }

        var expiresAt = DateTimeOffset.UtcNow.AddMinutes(60);
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.AccountId),
            new Claim(ClaimTypes.Name, user.Username),
            new Claim("display_name", user.DisplayName),
            new Claim(ClaimTypes.Role, user.Role),
            new Claim("patient_id", user.PatientId)
        };
        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_appSettings.Secret)), SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(_appSettings.Issuer, _appSettings.Audience, claims,
            expires: expiresAt.UtcDateTime, signingCredentials: credentials);

        context.Response.Headers.CacheControl = "no-store";
        await context.Response.WriteAsJsonAsync(new
        {
            user.AccountId,
            user.Username,
            user.DisplayName,
            user.Role,
            AccessToken = new JwtSecurityTokenHandler().WriteToken(token),
            ExpiresAt = expiresAt
        });
    }

    // Nhan JSON (frontend hien tai) hoac form (nhu mau).
    private static async Task<LoginModel?> ReadLogin(HttpContext context)
    {
        try
        {
            if (context.Request.HasFormContentType)
            {
                var form = await context.Request.ReadFormAsync();
                string Field(string name, string sampleName) => form.ContainsKey(name) ? form[name].ToString() : form[sampleName].ToString();
                return new LoginModel { Username = Field("username", "Taikhoan"), Password = Field("password", "Matkhau") };
            }
            return await JsonSerializer.DeserializeAsync<LoginModel>(context.Request.Body, JsonOptions, context.RequestAborted);
        }
        catch (Exception exception) when (exception is JsonException or InvalidDataException)
        {
            return null;
        }
    }

    private static Task WriteError(HttpContext context, int status, string message)
    {
        context.Response.StatusCode = status;
        return context.Response.WriteAsJsonAsync(new { message });
    }
}
