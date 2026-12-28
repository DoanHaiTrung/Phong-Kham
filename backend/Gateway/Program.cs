using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.OpenApi.Models;
using PhongKham.Gateway;
using Microsoft.IdentityModel.Tokens;
using Ocelot.DependencyInjection;
using Ocelot.Middleware;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

builder.Configuration.AddJsonFile("ocelot.json", optional: false, reloadOnChange: true);
builder.Configuration.AddEnvironmentVariables();

// GET /configuration đọc file ocelot.{môi trường}.json trong thư mục chạy, nên tạo file này từ ocelot.json.
File.Copy(Path.Combine(AppContext.BaseDirectory, "ocelot.json"),
    Path.Combine(AppContext.BaseDirectory, $"ocelot.{builder.Environment.EnvironmentName}.json"), overwrite: true);

var jwtSecret = builder.Configuration["Jwt:Secret"];
if (string.IsNullOrWhiteSpace(jwtSecret) || Encoding.UTF8.GetByteCount(jwtSecret) < 32)
    throw new InvalidOperationException("Configure Jwt:Secret (at least 32 bytes) for the Gateway.");

var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "MedCare";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "MedCare.UI";
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer("Bearer", options => options.TokenValidationParameters = new TokenValidationParameters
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
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo { Title = "PhongKham-Gateway", Version = "1.0" });
    var bearer = new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
    };
    options.AddSecurityDefinition("Bearer", bearer);
    options.AddSecurityRequirement(new OpenApiSecurityRequirement { [bearer] = Array.Empty<string>() });
});
builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
    {
        context.ProblemDetails.Extensions["message"] = context.ProblemDetails.Detail
            ?? context.ProblemDetails.Title
            ?? "Yêu cầu chưa thể được xử lý.";
        context.ProblemDetails.Extensions["traceId"] = context.HttpContext.TraceIdentifier;
    };
});
builder.Services.AddCors(options =>
{
    var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
    options.AddPolicy("PhongKhamFrontend", policy => policy
        .WithOrigins(origins)
        .AllowAnyMethod()
        .AllowAnyHeader()
        .SetPreflightMaxAge(TimeSpan.FromMinutes(10)));
});
builder.Services.AddOcelot(builder.Configuration);
// Hiện API quản trị của Ocelot (/configuration, /outputcache) trên Swagger, chỉ Admin được gọi.
builder.Services.AddMvcCore(options => options.Conventions.Add(new OcelotAdminApiConvention()))
    .AddApiExplorer();

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
app.UseRouting();
app.UseCors("PhongKhamFrontend");
app.UseAuthentication();
app.UseAuthorization();
// Phải khai báo trước UseOcelot, vì Ocelot là middleware cuối cùng.
app.UseEndpoints(endpoints => endpoints.MapControllers());
await app.UseOcelot();
app.Run();
