using PhongKham.API;

var builder = WebApplication.CreateBuilder(args);
builder.ThemDichVuPhongKham();

var app = builder.Build();
app.DungPhongKham();
app.Run();

public partial class Program { }
