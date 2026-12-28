using System.Net;
using System.Net.Http.Headers;
using System.Net.Mail;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Services;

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
                            ? await SendEmailAsync(notification, stoppingToken)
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
        // Ưu tiên điện thoại Android làm cổng SMS (ứng dụng "SMS Gateway for Android"); không cấu hình thì dùng Twilio.
        var gatewayUrl = configuration["Notifications:Sms:GatewayUrl"];
        if (!string.IsNullOrWhiteSpace(gatewayUrl)) return await SendViaPhoneAsync(gatewayUrl, notification, cancellationToken);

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
                logger.LogWarning("Twilio returned HTTP {StatusCode} for notification {NotificationId}: {Error}", (int)response.StatusCode, notification.Id,
                    await response.Content.ReadAsStringAsync(cancellationToken));
            if (response.IsSuccessStatusCode) logger.LogInformation("SMS notification {NotificationId} accepted by Twilio", notification.Id);
            return response.IsSuccessStatusCode;
        }
        catch (Exception exception) when (exception is HttpRequestException
            || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            logger.LogWarning(exception, "Unable to send SMS notification {NotificationId}", notification.Id);
            return false;
        }
    }

    private async Task<bool> SendViaPhoneAsync(string gatewayUrl, ClinicNotificationModel notification, CancellationToken cancellationToken)
    {
        try
        {
            var payload = JsonSerializer.Serialize(new
            {
                phoneNumbers = new[] { NormalizePhoneNumber(notification.Recipient) },
                textMessage = new { text = notification.Body }
            });
            using var request = new HttpRequestMessage(HttpMethod.Post, gatewayUrl)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            };
            var credentials = Convert.ToBase64String(Encoding.UTF8.GetBytes(
                $"{configuration["Notifications:Sms:GatewayUsername"]}:{configuration["Notifications:Sms:GatewayPassword"]}"));
            request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);
            using var response = await httpClientFactory.CreateClient().SendAsync(request, cancellationToken);
            if (response.IsSuccessStatusCode) logger.LogInformation("SMS notification {NotificationId} accepted by phone gateway", notification.Id);
            else logger.LogWarning("Phone SMS gateway returned HTTP {StatusCode} for notification {NotificationId}", (int)response.StatusCode, notification.Id);
            return response.IsSuccessStatusCode;
        }
        catch (Exception exception) when (exception is HttpRequestException or UriFormatException or InvalidOperationException
            || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            logger.LogWarning(exception, "Unable to reach phone SMS gateway for notification {NotificationId}", notification.Id);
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

    private async Task<bool> SendEmailAsync(ClinicNotificationModel notification, CancellationToken cancellationToken)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(notification.Recipient)
                || !MailAddress.TryCreate(notification.Recipient, out _))
            {
                logger.LogWarning("Email notification {NotificationId} has an invalid recipient", notification.Id);
                return false;
            }

            using var client = new SmtpClient(configuration["Notifications:SmtpHost"] ?? "localhost",
                configuration.GetValue("Notifications:SmtpPort", 1025))
            {
                Timeout = configuration.GetValue("Notifications:SmtpTimeoutMilliseconds", 30000),
                EnableSsl = configuration.GetValue("Notifications:EnableSsl", false),
                Credentials = string.IsNullOrWhiteSpace(configuration["Notifications:SmtpUsername"])
                    ? CredentialCache.DefaultNetworkCredentials
                    : new NetworkCredential(configuration["Notifications:SmtpUsername"], configuration["Notifications:SmtpPassword"])
            };
            using var message = new MailMessage(new MailAddress(string.IsNullOrWhiteSpace(configuration["Notifications:From"])
                ? (string.IsNullOrWhiteSpace(configuration["Notifications:SmtpUsername"]) ? "no-reply@medcare.local" : configuration["Notifications:SmtpUsername"]!)
                : configuration["Notifications:From"]!, "Phòng khám Yuna", Encoding.UTF8), new MailAddress(notification.Recipient))
            { Subject = notification.Subject, Body = MauEmail.TaoHtml(notification) };
            message.IsBodyHtml = true;
            message.SubjectEncoding = Encoding.UTF8;
            message.BodyEncoding = Encoding.UTF8;
            await client.SendMailAsync(message, cancellationToken);
            logger.LogInformation("Email notification sent to {Recipient}", notification.Recipient);
            return true;
        }
        catch (Exception exception) when (exception is SmtpException
            or InvalidOperationException
            or FormatException
            or TimeoutException)
        {
            logger.LogWarning(exception, "Unable to send notification to {Recipient}", notification.Recipient);
            return false;
        }
    }
}
