using System.Globalization;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;

namespace PhongKham.API;

internal static class ReportSpreadsheetBuilder
{
    public static byte[] Create(string title, IReadOnlyList<string> headers, IEnumerable<IReadOnlyList<string>> rows)
    {
        using var stream = new MemoryStream();
        using (var document = SpreadsheetDocument.Create(stream, SpreadsheetDocumentType.Workbook, true))
        {
            var workbookPart = document.AddWorkbookPart();
            workbookPart.Workbook = new Workbook();
            var worksheetPart = workbookPart.AddNewPart<WorksheetPart>();
            var data = new SheetData();
            var header = new Row { RowIndex = 1 };
            header.Append(headers.Select(CreateCell));
            data.Append(header);

            uint rowIndex = 2;
            foreach (var values in rows)
            {
                var row = new Row { RowIndex = rowIndex++ };
                row.Append(values.Select(CreateCell));
                data.Append(row);
            }

            worksheetPart.Worksheet = new Worksheet(data);
            worksheetPart.Worksheet.Save();
            var sheets = workbookPart.Workbook.AppendChild(new Sheets());
            sheets.Append(new Sheet
            {
                Id = workbookPart.GetIdOfPart(worksheetPart),
                SheetId = 1,
                Name = string.IsNullOrWhiteSpace(title) ? "Report" : title[..Math.Min(title.Length, 31)]
            });
            workbookPart.Workbook.Save();
        }
        return stream.ToArray();
    }

    private static Cell CreateCell(string value)
        => new(new InlineString(new Text(value ?? "") { Space = SpaceProcessingModeValues.Preserve }))
        {
            DataType = CellValues.InlineString
        };

    public static string Number(decimal value) => value.ToString(CultureInfo.InvariantCulture);
    public static string Number(long value) => value.ToString(CultureInfo.InvariantCulture);
}
