using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;

namespace PhongKham.API.Services;

public sealed record VnPayCheckout(string PaymentUrl, string TransactionReference, DateTime ExpiresAtUtc);

public sealed record VnPayCallback(
    string InvoiceId,
    string TransactionReference,
    long AmountMinorUnits,
    string ResponseCode,
    string TransactionStatus,
    string ExternalTransactionId);

/// <summary>Creates and verifies VNPay 2.1.0 payment URLs and callback signatures.</summary>
public sealed class VnPayPaymentService(IConfiguration configuration)
{
    private const string OrderInfoPrefix = "YunaInvoice:";
    private static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;

    public bool IsConfigured
    {
        get
        {
            var enabled = configuration.GetValue("Payments:VnPay:Enabled", false);
            var paymentUrl = configuration["Payments:VnPay:PaymentUrl"] ?? "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
            var sandbox = Uri.TryCreate(paymentUrl, UriKind.Absolute, out var gateway)
                && gateway.Host.Contains("sandbox", StringComparison.OrdinalIgnoreCase);
            var returnUrl = configuration["Payments:VnPay:ReturnUrl"];
            var ipnUrl = configuration["Payments:VnPay:IpnUrl"];
            var frontendUrl = FrontendReturnUrl;
            return enabled
                && !string.IsNullOrWhiteSpace(configuration["Payments:VnPay:TmnCode"])
                && !string.IsNullOrWhiteSpace(configuration["Payments:VnPay:HashSecret"])
                && IsAbsoluteHttpUrl(paymentUrl)
                && IsAbsoluteHttpUrl(returnUrl)
                && IsAbsoluteHttpUrl(ipnUrl)
                && IsAbsoluteHttpUrl(frontendUrl)
                && (sandbox || (IsHttpsUrl(returnUrl) && IsHttpsUrl(ipnUrl) && IsHttpsUrl(frontendUrl)));
        }
    }

    public string FrontendReturnUrl
        => configuration["Payments:VnPay:FrontendReturnUrl"]
            ?? "http://localhost:5500/phongkham/letan/pages/thu-phi.html";

    public VnPayCheckout CreateCheckout(string invoiceId, decimal amountVnd, string ipAddress)
    {
        if (!IsConfigured)
            throw new InvalidOperationException("Cổng VNPay chưa được cấu hình đầy đủ. Hãy kiểm tra Payments:VnPay và biến môi trường trong backend/.env.");
        if (amountVnd <= 0 || amountVnd < 5_000m)
            throw new ArgumentOutOfRangeException(nameof(amountVnd), "VNPay yêu cầu số tiền thanh toán tối thiểu 5.000 VNĐ.");

        var now = DateTimeOffset.UtcNow;
        var expiresAt = now.AddMinutes(15);
        var vietnamNow = now.ToOffset(TimeSpan.FromHours(7));
        var vietnamExpiry = expiresAt.ToOffset(TimeSpan.FromHours(7));
        var transactionReference = Guid.NewGuid().ToString("N").ToUpperInvariant();
        var amountMinorUnits = checked((long)(amountVnd * 100m));
        var parameters = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["vnp_Amount"] = amountMinorUnits.ToString(Invariant),
            ["vnp_Command"] = "pay",
            ["vnp_CreateDate"] = vietnamNow.ToString("yyyyMMddHHmmss", Invariant),
            ["vnp_CurrCode"] = "VND",
            ["vnp_ExpireDate"] = vietnamExpiry.ToString("yyyyMMddHHmmss", Invariant),
            ["vnp_IpAddr"] = string.IsNullOrWhiteSpace(ipAddress) ? "127.0.0.1" : ipAddress,
            ["vnp_Locale"] = "vn",
            ["vnp_OrderInfo"] = $"{OrderInfoPrefix}{invoiceId}",
            ["vnp_OrderType"] = configuration["Payments:VnPay:OrderType"] ?? "other",
            ["vnp_ReturnUrl"] = configuration["Payments:VnPay:ReturnUrl"]!,
            ["vnp_TmnCode"] = configuration["Payments:VnPay:TmnCode"]!,
            ["vnp_TxnRef"] = transactionReference,
            ["vnp_Version"] = "2.1.0"
        };

