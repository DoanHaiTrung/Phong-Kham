using PhongKham.API;
using PhongKham.API.Services;

var builder = WebApplication.CreateBuilder(args);
builder.ThemDichVuPhongKham();
// Hàng đợi SMS/email chỉ do dịch vụ NguoiDung gửi để cấu hình ở một nơi.
builder.Services.AddHostedService<NotificationWorker>();
var app = builder.Build();
app.DungPhongKham();
app.Run();

public partial class Program { }
