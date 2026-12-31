using System.Linq;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using System;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class QuanTriController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Liệt kê tài khoản cho màn hình quản trị.
    [HttpGet("quyen/taikhoan/getall")]
    [ThongDiep("Tải phân quyền thành công.")]
    [PermissionAuthorize("Tài khoản & phân quyền")]
    public ActionResult<IReadOnlyList<ClinicAccountModel>> GetPermissionAccounts()
    {
        try
        {
            return Ok(Clinic.GetPermissionAccounts());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách tài khoản phân quyền.");
        }
    }

    [HttpGet("nhansu/getall")]
    [ThongDiep("Tải danh sách nhân sự thành công.")]
    [PermissionAuthorize("Quản lý nhân sự")]
    public ActionResult<IReadOnlyList<ClinicStaffModel>> GetStaff()
    {
        try
        {
            return Ok(Clinic.GetStaff());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách nhân sự.");
        }
    }

    // Hồ sơ chi tiết của một bác sĩ hoặc nhân viên.
    [HttpGet("nhansu/{MaTaiKhoan}")]
    [ThongDiep("Tải hồ sơ nhân sự thành công.")]
    [PermissionAuthorize("Quản lý nhân sự")]
    public ActionResult<ClinicStaffModel> GetStaffProfile([FromRoute(Name = "MaTaiKhoan")] string accountId)
    {
        try
        {
            var staff = Clinic.GetStaff().FirstOrDefault(x => x.AccountId == accountId);
            return staff is null ? NotFound(new { message = "Không tìm thấy hồ sơ nhân sự." }) : Ok(staff);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy hồ sơ nhân sự.");
        }
    }

    [HttpPost("nhansu")]
    [ThongDiep("Đã thêm nhân sự.")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Create, Roles = "Admin")]
    public ActionResult CreateStaff([FromBody] SaveClinicStaffRequest request)
    {
        try
        {
            return CreatedResponse(() => Clinic.CreateStaff(request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thêm nhân sự.");
        }
    }

    [HttpPut("nhansu/{MaTaiKhoan}")]
    [ThongDiep("Đã cập nhật nhân sự.")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Edit, Roles = "Admin")]
    public ActionResult UpdateStaff([FromRoute(Name = "MaTaiKhoan")] string accountId, [FromBody] SaveClinicStaffRequest request)
    {
        try
        {
            return UpdatedResponse(() => Clinic.UpdateStaff(accountId, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật nhân sự.");
        }
    }

    [HttpDelete("nhansu/{MaTaiKhoan}")]
    [ThongDiep("Đã xóa nhân sự.")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Delete, Roles = "Admin")]
    public ActionResult DeleteStaff([FromRoute(Name = "MaTaiKhoan")] string accountId)
    {
        try
        {
            return DeletedResponse(() => Clinic.DeleteStaff(accountId));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xóa nhân sự.");
        }
    }

    // Lấy quyền chức năng của một tài khoản.
    [HttpGet("quyen/{MaTaiKhoan}")]
    [ThongDiep("Tải phân quyền thành công.")]
    [PermissionAuthorize("Tài khoản & phân quyền")]
    public ActionResult<IReadOnlyList<ClinicPermissionModel>> GetPermissions([FromRoute(Name = "MaTaiKhoan")] string accountId)
    {
        try
        {
            return string.IsNullOrWhiteSpace(accountId) ? BadRequest(new { message = "Mã tài khoản không hợp lệ." }) : Ok(Clinic.GetPermissions(accountId));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy quyền của tài khoản.");
        }
    }

    // Tra cứu nhật ký thao tác.
    [HttpGet("nhatky/getall")]
    [ThongDiep("Tải nhật ký hệ thống thành công.")]
    [PermissionAuthorize("Nhật ký hệ thống")]
    public ActionResult<IReadOnlyList<ClinicAuditLogModel>> GetAuditLogs()
    {
        try
        {
            return Ok(Clinic.GetAuditLogs(null, null, null, null));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy nhật ký thao tác.");
        }
    }

    // Cập nhật quyền cho một chức năng.
    [HttpPut("quyen/{MaTaiKhoan}")]
    [ThongDiep("Đã cập nhật phân quyền.")]
    [PermissionAuthorize("Tài khoản & phân quyền", PermissionAction.Edit)]
    public ActionResult UpdatePermission([FromRoute(Name = "MaTaiKhoan")] string accountId, [FromBody] UpdateClinicPermissionRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(accountId) || string.IsNullOrWhiteSpace(request.Feature)) return BadRequest(new { message = "Tài khoản và chức năng là bắt buộc." });
            if (request.CanDelete && !Clinic.GetPermissionAccounts()
                    .Any(account => account.Id == accountId && account.Role == "Admin"))
                return BadRequest(new { message = "Chỉ tài khoản Admin mới được cấp quyền xóa dữ liệu." });
            Clinic.UpdatePermission(accountId, request);
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật phân quyền.");
        }
    }

    [HttpPut("taikhoan/{MaTaiKhoan}/trangthai")]
    [ThongDiep("Đã cập nhật trạng thái tài khoản.")]
    [PermissionAuthorize("Tài khoản & phân quyền", PermissionAction.Edit, Roles = "Admin")]
    public ActionResult UpdateAccountStatus([FromRoute(Name = "MaTaiKhoan")] string accountId, [FromBody] UpdateClinicAccountStatusRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(accountId)) return BadRequest(new { message = "Mã tài khoản không hợp lệ." });
            var currentAccountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (!request.IsActive && string.Equals(accountId, currentAccountId, StringComparison.Ordinal))
                return Conflict(new { message = "Bạn không thể vô hiệu hóa tài khoản đang đăng nhập." });
            try
            {
                Clinic.SetAccountActive(accountId, request.IsActive,
                    User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Admin");
                return NoContent();
            }
            catch (InvalidOperationException error) { return Conflict(new { message = PhongKham.API.Middleware.ClinicExceptionHandler.LyDoSql(error) ?? "Không thể cập nhật trạng thái tài khoản." }); }
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật trạng thái tài khoản.");
        }
    }
}
