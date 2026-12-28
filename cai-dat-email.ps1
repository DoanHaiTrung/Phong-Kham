# Cài email gửi tự động cho phòng khám. Mật khẩu chỉ lưu trên máy này (User Secrets).
param([string]$SmtpHost = "smtp.gmail.com", [int]$Port = 587, [switch]$NoSsl, [switch]$TestOnly)
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$secretId = "d789cf3e-3ed2-44e9-a45d-bb590c0d6425"

$email = (Read-Host "Địa chỉ Gmail dùng để gửi").Trim()
$secure = Read-Host "Mật khẩu ứng dụng 16 ký tự (không phải mật khẩu Gmail)" -AsSecureString
$password = (New-Object Net.NetworkCredential("", $secure)).Password -replace "\s", ""
$to = (Read-Host "Gửi thư thử tới (Enter = gửi cho chính bạn)").Trim()
if (-not $to) { $to = $email }

Write-Host "Đang gửi thư thử..."
try {
    $message = New-Object Net.Mail.MailMessage($email, $to)
    $message.Subject = "Thử gửi email - Phòng khám Yuna"
    $message.SubjectEncoding = [Text.Encoding]::UTF8
    $message.Body = "<h2 style='color:#d45f3a'>Phòng khám Yuna</h2><p>Cấu hình email đã hoạt động.</p>"
    $message.BodyEncoding = [Text.Encoding]::UTF8
    $message.IsBodyHtml = $true
    $client = New-Object Net.Mail.SmtpClient($SmtpHost, $Port)
    $client.EnableSsl = -not $NoSsl
    $client.Credentials = New-Object Net.NetworkCredential($email, $password)
    $client.Send($message)
} catch {
    Write-Host "Gửi KHÔNG được: $($_.Exception.GetBaseException().Message)" -ForegroundColor Red
    Write-Host "Kiểm tra: đã bật xác minh 2 bước, đã dùng mật khẩu ứng dụng, máy có mạng."
    Write-Host "Chưa lưu cấu hình nào."
    exit 1
}
Write-Host "Đã gửi thư thử tới $to." -ForegroundColor Green
if ($TestOnly) { exit 0 }

$settings = [ordered]@{
    "Notifications:SmtpHost" = $SmtpHost
    "Notifications:SmtpPort" = "$Port"
    "Notifications:EnableSsl" = "$(-not $NoSsl)".ToLower()
    "Notifications:SmtpUsername" = $email
    "Notifications:SmtpPassword" = $password
    "Notifications:From" = $email
}
foreach ($key in $settings.Keys) {
    dotnet user-secrets set $key $settings[$key] --id $secretId | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Host "Không lưu được cấu hình (cần cài .NET SDK)." -ForegroundColor Red; exit 1 }
}
Write-Host "Đã lưu cấu hình. Hãy dừng và chạy lại các project." -ForegroundColor Green
