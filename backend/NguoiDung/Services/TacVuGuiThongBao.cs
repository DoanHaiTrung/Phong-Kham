using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Options;
using PhongKham.BLL;

namespace PhongKham.API.Services;

/// <summary>Đẩy nhắc lịch đến hạn vào hàng đợi email và gửi thông báo đang chờ.</summary>
public sealed class NotificationWorker(IServiceScopeFactory scopeFactory, IConfiguration configuration, ILogger<NotificationWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var interval = TimeSpan.FromSeconds(Math.Clamp(configuration.GetValue("Notifications:PollSeconds", 20), 5, 300));
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var clinic = scope.ServiceProvider.GetRequiredService<IClinicBusiness>();
                clinic.DispatchDueReminders();
                foreach (var notification in clinic.GetPendingNotifications())
                {
                    stoppingToken.ThrowIfCancellationRequested();
                    var sent = await SendEmailAsync(notification.Recipient, notification.Subject, notification.Body, stoppingToken);
                    clinic.MarkNotificationSent(notification.Id, sent);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception exception) { logger.LogError(exception, "Notification queue processing failed"); }
            try { await Task.Delay(interval, stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }

    private async Task<bool> SendEmailAsync(string recipient, string subject, string body, CancellationToken cancellationToken)
    {
        try
        {
            using var client = new SmtpClient(configuration["Notifications:SmtpHost"] ?? "localhost",
                configuration.GetValue("Notifications:SmtpPort", 1025))
            {
                EnableSsl = configuration.GetValue("Notifications:EnableSsl", false),
                Credentials = string.IsNullOrWhiteSpace(configuration["Notifications:SmtpUsername"])
                    ? CredentialCache.DefaultNetworkCredentials
                    : new NetworkCredential(configuration["Notifications:SmtpUsername"], configuration["Notifications:SmtpPassword"])
            };
            using var message = new MailMessage(configuration["Notifications:From"] ?? "no-reply@medcare.local", recipient, subject, body);
            await client.SendMailAsync(message, cancellationToken);
            return true;
        }
        catch (Exception exception) when (exception is SmtpException or InvalidOperationException)
        {
            logger.LogWarning(exception, "Unable to send notification to {Recipient}", recipient);
            return false;
        }
    }
}
