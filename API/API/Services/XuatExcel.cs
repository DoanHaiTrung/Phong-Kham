using System.Globalization;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;

namespace PhongKham.API.Services;

/// <summary>Builds small downloadable XLSX reports without writing temporary files.</summary>
public static class XlsxExport
{
    public static byte[] Create(string sheetName, IReadOnlyList<string> headers, IEnumerable<IReadOnlyList<object?>> rows)
    {
        using var stream = new MemoryStream();
        using (var document = SpreadsheetDocument.Create(stream, SpreadsheetDocumentType.Workbook, true))
        {
            var workbookPart = document.AddWorkbookPart();
            workbookPart.Workbook = new Workbook();
            var worksheetPart = workbookPart.AddNewPart<WorksheetPart>();
            var sheetData = new SheetData();
            worksheetPart.Worksheet = new Worksheet(sheetData);

            uint rowIndex = 1;
            sheetData.Append(CreateRow(headers.Cast<object?>().ToArray(), rowIndex++));
            foreach (var values in rows)
                sheetData.Append(CreateRow(values, rowIndex++));

            var sheets = workbookPart.Workbook.AppendChild(new Sheets());
            sheets.Append(new Sheet
            {
                Id = workbookPart.GetIdOfPart(worksheetPart),
                SheetId = 1,
                Name = SanitizeSheetName(sheetName)
            });
            workbookPart.Workbook.Save();
        }
        return stream.ToArray();
    }

    private static Row CreateRow(IReadOnlyList<object?> values, uint rowIndex)
    {
        var row = new Row { RowIndex = rowIndex };
        for (var index = 0; index < values.Count; index++)
        {
            var value = values[index];
            var cell = new Cell { CellReference = string.Format(CultureInfo.InvariantCulture, "{0}{1}", ColumnName(index + 1), rowIndex) };
            if (value is null)
            {
                cell.DataType = CellValues.InlineString;
                cell.InlineString = new InlineString(new Text(string.Empty));
            }
            else if (value is byte or sbyte or short or ushort or int or uint or long or ulong or float or double or decimal)
            {
                cell.DataType = CellValues.Number;
                cell.CellValue = new CellValue(Convert.ToString(value, CultureInfo.InvariantCulture) ?? string.Empty);
            }
            else if (value is bool boolean)
            {
                cell.DataType = CellValues.Boolean;
                cell.CellValue = new CellValue(boolean ? "1" : "0");
            }
            else
            {
                cell.DataType = CellValues.InlineString;
                cell.InlineString = new InlineString(new Text(Convert.ToString(value, CultureInfo.InvariantCulture) ?? string.Empty)
                {
                    Space = SpaceProcessingModeValues.Preserve
                });
            }
            row.Append(cell);
        }
        return row;
    }

    private static string ColumnName(int number)
    {
        var result = string.Empty;
        while (number > 0)
        {
            number--;
            result = (char)('A' + number % 26) + result;
            number /= 26;
        }
        return result;
    }

    private static string SanitizeSheetName(string value)
    {
        var sanitized = string.Concat(value.Select(character => "[]:*?/\\".Contains(character) ? '_' : character));
        return string.IsNullOrWhiteSpace(sanitized) ? "Report" : sanitized[..Math.Min(sanitized.Length, 31)];
    }
}
