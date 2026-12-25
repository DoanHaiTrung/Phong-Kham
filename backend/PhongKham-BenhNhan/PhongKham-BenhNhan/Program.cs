using PhongKham.API;

var builder = WebApplication.CreateBuilder(args);
builder.AddClinicApiDefaults("Yuna BenhNhan API");

var app = builder.Build();
app.UseClinicApiPipeline();
app.Run();

public partial class Program { }
