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

[ApiController]
[Authorize]
[Route("api")]
public sealed class BenhNhanController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Danh sách hồ sơ chỉ dành cho nhân viên được phân quyền.
    [HttpGet("benhnhan/getall")]
    [ThongDiep("Tải danh sách bệnh nhân thành công.")]
    [PermissionAuthorize("Bệnh nhân", Roles = "Admin,Lễ tân,Bác sĩ")]
    public ActionResult<IReadOnlyList<ClinicPatientModel>> GetPatients()
    {
        try
        {
            var patients = Clinic.GetPatients(1, int.MaxValue).Items;
            HideCitizenIdsForStaff(patients);
            return Ok(patients);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách bệnh nhân.");
        }
    }

    // Trả hồ sơ theo mã bệnh nhân.
    [HttpGet("benhnhan/{MaBenhNhan}")]
    [ThongDiep("Tải bệnh nhân thành công.")]
    [PermissionAuthorize("Bệnh nhân", Roles = "Admin,Lễ tân,Bác sĩ")]
    public ActionResult<ClinicPatientModel> GetPatient([FromRoute(Name = "MaBenhNhan")] string id)
    {
        try
        {
            var patient = Clinic.GetPatient(id);
            if (patient is null) return NotFound();
            HideCitizenIdsForStaff(new[] { patient });
            return Ok(patient);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin bệnh nhân.");
        }
    }

    [HttpGet("benhnhan/{MaBenhNhan}/lichsu")]
    [ThongDiep("Tải lịch sử khám thành công.")]
    [PermissionAuthorize("Bệnh nhân", Roles = "Bác sĩ,Admin")]
    public ActionResult<IReadOnlyList<ClinicPatientHistoryModel>> GetPatientHistory([FromRoute(Name = "MaBenhNhan")] string patientId)
    {
        try
        {
            if (Clinic.GetPatient(patientId) is null) return NotFound();
            return Ok(Clinic.GetPatientHistory(patientId));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy lịch sử khám.");
        }
    }

    private void HideCitizenIdsForStaff(IEnumerable<ClinicPatientModel> patients)
    {
        if (User.IsInRole("Admin")) return;
        foreach (var patient in patients) patient.CitizenId = "";
    }

    // Lễ tân tra hồ sơ theo CCCD khi đặt lịch hộ. Dùng POST để CCCD không nằm trên URL/nhật ký.
    [HttpPost("benhnhan/tracuu")]
    [ThongDiep("Đã tra cứu bệnh nhân.")]
    [PermissionAuthorize("Bệnh nhân", Roles = "Admin,Lễ tân")]
    public ActionResult LookupPatient([FromBody] LookupClinicPatientRequest request)
    {
        try
        {
            var citizenId = request.CitizenId?.Trim() ?? "";
            if (citizenId.Length is not (9 or 12) || !citizenId.All(char.IsDigit))
                return BadRequest(new { message = "CCCD phải gồm 9 hoặc 12 chữ số." });
            var patient = Clinic.FindPatientByCitizenId(citizenId);
            return Ok(new { found = patient is not null, patient });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể tra cứu bệnh nhân.");
        }
    }

    // Lễ tân hoặc quản trị viên tạo hồ sơ.
    [HttpPost("benhnhan")]
    [ThongDiep("Đã thêm bệnh nhân.")]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Create, Roles = "Admin,Lễ tân")]
    public ActionResult CreatePatient([FromBody] SaveClinicPatientRequest request)
    {
        try
        {
            var result = Clinic.CreatePatient(request);
            if (result is null) return BadRequest(new { message = "Không thể tạo hồ sơ bệnh nhân." });
            return StatusCode(StatusCodes.Status201Created, new
            {
                message = result.AccountCreated
                    ? "Đã tạo hồ sơ và tài khoản bệnh nhân."
                    : "Đã cập nhật hồ sơ; bệnh nhân đã có tài khoản.",
                patientId = result.PatientId,
                username = result.Username,
                temporaryPassword = result.TemporaryPassword,
                accountCreated = result.AccountCreated
            });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thêm bệnh nhân.");
        }
    }

    [HttpPost("benhnhan/import")]
    [ThongDiep("Đã nhập danh sách bệnh nhân.")]
    [RequestSizeLimit(5_000_000)]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Create, Roles = "Admin")]
    public async Task<IActionResult> ImportPatients([FromForm(Name = "TepTin")] IFormFile? file, CancellationToken cancellationToken)
    {
        try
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
            var required = new[] { "cccd", "hoten", "ngaysinh", "gioitinh", "sodienthoai", "email", "diachi", "tiensu", "diung" };
            if (required.Any(h => !headers.Contains(h)))
                return BadRequest(new { message = "Thiếu cột. Dùng tiêu đề: CCCD, HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng." });

            var index = required.ToDictionary(h => h, h => Array.IndexOf(headers, h));
            var patients = new List<SaveClinicPatientRequest>();
            var errors = new List<string>();
            for (var rowNumber = 1; rowNumber < rows.Count; rowNumber++)
            {
                var row = rows[rowNumber];
                string Get(string key) => index[key] < row.Length ? row[index[key]].Trim() : "";
                string GetOptional(string key)
                {
                    var column = Array.IndexOf(headers, key);
                    return column >= 0 && column < row.Length ? row[column].Trim() : "";
                }
                var name = Get("hoten");
                if (string.IsNullOrWhiteSpace(name)) { errors.Add($"Dòng {rowNumber + 1}: thiếu họ tên."); continue; }
                var citizenId = Get("cccd");
                if (citizenId.Length is not (9 or 12) || !citizenId.All(char.IsDigit))
                { errors.Add($"Dòng {rowNumber + 1}: CCCD phải gồm 9 hoặc 12 chữ số."); continue; }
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
                patients.Add(new SaveClinicPatientRequest { Name = name, CitizenId = citizenId, DateOfBirth = birthDate,
                    Gender = Get("gioitinh"), Phone = Get("sodienthoai"), Email = email,
                    EmergencyContactName = GetOptional("lienhekhancaphoten"),
                    EmergencyContactPhone = GetOptional("lienhekhancapsodienthoai"),
                    Address = Get("diachi"), History = Get("tiensu"), Allergy = Get("diung") });
            }

            foreach (var group in patients.Where(p => !string.IsNullOrWhiteSpace(p.Phone)).GroupBy(p => p.Phone, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1))
                errors.Add($"Số điện thoại bị trùng trong tệp: {group.Key}.");
            foreach (var group in patients.Where(p => !string.IsNullOrWhiteSpace(p.Email)).GroupBy(p => p.Email, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1))
                errors.Add($"Email bị trùng trong tệp: {group.Key}.");
            var existingPatients = new List<ClinicPatientModel>();
            for (var page = 1; ; page++)
            {
                var result = Clinic.GetPatients(page, 200);
                existingPatients.AddRange(result.Items);
                if (existingPatients.Count >= result.TotalItems || result.Items.Count == 0) break;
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
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể nhập danh sách bệnh nhân.");
        }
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
    [HttpPut("benhnhan/{MaBenhNhan}")]
    [ThongDiep("Đã cập nhật bệnh nhân.")]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Edit, Roles = "Lễ tân,Admin")]
    public ActionResult UpdatePatient([FromRoute(Name = "MaBenhNhan")] string id, [FromBody] SaveClinicPatientRequest request)
    {
        try
        {
            return UpdatedResponse(() => Clinic.UpdatePatient(id, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật bệnh nhân.");
        }
    }

    // Cung cấp route CRUD tương thích cho quản trị viên.

    // Cập nhật hồ sơ qua khu vực quản trị.

    // Xóa mềm hồ sơ qua khu vực quản trị.
    [HttpDelete("benhnhan/{MaBenhNhan}")]
    [ThongDiep("Đã xóa bệnh nhân.")]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Delete, Roles = "Admin")]
    public ActionResult AdminDeletePatient([FromRoute(Name = "MaBenhNhan")] string id)
    {
        try
        {
            return DeletedResponse(() => Clinic.DeletePatient(id));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xóa bệnh nhân.");
        }
    }
}
