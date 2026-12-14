using System.Globalization;
using PhongKham.Model;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace PhongKham.API.Services;

/// <summary>Generates downloadable PDF documents for invoices and doctor revenue reports.</summary>
public static class PdfExport
{
    static PdfExport()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public static byte[] Invoice(ClinicInvoiceModel invoice)
    {
        var culture = CultureInfo.GetCultureInfo("vi-VN");
        return Document.Create(document => document.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.Margin(42);
            page.Header().Column(header =>
            {
                header.Item().Text("YUNA - HÓA ĐƠN").FontSize(20).Bold().FontColor(Colors.Blue.Darken2);
                header.Item().Text("Hóa đơn " + invoice.Code).FontSize(13).SemiBold();
            });
            page.Content().DefaultTextStyle(style => style.FontFamily("Lato")).PaddingTop(22).Column(content =>
            {
                content.Spacing(10);
                content.Item().Text("Bệnh nhân: " + invoice.PatientName);
                content.Item().Text("Mã bệnh nhân: " + invoice.PatientCode);
                content.Item().Text("Lần khám: " + invoice.EncounterCode);
                content.Item().Text("Chẩn đoán: " + invoice.Diagnosis);
                content.Item().Text("Ngày lập: " + invoice.CreatedAt.ToString("dd/MM/yyyy HH:mm", culture));
                content.Item().PaddingTop(10).Table(lines =>
                {
                    lines.ColumnsDefinition(columns =>
                    {
                        columns.RelativeColumn(4);
                        columns.RelativeColumn(1);
                        columns.RelativeColumn(2);
                        columns.RelativeColumn(2);
                    });
                    lines.Header(header =>
                    {
                        header.Cell().Background(Colors.Grey.Lighten3).Padding(6).Text("Nội dung").SemiBold();
                        header.Cell().Background(Colors.Grey.Lighten3).Padding(6).AlignRight().Text("SL").SemiBold();
                        header.Cell().Background(Colors.Grey.Lighten3).Padding(6).AlignRight().Text("Đơn giá").SemiBold();
                        header.Cell().Background(Colors.Grey.Lighten3).Padding(6).AlignRight().Text("Thành tiền").SemiBold();
                    });
                    foreach (var item in invoice.Items)
                    {
                        lines.Cell().BorderBottom(1).BorderColor(Colors.Grey.Lighten2).Padding(6).Text(item.Description);
                        lines.Cell().BorderBottom(1).BorderColor(Colors.Grey.Lighten2).Padding(6).AlignRight().Text(item.Quantity.ToString(culture));
                        lines.Cell().BorderBottom(1).BorderColor(Colors.Grey.Lighten2).Padding(6).AlignRight().Text(item.UnitPrice.ToString("N0", culture));
                        lines.Cell().BorderBottom(1).BorderColor(Colors.Grey.Lighten2).Padding(6).AlignRight().Text(item.LineTotal.ToString("N0", culture));
                    }
                });
                content.Item().PaddingTop(18).Table(table =>
                {
                    table.ColumnsDefinition(columns =>
                    {
                        columns.RelativeColumn(3);
                        columns.RelativeColumn(2);
                    });
                    table.Header(header =>
                    {
                        header.Cell().Background(Colors.Grey.Lighten3).Padding(8).Text("Khoản thu").SemiBold();
                        header.Cell().Background(Colors.Grey.Lighten3).Padding(8).AlignRight().Text("Số tiền (VND)").SemiBold();
                    });
                    AddAmountRow(table, "Phí khám", invoice.ExaminationFee, culture);
                    AddAmountRow(table, "Tiền thuốc", invoice.MedicineFee, culture);
                    AddAmountRow(table, "Dịch vụ", invoice.ServiceFee, culture);
                    table.Cell().BorderTop(1).Padding(8).Text("TỔNG CỘNG").Bold();
                    table.Cell().BorderTop(1).Padding(8).AlignRight().Text(invoice.Total.ToString("N0", culture)).Bold();
                });
                content.Item().PaddingTop(16).Text("Trạng thái: " + invoice.Status);
                content.Item().Text("Phương thức: " + invoice.PaymentMethod);
            });
                    page.Footer().AlignCenter().Text("Yuna Clinic | " + DateTimeOffset.Now.ToString("dd/MM/yyyy HH:mm", culture));
        })).GeneratePdf();
    }

    public static byte[] DoctorRevenue(IReadOnlyList<ClinicDoctorRevenueModel> rows, DateOnly from, DateOnly to)
    {
        var culture = CultureInfo.GetCultureInfo("vi-VN");
        return Document.Create(document => document.Page(page =>
        {
            page.Size(PageSizes.A4.Landscape());
            page.Margin(32);
            page.Header().Column(header =>
            {
                header.Item().Text("YUNA - DOANH THU THEO BÁC SĨ").FontSize(18).Bold();
                header.Item().Text("Từ " + from.ToString("dd/MM/yyyy", culture) + " đến " + to.ToString("dd/MM/yyyy", culture));
            });
            page.Content().DefaultTextStyle(style => style.FontFamily("Lato")).PaddingTop(18).Table(table =>
            {
                table.ColumnsDefinition(columns =>
                {
                    columns.RelativeColumn(3);
                    columns.RelativeColumn(1);
                    columns.RelativeColumn(2);
                    columns.RelativeColumn(2);
                    columns.RelativeColumn(2);
                    columns.RelativeColumn(2);
                });
                table.Header(header =>
                {
                    foreach (var label in new[] { "Bác sĩ", "Số hóa đơn", "Phí khám", "Tiền thuốc", "Dịch vụ", "Tổng doanh thu" })
                        header.Cell().Background(Colors.Grey.Lighten3).Padding(6).Text(label).SemiBold();
                });
                foreach (var row in rows)
                {
                    table.Cell().Padding(6).Text(row.Doctor);
                    table.Cell().Padding(6).Text(row.InvoiceCount.ToString(culture));
                    table.Cell().Padding(6).Text(row.ExaminationFee.ToString("N0", culture));
                    table.Cell().Padding(6).Text(row.MedicineFee.ToString("N0", culture));
                    table.Cell().Padding(6).Text(row.ServiceFee.ToString("N0", culture));
                    table.Cell().Padding(6).Text(row.Total.ToString("N0", culture));
                }
            });
            page.Footer().AlignCenter().Text("Yuna Clinic");
        })).GeneratePdf();
    }

    public static byte[] AnalysisReport(string title, DateOnly from, DateOnly to,
        IReadOnlyList<string> headers, IReadOnlyList<IReadOnlyList<string>> rows)
    {
        var culture = CultureInfo.GetCultureInfo("vi-VN");
        return Document.Create(document => document.Page(page =>
        {
            page.Size(PageSizes.A4.Landscape());
            page.Margin(32);
            page.Header().Column(header =>
            {
                header.Item().Text("YUNA - " + title.ToUpper(culture)).FontSize(18).Bold();
                header.Item().Text($"Từ {from.ToString("dd/MM/yyyy", culture)} đến {to.ToString("dd/MM/yyyy", culture)}");
            });
            page.Content().DefaultTextStyle(style => style.FontFamily("Lato")).PaddingTop(18).Table(table =>
            {
                table.ColumnsDefinition(columns =>
                {
                    for (var index = 0; index < headers.Count; index++) columns.RelativeColumn();
                });
                table.Header(header =>
                {
                    foreach (var label in headers)
                        header.Cell().Background(Colors.Grey.Lighten3).Padding(6).Text(label).SemiBold();
                });
                foreach (var row in rows)
                    foreach (var value in row)
                        table.Cell().BorderBottom(1).BorderColor(Colors.Grey.Lighten2).Padding(6).Text(value);
            });
            page.Footer().AlignCenter().Text("Yuna Clinic");
        })).GeneratePdf();
    }

    private static void AddAmountRow(TableDescriptor table, string title, decimal amount, CultureInfo culture)
    {
        table.Cell().BorderBottom(1).BorderColor(Colors.Grey.Lighten2).Padding(8).Text(title);
        table.Cell().BorderBottom(1).BorderColor(Colors.Grey.Lighten2).Padding(8).AlignRight().Text(amount.ToString("N0", culture));
    }
}
