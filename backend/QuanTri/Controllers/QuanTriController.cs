using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;
using PhongKham.API.Services;
using System;

namespace PhongKham.API.Controllers;

/// <summary>Quản lý tài khoản, phân quyền và nhật ký hệ thống.</summary>
[ApiController]
[Authorize(Roles = "Admin")]
[Route("api")]
public sealed class QuanTriController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Liệt kê tài khoản cho màn hình quản trị.
    [HttpGet("quyen/taikhoan/getall")]
    [PermissionAuthorize("Tài khoản & phân quyền")]
    public ActionResult<IReadOnlyList<ClinicAccountModel>> GetPermissionAccounts() => Ok(Clinic.GetPermissionAccounts());

    [HttpGet("nhansu/getall")]
    [PermissionAuthorize("Quản lý nhân sự")]
    public ActionResult<IReadOnlyList<ClinicStaffModel>> GetStaff() => Ok(Clinic.GetStaff());

    [HttpPost("nhansu")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Create)]
    public ActionResult CreateStaff([FromBody] SaveClinicStaffRequest request)
        => CreatedResponse(() => Clinic.CreateStaff(request), "Đã tạo tài khoản nhân sự.");

    [HttpPut("nhansu/{accountId}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Edit)]
    public ActionResult UpdateStaff(string accountId, [FromBody] SaveClinicStaffRequest request)
        => UpdatedResponse(() => Clinic.UpdateStaff(accountId, request), "Đã cập nhật hồ sơ nhân sự.");

    [HttpDelete("nhansu/{accountId}")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Quản lý nhân sự", PermissionAction.Delete)]
    public ActionResult DeleteStaff(string accountId)
        => DeletedResponse(() => Clinic.DeleteStaff(accountId), "Đã ngừng hồ sơ nhân sự.");

    // Lấy quyền chức năng của một tài khoản.
    [HttpGet("quyen/{accountId}")]
    [PermissionAuthorize("Tài khoản & phân quyền")]
    public ActionResult<IReadOnlyList<ClinicPermissionModel>> GetPermissions(string accountId)
        => string.IsNullOrWhiteSpace(accountId) ? BadRequest("Mã tài khoản không hợp lệ.") : Ok(Clinic.GetPermissions(accountId));

    // Tra cứu nhật ký thao tác.
    [HttpGet("nhatky/getall")]
    [PermissionAuthorize("Nhật ký hệ thống")]
    public ActionResult<IReadOnlyList<ClinicAuditLogModel>> GetAuditLogs()
    {
        return Ok(Clinic.GetAuditLogs(null, null, null, null));
    }

    // Cập nhật quyền cho một chức năng.
    [HttpPut("quyen/{accountId}")]
    [PermissionAuthorize("Tài khoản & phân quyền", PermissionAction.Edit)]
    public ActionResult UpdatePermission(string accountId, [FromBody] UpdateClinicPermissionRequest request)
    {
        if (string.IsNullOrWhiteSpace(accountId) || string.IsNullOrWhiteSpace(request.Feature)) return BadRequest("Tài khoản và chức năng là bắt buộc.");
        if (request.CanDelete && !Clinic.GetPermissionAccounts()
                .Any(account => account.Id == accountId && account.Role == "Admin"))
            return BadRequest("Chỉ tài khoản Admin mới được cấp quyền xóa dữ liệu.");
        if (!Clinic.UpdatePermission(accountId, request))
            return NotFound(new { success = false, message = "Không tìm thấy tài khoản để cập nhật quyền." });
        return Ok(new { success = true, message = "Đã cập nhật quyền tài khoản." });
    }

    [HttpPut("taikhoan/{accountId}/trangthai")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Tài khoản & phân quyền", PermissionAction.Edit)]
    public ActionResult UpdateAccountStatus(string accountId, [FromBody] UpdateClinicAccountStatusRequest request)
    {
        if (string.IsNullOrWhiteSpace(accountId)) return BadRequest("Mã tài khoản không hợp lệ.");
        var currentAccountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (!request.IsActive && string.Equals(accountId, currentAccountId, StringComparison.Ordinal))
            return Conflict("Bạn không thể vô hiệu hóa tài khoản đang đăng nhập.");
        var updated = Clinic.SetAccountActive(accountId, request.IsActive,
            User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Admin");
        if (!updated)
            return NotFound(new { success = false, message = "Không tìm thấy tài khoản cần cập nhật trạng thái." });
        return Ok(new { success = true, message = request.IsActive ? "Đã kích hoạt tài khoản." : "Đã vô hiệu hóa tài khoản." });
    }
}