        var signedData = BuildQuery(parameters);
        var secureHash = Sign(signedData, configuration["Payments:VnPay:HashSecret"]!);
        var paymentUrl = configuration["Payments:VnPay:PaymentUrl"] ?? "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
        return new VnPayCheckout($"{paymentUrl}?{signedData}&vnp_SecureHash={secureHash}", transactionReference, expiresAt.UtcDateTime);
    }

    public bool TryVerifyCallback(IReadOnlyDictionary<string, string> query, out VnPayCallback? callback)
    {
        callback = null;
        if (!IsConfigured
            || !query.TryGetValue("vnp_SecureHash", out var suppliedHash)
            || string.IsNullOrWhiteSpace(suppliedHash)
            || !query.TryGetValue("vnp_TmnCode", out var tmnCode)
            || !string.Equals(tmnCode, configuration["Payments:VnPay:TmnCode"], StringComparison.Ordinal))
            return false;

        var signedParameters = new SortedDictionary<string, string>(StringComparer.Ordinal);
        foreach (var (key, value) in query)
        {
            if (!key.StartsWith("vnp_", StringComparison.Ordinal)
                || key is "vnp_SecureHash" or "vnp_SecureHashType"
                || string.IsNullOrEmpty(value))
                continue;
            signedParameters[key] = value;
        }

        var expectedHash = Sign(BuildQuery(signedParameters), configuration["Payments:VnPay:HashSecret"]!);
        var expectedBytes = Encoding.ASCII.GetBytes(expectedHash);
        var suppliedBytes = Encoding.ASCII.GetBytes(suppliedHash.ToLowerInvariant());
        if (expectedBytes.Length != suppliedBytes.Length
            || !CryptographicOperations.FixedTimeEquals(expectedBytes, suppliedBytes))
            return false;

        if (!query.TryGetValue("vnp_OrderInfo", out var orderInfo)
            || !orderInfo.StartsWith(OrderInfoPrefix, StringComparison.Ordinal)
            || orderInfo.Length <= OrderInfoPrefix.Length
            || !query.TryGetValue("vnp_TxnRef", out var transactionReference)
            || string.IsNullOrWhiteSpace(transactionReference)
            || !query.TryGetValue("vnp_Amount", out var amountText)
            || !long.TryParse(amountText, NumberStyles.None, Invariant, out var amountMinorUnits)
            || amountMinorUnits <= 0
            || !query.TryGetValue("vnp_ResponseCode", out var responseCode)
            || responseCode.Length != 2
            || !query.TryGetValue("vnp_TransactionStatus", out var transactionStatus)
            || transactionStatus.Length != 2
            || !query.TryGetValue("vnp_TransactionNo", out var externalTransactionId)
            || string.IsNullOrWhiteSpace(externalTransactionId))
            return false;

        callback = new VnPayCallback(
            orderInfo[OrderInfoPrefix.Length..],
            transactionReference,
            amountMinorUnits,
            responseCode,
            transactionStatus,
            externalTransactionId);
        return true;
    }

    private static bool IsAbsoluteHttpUrl(string? value)
        => Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp);

    private static bool IsHttpsUrl(string? value)
        => Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps;

    private static string BuildQuery(IEnumerable<KeyValuePair<string, string>> parameters)
        => string.Join("&", parameters.Select(parameter =>
            $"{WebUtility.UrlEncode(parameter.Key)}={WebUtility.UrlEncode(parameter.Value)}"));

    private static string Sign(string data, string secret)
    {
        using var hmac = new HMACSHA512(Encoding.UTF8.GetBytes(secret));
        return Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(data))).ToLowerInvariant();
    }
}
