using System.Net;
using System.Net.Http.Headers;
using System.Net.Mail;
using System.Text;
using System.Text.RegularExpressions;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Services;

/// <summary>Đẩy nhắc lịch đến hạn vào hàng đợi email và gửi thông báo đang chờ.</summary>
public sealed class NotificationWorker(IServiceScopeFactory scopeFactory, IHttpClientFactory httpClientFactory,
    IConfiguration configuration, ILogger<NotificationWorker> logger) : BackgroundService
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
                    var sent = notification.Channel.Equals("SMS", StringComparison.OrdinalIgnoreCase)
                        ? await SendSmsAsync(notification, stoppingToken)
                        : notification.Channel.Equals("EMAIL", StringComparison.OrdinalIgnoreCase)
                            ? await SendEmailAsync(notification.Recipient, notification.Subject, notification.Body, stoppingToken)
                            : false;
                    if (!notification.Channel.Equals("SMS", StringComparison.OrdinalIgnoreCase)
                        && !notification.Channel.Equals("EMAIL", StringComparison.OrdinalIgnoreCase))
                        logger.LogWarning("Unsupported notification channel {Channel} for notification {NotificationId}", notification.Channel, notification.Id);
                    clinic.MarkNotificationSent(notification.Id, sent);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception exception) { logger.LogError(exception, "Notification queue processing failed"); }
            try { await Task.Delay(interval, stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }

    private async Task<bool> SendSmsAsync(ClinicNotificationModel notification, CancellationToken cancellationToken)
    {
        var accountSid = configuration["Notifications:Sms:AccountSid"];
        var authToken = configuration["Notifications:Sms:AuthToken"];
        var fromNumber = configuration["Notifications:Sms:FromNumber"];
        if (string.IsNullOrWhiteSpace(accountSid) || string.IsNullOrWhiteSpace(authToken) || string.IsNullOrWhiteSpace(fromNumber))
        {
            logger.LogWarning("SMS notification {NotificationId} could not be sent because Twilio is not configured", notification.Id);
            return false;
        }

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post,
                $"https://api.twilio.com/2010-04-01/Accounts/{Uri.EscapeDataString(accountSid)}/Messages.json")
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["To"] = NormalizePhoneNumber(notification.Recipient),
                    ["From"] = fromNumber,
                    ["Body"] = notification.Body
                })
            };
            var credentials = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{accountSid}:{authToken}"));
            request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);
            using var response = await httpClientFactory.CreateClient().SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
                logger.LogWarning("Twilio returned HTTP {StatusCode} for notification {NotificationId}", (int)response.StatusCode, notification.Id);
            return response.IsSuccessStatusCode;
        }
        catch (Exception exception) when (exception is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Unable to send SMS notification {NotificationId}", notification.Id);
            return false;
        }
    }

    private string NormalizePhoneNumber(string phone)
    {
        var digits = Regex.Replace(phone, @"\D", "");
        if (phone.TrimStart().StartsWith('+')) return $"+{digits}";
        if (digits.StartsWith("00", StringComparison.Ordinal)) return $"+{digits[2..]}";

        var configuredCountryCode = configuration["Notifications:Sms:DefaultCountryCode"];
        var countryCode = Regex.Replace(string.IsNullOrWhiteSpace(configuredCountryCode) ? "+84" : configuredCountryCode, @"\D", "");
        if (digits.StartsWith(countryCode, StringComparison.Ordinal)) return $"+{digits}";
        return digits.StartsWith('0')
            ? $"+{countryCode}{digits[1..]}"
            : $"+{countryCode}{digits}";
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
        catch (Exception exception) when (exception is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Unable to send notification to {Recipient}", recipient);
            return false;
        }
    }
}
