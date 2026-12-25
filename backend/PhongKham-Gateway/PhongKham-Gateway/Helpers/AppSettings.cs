using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;

namespace PhongKham.Gateway.Helpers;

public sealed class AppSettings
{
    public string Secret { get; set; } = "";
    public string Issuer { get; set; } = "MedCare";
    public string Audience { get; set; } = "MedCare.UI";

    public static TokenValidationParameters CreateTokenValidationParameters(IConfiguration configuration)
    {
        var secret = configuration["Jwt:Secret"];
        if (string.IsNullOrWhiteSpace(secret) || Encoding.UTF8.GetByteCount(secret) < 32)
            throw new InvalidOperationException("Configure Jwt:Secret with at least 32 bytes for the Gateway.");

        return new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)),
            ValidateIssuer = true,
            ValidIssuer = configuration["Jwt:Issuer"] ?? "MedCare",
            ValidateAudience = true,
            ValidAudience = configuration["Jwt:Audience"] ?? "MedCare.UI",
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1)
        };
    }
}
