using PhongKham.BLL;

namespace PhongKham.API.Services;

// Cứ 6 giờ xóa cứng những mục đã ở trong thùng rác quá 30 ngày.
public sealed class DonThungRacWorker(IServiceScopeFactory scopes, ILogger<DonThungRacWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);
        using var timer = new PeriodicTimer(TimeSpan.FromHours(6));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                scope.ServiceProvider.GetRequiredService<IClinicBusiness>().PurgeTrash();
            }
            catch (Exception exception)
            {
                logger.LogWarning(exception, "Chưa dọn được thùng rác, sẽ thử lại sau.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
