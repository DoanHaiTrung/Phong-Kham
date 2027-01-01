using System.Globalization;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using PhongKham.Model;

namespace PhongKham.API.Services;

/// <summary>Mẫu email của phòng khám. Muốn đổi tên, màu, lời dặn thì sửa tại file này.</summary>
public static class MauEmail
{
    private const string TenPhongKham = "Phòng khám Yuna";
    private const string Mau = "#d45f3a";
    private const string LoiDan = "Vui lòng đến trước giờ hẹn 15 phút và mang theo CCCD.";

    public static string TaoHtml(ClinicNotificationModel tin)
    {
        var html = new StringBuilder();
        html.Append("<!doctype html><html lang=\"vi\"><body style=\"margin:0;padding:24px;background:#f6efec;font-family:Arial,Helvetica,sans-serif;color:#49332e\">")
            .Append("<table role=\"presentation\" align=\"center\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #ecd8cf;border-radius:12px\">")
            .Append($"<tr><td style=\"padding:18px 24px;background:{Mau};color:#ffffff;font-size:20px;font-weight:bold;border-radius:12px 12px 0 0\">{H(TenPhongKham)}</td></tr>")
            .Append("<tr><td style=\"padding:24px\">")
            .Append($"<h2 style=\"margin:0 0 16px;font-size:18px\">{H(tin.Subject)}</h2>");

        var coLich = !string.IsNullOrWhiteSpace(tin.AppointmentCode);
        if (coLich && !string.IsNullOrWhiteSpace(tin.PatientName))
            html.Append($"<p style=\"margin:0 0 12px\">Kính gửi <b>{H(tin.PatientName)}</b>,</p>");
        // Liên kết (vd đặt lại mật khẩu) được chuyển thành link bấm được.
        var noiDung = Regex.Replace(H(tin.Body), @"https?://[^\s<]+", m => $"<a href=\"{m.Value}\">{m.Value}</a>");
        html.Append($"<p style=\"margin:0 0 16px;line-height:1.5\">{noiDung}</p>");

        if (coLich)
        {
            html.Append("<table role=\"presentation\" width=\"100%\" cellpadding=\"8\" cellspacing=\"0\" style=\"border-collapse:collapse;font-size:14px\">");
            Dong(html, "Mã lịch hẹn", tin.AppointmentCode);
            if (tin.StartAt is { } gio) // CSDL lưu giờ UTC, hiển thị giờ Việt Nam.
                Dong(html, "Thời gian khám", gio.AddHours(7).ToString("HH:mm 'ngày' dd/MM/yyyy", CultureInfo.InvariantCulture));
            Dong(html, "Chuyên khoa", tin.Specialty);
            // Lịch chưa có bác sĩ thì bỏ hẳn dòng này, không ghi "Chưa phân công".
            if (!string.Equals(tin.Doctor?.Trim(), "Chưa phân công", StringComparison.OrdinalIgnoreCase))
                Dong(html, "Bác sĩ", tin.Doctor);
            Dong(html, "Dịch vụ", tin.ServiceSummary);
            html.Append("</table>")
                .Append($"<p style=\"margin:16px 0 0;line-height:1.5\">{H(LoiDan)}</p>");
        }

        html.Append("</td></tr>")
            .Append("<tr><td style=\"padding:14px 24px;border-top:1px solid #ecd8cf;font-size:12px;color:#8a746d\">Đây là email tự động, vui lòng không trả lời.</td></tr>")
            .Append("</table></body></html>");
        return html.ToString();
    }

    private static void Dong(StringBuilder html, string nhan, string? giaTri)
    {
        if (string.IsNullOrWhiteSpace(giaTri)) return;
        html.Append($"<tr><td style=\"width:38%;border-bottom:1px solid #f1ded6;color:#8a746d\">{H(nhan)}</td>")
            .Append($"<td style=\"border-bottom:1px solid #f1ded6;font-weight:bold\">{H(giaTri)}</td></tr>");
    }

    private static string H(string? text) => WebUtility.HtmlEncode(text ?? "");
}
