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

    [HttpGet("dichvu/{id}")]
    public ActionResult GetService(string id)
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

    [HttpPost("quantri/dichvu")]
    [Authorize(Roles = "Admin")]
    public ActionResult CreateService([FromBody] SaveServiceRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.Name) || request.Price < 0)
                return BadRequest(new { message = "Tên dịch vụ và giá hợp lệ là bắt buộc." });
            Execute("sp_DichVu_Them", "@TenDichVu", request.Name.Trim(), "@NhomDichVu", request.Group,
                "@DonGia", request.Price);
            return StatusCode(201, new { message = "Đã thêm dịch vụ." });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thêm dịch vụ.");
        }
    }

    [HttpPut("quantri/dichvu/{id}")]
    [Authorize(Roles = "Admin")]
    public ActionResult UpdateService(string id, [FromBody] SaveServiceRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.Name) || request.Price < 0)
                return BadRequest(new { message = "Tên dịch vụ và giá hợp lệ là bắt buộc." });
            Execute("sp_DichVu_Sua", "@MaDichVu", id, "@TenDichVu", request.Name.Trim(),
                "@NhomDichVu", request.Group, "@DonGia", request.Price, "@DangHoatDong", request.IsActive);
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật dịch vụ.");
        }
    }

    [HttpDelete("quantri/dichvu/{id}")]
    [Authorize(Roles = "Admin")]
    public ActionResult DeleteService(string id)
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
        public string Name { get; set; } = "";
        public string? Group { get; set; }
        public decimal Price { get; set; }
        public bool IsActive { get; set; } = true;
    }
}
