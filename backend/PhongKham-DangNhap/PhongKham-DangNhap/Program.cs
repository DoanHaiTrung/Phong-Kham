using PhongKham.API;

var builder = WebApplication.CreateBuilder(args);
builder.AddClinicApiDefaults("Yuna Authentication API");

var app = builder.Build();
app.UseClinicApiPipeline();
app.Run();

public partial class Program { }
