using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.DAL.Helper;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class DanhMucController(IDatabaseHelper database) : ControllerBase
{
    [HttpGet("dichvu/getall")]
    public ActionResult GetServices() => Read("sp_DichVu_DanhSach");

    [HttpGet("dichvu/{id}")]
    public ActionResult GetService(string id) => Read("sp_DichVu_ChiTiet", "@MaDichVu", id);

    [HttpPost("quantri/dichvu")]
    [Authorize(Roles = "Admin")]
    public ActionResult CreateService([FromBody] SaveServiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Price < 0)
            return BadRequest(new { message = "Tên dịch vụ và giá hợp lệ là bắt buộc." });
        Execute("sp_DichVu_Them", "@TenDichVu", request.Name.Trim(), "@NhomDichVu", request.Group,
            "@DonGia", request.Price);
        return StatusCode(201, new { message = "Đã thêm dịch vụ." });
    }

    [HttpPut("quantri/dichvu/{id}")]
    [Authorize(Roles = "Admin")]
    public ActionResult UpdateService(string id, [FromBody] SaveServiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Price < 0)
            return BadRequest(new { message = "Tên dịch vụ và giá hợp lệ là bắt buộc." });
        Execute("sp_DichVu_Sua", "@MaDichVu", id, "@TenDichVu", request.Name.Trim(),
            "@NhomDichVu", request.Group, "@DonGia", request.Price, "@DangHoatDong", request.IsActive);
        return NoContent();
    }

    [HttpDelete("quantri/dichvu/{id}")]
    [Authorize(Roles = "Admin")]
    public ActionResult DeleteService(string id)
    {
        Execute("sp_DichVu_Xoa", "@MaDichVu", id);
        return NoContent();
    }

    [HttpGet("chuyenkhoa/getall")]
    public ActionResult GetSpecialties() => Read("sp_ChuyenKhoa_DanhSach");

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
