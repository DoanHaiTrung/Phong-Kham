using PhongKham.API;
using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.DAL.Helper;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class DichVuController(IDatabaseHelper database) : ControllerBase
{
    [HttpGet("dichvu/getall")]
    [ThongDiep("Tải danh sách dịch vụ thành công.")]
    public ActionResult GetServices()
    {
        try
        {
            return Read("sp_DichVu_DanhSach");
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách dịch vụ.");
        }
    }

    [HttpGet("dichvu/{MaDichVu}")]
    [ThongDiep("Tải dịch vụ thành công.")]
    public ActionResult GetService([FromRoute(Name = "MaDichVu")] string id)
    {
        try
        {
            return Read("sp_DichVu_ChiTiet", "@MaDichVu", id);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin dịch vụ.");
        }
    }

    [HttpPost("dichvu")]
    [ThongDiep("Đã thêm dịch vụ.")]
    [PermissionAuthorize("Danh mục dịch vụ & bảng giá", PermissionAction.Create, Roles = "Admin")]
    public ActionResult CreateService([FromBody] SaveServiceRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.Name) || request.Price < 0)
                return BadRequest(new { message = "Tên dịch vụ và giá hợp lệ là bắt buộc." });
            Execute("sp_DichVu_Them", "@TenDichVu", request.Name.Trim(), "@NhomDichVu", request.Group,
                "@DonGia", request.Price, "@ChuyenKhoa", request.Specialty?.Trim());
            return StatusCode(201, new { message = "Đã thêm dịch vụ." });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thêm dịch vụ.");
        }
    }

    [HttpPut("dichvu/{MaDichVu}")]
    [ThongDiep("Đã cập nhật dịch vụ.")]
    [PermissionAuthorize("Danh mục dịch vụ & bảng giá", PermissionAction.Edit, Roles = "Admin")]
    public ActionResult UpdateService([FromRoute(Name = "MaDichVu")] string id, [FromBody] SaveServiceRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.Name) || request.Price < 0)
                return BadRequest(new { message = "Tên dịch vụ và giá hợp lệ là bắt buộc." });
            Execute("sp_DichVu_Sua", "@MaDichVu", id, "@TenDichVu", request.Name.Trim(),
                "@NhomDichVu", request.Group, "@DonGia", request.Price, "@DangHoatDong", request.IsActive,
                "@ChuyenKhoa", request.Specialty?.Trim());
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật dịch vụ.");
        }
    }

    [HttpDelete("dichvu/{MaDichVu}")]
    [ThongDiep("Đã xóa dịch vụ.")]
    [PermissionAuthorize("Danh mục dịch vụ & bảng giá", PermissionAction.Delete, Roles = "Admin")]
    public ActionResult DeleteService([FromRoute(Name = "MaDichVu")] string id)
    {
        try
        {
            Execute("sp_DichVu_Xoa", "@MaDichVu", id);
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xóa dịch vụ.");
        }
    }

    [HttpGet("chuyenkhoa/getall")]
    [ThongDiep("Tải danh sách chuyên khoa thành công.")]
    public ActionResult GetSpecialties()
    {
        try
        {
            return Read("sp_ChuyenKhoa_DanhSach");
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách chuyên khoa.");
        }
    }

    private ActionResult Read(string procedure, params object?[] args)
    {
        var error = "";
        var table = database.ExecuteSProcedureReturnDataTable(out error, procedure, args);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        var rows = table.Rows.Cast<DataRow>().Select(row =>
            table.Columns.Cast<DataColumn>().ToDictionary(column => column.ColumnName,
                column => row.IsNull(column) ? null : row[column]));
        return Ok(rows);
    }

    private void Execute(string procedure, params object?[] args)
    {
        var error = database.ExecuteSProcedureWithTransaction(procedure, args);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
    }

    public sealed class SaveServiceRequest
    {
        [System.Text.Json.Serialization.JsonPropertyName("TenDichVu"), PhongKham.Model.TenCu("name")] public string Name { get; set; } = "";
        [System.Text.Json.Serialization.JsonPropertyName("NhomDichVu"), PhongKham.Model.TenCu("group")] public string? Group { get; set; }
        [System.Text.Json.Serialization.JsonPropertyName("DonGia"), PhongKham.Model.TenCu("price")] public decimal Price { get; set; }
        [System.Text.Json.Serialization.JsonPropertyName("DangHoatDong"), PhongKham.Model.TenCu("isActive")] public bool IsActive { get; set; } = true;
        // Bỏ trống ("") là dịch vụ dùng chung cho mọi khoa.
        [System.Text.Json.Serialization.JsonPropertyName("ChuyenKhoa"), PhongKham.Model.TenCu("specialty")] public string? Specialty { get; set; }
    }
}
