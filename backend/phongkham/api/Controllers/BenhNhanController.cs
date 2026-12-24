using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Text.Unicode;

namespace PhongKham.API.Controllers;

/// <summary>Tra cứu và quản lý hồ sơ bệnh nhân.</summary>
[ApiController]
[Authorize]
[Route("api/[controller]")]
public sealed class BenhNhanController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    /// <summary>Returns a bounded page of patient records, optionally filtered by name or contact fields.</summary>
    [HttpGet("getall")]
    [ProducesResponseType(typeof(ClinicCursorPageResponse<ClinicPatientModel>), StatusCodes.Status200OK)]
    [PermissionAuthorize("Bệnh nhân")]
    public ActionResult<ClinicCursorPageResponse<ClinicPatientModel>> GetPatients(
        [FromQuery] string? cursor = null,
        [FromQuery] int pageSize = 50,
        [FromQuery] string? keyword = null)
    {
        if (pageSize is < 1 or > 100) return BadRequest(new { message = "pageSize phải từ 1 đến 100." });
        if (cursor?.Length > 30) return BadRequest(new { message = "cursor không hợp lệ." });
        if (keyword?.Length > 100) return BadRequest(new { message = "keyword không được dài quá 100 ký tự." });
        return Ok(Clinic.GetPatients(string.IsNullOrWhiteSpace(cursor) ? null : cursor, pageSize, keyword));
    }

    /// <summary>Returns the number of active patient records without loading their details.</summary>
    [HttpGet("count")]
    [ProducesResponseType(typeof(long), StatusCodes.Status200OK)]
    public ActionResult<long> GetPatientCount() => Ok(Clinic.CountPatients());

    /// <summary>Returns one patient record by its identifier.</summary>
    [HttpGet("{id}")]
    [ProducesResponseType(typeof(ClinicPatientModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [PermissionAuthorize("Bệnh nhân")]
    public ActionResult<ClinicPatientModel> GetPatient(string id)
    {
        var patient = Clinic.GetPatient(id);
        return patient is null ? NotFound() : Ok(patient);
    }

    // Lễ tân hoặc quản trị viên tạo hồ sơ.
    [HttpPost("~/api/letan/benhnhan")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Create)]
    public ActionResult CreatePatient([FromBody] SaveClinicPatientRequest request) => CreatedResponse(() => Clinic.CreatePatient(request));

    /// <summary>Nhập bệnh nhân từ CSV UTF-8 hoặc Excel .xlsx. Tất cả dòng được kiểm tra trước khi lưu.</summary>
    [HttpPost("~/api/letan/benhnhan/import")]
    [RequestSizeLimit(5_000_000)]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Create)]
    public async Task<IActionResult> ImportPatients(IFormFile? file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0 || file.Length > 5_000_000)
            return BadRequest(new { message = "Chọn tệp CSV/XLSX không rỗng, tối đa 5 MB." });

        List<string[]> rows;
        try
        {
            await using var stream = file.OpenReadStream();
            rows = Path.GetExtension(file.FileName).Equals(".xlsx", StringComparison.OrdinalIgnoreCase)
                ? ReadWorkbook(stream)
                : Path.GetExtension(file.FileName).Equals(".csv", StringComparison.OrdinalIgnoreCase)
                    ? ParseCsv(await new StreamReader(stream, Encoding.UTF8, true).ReadToEndAsync(cancellationToken))
                    : throw new InvalidDataException("Chỉ hỗ trợ CSV hoặc XLSX.");
        }
        catch (Exception ex) when (ex is InvalidDataException or FormatException or OpenXmlPackageException)
        {
            return BadRequest(new { message = ex.Message });
        }

        if (rows.Count < 2 || rows.Count > 501)
            return BadRequest(new { message = "Tệp cần có dòng tiêu đề và tối đa 500 bệnh nhân." });

        var headers = rows[0].Select(NormalizeHeader).ToArray();
        var required = new[] { "hoten", "ngaysinh", "gioitinh", "sodienthoai", "email", "diachi", "tiensu", "diung" };
        if (required.Any(h => !headers.Contains(h)))
            return BadRequest(new { message = "Thiếu cột. Dùng tiêu đề: HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng." });

        var index = required.ToDictionary(h => h, h => Array.IndexOf(headers, h));
        var patients = new List<SaveClinicPatientRequest>();
        var errors = new List<string>();
        for (var rowNumber = 1; rowNumber < rows.Count; rowNumber++)
        {
            var row = rows[rowNumber];
            string Get(string key) => index[key] < row.Length ? row[index[key]].Trim() : "";
            var name = Get("hoten");
            if (string.IsNullOrWhiteSpace(name)) { errors.Add($"Dòng {rowNumber + 1}: thiếu họ tên."); continue; }
            DateTime? birthDate = null;
            var dateText = Get("ngaysinh");
            if (!string.IsNullOrWhiteSpace(dateText))
            {
                var parsedOk = double.TryParse(dateText, NumberStyles.Number, CultureInfo.InvariantCulture, out var excelDate)
                    && excelDate is > 0 and < 2958466;
                var parsed = parsedOk ? DateTime.FromOADate(excelDate) : DateTime.MinValue;
                if (!parsedOk && !DateTime.TryParse(dateText, CultureInfo.GetCultureInfo("vi-VN"), DateTimeStyles.None, out parsed)
                    && !DateTime.TryParse(dateText, CultureInfo.InvariantCulture, DateTimeStyles.None, out parsed))
                { errors.Add($"Dòng {rowNumber + 1}: ngày sinh không hợp lệ."); continue; }
                birthDate = parsed.Date;
            }
            var email = Get("email");
            if (email.Length > 0 && !System.Net.Mail.MailAddress.TryCreate(email, out _))
            { errors.Add($"Dòng {rowNumber + 1}: email không hợp lệ."); continue; }
            patients.Add(new SaveClinicPatientRequest { Name = name, DateOfBirth = birthDate,
                Gender = Get("gioitinh"), Phone = Get("sodienthoai"), Email = email,
                Address = Get("diachi"), History = Get("tiensu"), Allergy = Get("diung") });
        }

        foreach (var group in patients.Where(p => !string.IsNullOrWhiteSpace(p.Phone)).GroupBy(p => p.Phone, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1))
            errors.Add($"Số điện thoại bị trùng trong tệp: {group.Key}.");
        foreach (var group in patients.Where(p => !string.IsNullOrWhiteSpace(p.Email)).GroupBy(p => p.Email, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1))
            errors.Add($"Email bị trùng trong tệp: {group.Key}.");
        var existingPatients = new List<ClinicPatientModel>();
        string? cursor = null;
        while (true)
        {
            var result = Clinic.GetPatients(cursor, 100);
            existingPatients.AddRange(result.Items);
            if (!result.HasMore || string.IsNullOrWhiteSpace(result.NextCursor)) break;
            cursor = result.NextCursor;
        }
        var existingPhones = existingPatients.Where(p => !string.IsNullOrWhiteSpace(p.Phone)).Select(p => p.Phone.Trim()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var existingEmails = existingPatients.Where(p => !string.IsNullOrWhiteSpace(p.Email)).Select(p => p.Email.Trim()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var patient in patients)
        {
            if (!string.IsNullOrWhiteSpace(patient.Phone) && existingPhones.Contains(patient.Phone.Trim())) errors.Add($"Số điện thoại đã tồn tại: {patient.Phone}.");
            if (!string.IsNullOrWhiteSpace(patient.Email) && existingEmails.Contains(patient.Email.Trim())) errors.Add($"Email đã tồn tại: {patient.Email}.");
        }
        if (errors.Count > 0) return BadRequest(new { message = "Tệp chưa được nhập; hãy sửa các lỗi sau.", errors });

        Clinic.ImportPatients(patients);
        return Ok(new { imported = patients.Count });
    }

    private static string NormalizeHeader(string value) => new(value.Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark && char.IsLetterOrDigit(c))
        .Select(char.ToLowerInvariant).ToArray());

    private static List<string[]> ReadWorkbook(Stream stream)
    {
        using var document = SpreadsheetDocument.Open(stream, false);
        var workbookPart = document.WorkbookPart ?? throw new InvalidDataException("Tệp Excel không hợp lệ.");
        var workbook = workbookPart.Workbook ?? throw new InvalidDataException("Workbook Excel không hợp lệ.");
        var sheet = workbook.Sheets?.Elements<Sheet>().FirstOrDefault()
            ?? throw new InvalidDataException("Tệp Excel không có trang tính.");
        var part = workbookPart.GetPartById(sheet.Id!) as WorksheetPart
            ?? throw new InvalidDataException("Trang tính Excel không hợp lệ.");
        var shared = workbookPart.SharedStringTablePart?.SharedStringTable;
        var worksheet = part.Worksheet ?? throw new InvalidDataException("Trang tính Excel không hợp lệ.");
        return worksheet.Descendants<Row>().Select(row =>
        {
            var cells = row.Elements<Cell>().ToArray();
            if (cells.Length == 0) return Array.Empty<string>();
            var values = new string[ColumnIndex(cells[^1].CellReference?.Value ?? "A1") + 1];
            foreach (var cell in cells)
            {
                var value = cell.CellValue?.Text ?? cell.InlineString?.InnerText ?? "";
                if (cell.DataType?.Value == CellValues.SharedString && int.TryParse(value, out var i))
                    value = shared?.ElementAt(i)?.InnerText ?? "";
                values[ColumnIndex(cell.CellReference?.Value ?? "A1")] = value;
            }
            return values;
        }).ToList();
    }

    private static int ColumnIndex(string reference)
    {
        var letters = Regex.Match(reference, "^[A-Za-z]+").Value;
        var index = 0;
        foreach (var letter in letters) index = index * 26 + char.ToUpperInvariant(letter) - 'A' + 1;
        return Math.Max(0, index - 1);
    }

    private static List<string[]> ParseCsv(string text)
    {
        var rows = new List<string[]>(); var row = new List<string>(); var cell = new StringBuilder(); var quoted = false;
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (c == '"' && quoted && i + 1 < text.Length && text[i + 1] == '"') { cell.Append('"'); i++; }
            else if (c == '"') quoted = !quoted;
            else if (c == ',' && !quoted) { row.Add(cell.ToString()); cell.Clear(); }
            else if ((c == '\n' || c == '\r') && !quoted)
            {
                if (c == '\r' && i + 1 < text.Length && text[i + 1] == '\n') i++;
                row.Add(cell.ToString()); cell.Clear(); if (row.Any(v => !string.IsNullOrWhiteSpace(v))) rows.Add(row.ToArray()); row.Clear();
            }
            else cell.Append(c);
        }
        if (quoted) throw new InvalidDataException("CSV có dấu ngoặc kép chưa đóng.");
        if (cell.Length > 0 || row.Count > 0) { row.Add(cell.ToString()); rows.Add(row.ToArray()); }
        return rows;
    }

    // Cập nhật thông tin hồ sơ bệnh nhân.
    [HttpPut("~/api/letan/benhnhan/{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [Authorize(Roles = "Lễ tân,Admin")]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Edit)]
    public ActionResult UpdatePatient(string id, [FromBody] SaveClinicPatientRequest request) => UpdatedResponse(() => Clinic.UpdatePatient(id, request));

}
