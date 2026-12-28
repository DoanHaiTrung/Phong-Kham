using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using System;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize(Roles = "Admin")]
[Route("api")]
public sealed class QuanTriController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Liệt kê tài khoản cho màn hình quản trị.
    [HttpGet("quyen/taikhoan/getall")]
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

    [HttpPost("nhansu")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Create)]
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

    [HttpPut("nhansu/{accountId}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Edit)]
    public ActionResult UpdateStaff(string accountId, [FromBody] SaveClinicStaffRequest request)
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

    [HttpDelete("nhansu/{accountId}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Delete)]
    public ActionResult DeleteStaff(string accountId)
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
    [HttpGet("quyen/{accountId}")]
    [PermissionAuthorize("Tài khoản & phân quyền")]
    public ActionResult<IReadOnlyList<ClinicPermissionModel>> GetPermissions(string accountId)
    {
        try
        {
            return string.IsNullOrWhiteSpace(accountId) ? BadRequest("Mã tài khoản không hợp lệ.") : Ok(Clinic.GetPermissions(accountId));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy quyền của tài khoản.");
        }
    }

    // Tra cứu nhật ký thao tác.
    [HttpGet("nhatky/getall")]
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
    [HttpPut("quyen/{accountId}")]
    [PermissionAuthorize("Tài khoản & phân quyền", PermissionAction.Edit)]
    public ActionResult UpdatePermission(string accountId, [FromBody] UpdateClinicPermissionRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(accountId) || string.IsNullOrWhiteSpace(request.Feature)) return BadRequest("Tài khoản và chức năng là bắt buộc.");
            if (request.CanDelete && !Clinic.GetPermissionAccounts()
                    .Any(account => account.Id == accountId && account.Role == "Admin"))
                return BadRequest("Chỉ tài khoản Admin mới được cấp quyền xóa dữ liệu.");
            Clinic.UpdatePermission(accountId, request);
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật phân quyền.");
        }
    }

    [HttpPut("taikhoan/{accountId}/trangthai")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Tài khoản & phân quyền", PermissionAction.Edit)]
    public ActionResult UpdateAccountStatus(string accountId, [FromBody] UpdateClinicAccountStatusRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(accountId)) return BadRequest("Mã tài khoản không hợp lệ.");
            var currentAccountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (!request.IsActive && string.Equals(accountId, currentAccountId, StringComparison.Ordinal))
                return Conflict("Bạn không thể vô hiệu hóa tài khoản đang đăng nhập.");
            try
            {
                Clinic.SetAccountActive(accountId, request.IsActive,
                    User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Admin");
                return NoContent();
            }
            catch (InvalidOperationException error) { return Conflict(new { message = error.Message }); }
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật trạng thái tài khoản.");
        }
    }
}
