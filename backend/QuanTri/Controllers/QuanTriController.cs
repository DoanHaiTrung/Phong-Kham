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
[Authorize]
[Route("api")]
public sealed class QuanTriController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Liệt kê tài khoản cho màn hình quản trị.
    [HttpGet("permissions/accounts")]
    [PermissionAuthorize("Tài khoản & phân quyền")]
    public ActionResult<IReadOnlyList<ClinicAccountModel>> GetPermissionAccounts() => Ok(Clinic.GetPermissionAccounts());

    // Lấy quyền chức năng của một tài khoản.
    [HttpGet("permissions/{accountId}")]
    [PermissionAuthorize("Tài khoản & phân quyền")]
    public ActionResult<IReadOnlyList<ClinicPermissionModel>> GetPermissions(string accountId)
        => string.IsNullOrWhiteSpace(accountId) ? BadRequest("Mã tài khoản không hợp lệ.") : Ok(Clinic.GetPermissions(accountId));

    // Tra cứu nhật ký thao tác.
    [HttpGet("audit-logs")]
    [PermissionAuthorize("Nhật ký hệ thống")]
    public ActionResult<IReadOnlyList<ClinicAuditLogModel>> GetAuditLogs(
        [FromQuery] string? keyword = null, [FromQuery] string? action = null,
        [FromQuery] DateTime? from = null, [FromQuery] DateTime? to = null)
    {
        if (from.HasValue && to.HasValue && from.Value >= to.Value)
            return BadRequest("Ngày bắt đầu không thể sau ngày kết thúc.");
        return Ok(Clinic.GetAuditLogs(keyword, action, from, to));
    }

    // Cập nhật quyền cho một chức năng.
    [HttpPut("permissions/{accountId}")]
    [PermissionAuthorize("Tài khoản & phân quyền", PermissionAction.Edit)]
    public ActionResult UpdatePermission(string accountId, [FromBody] UpdateClinicPermissionRequest request)
    {
        if (string.IsNullOrWhiteSpace(accountId) || string.IsNullOrWhiteSpace(request.Feature)) return BadRequest("Tài khoản và chức năng là bắt buộc.");
        if (request.CanDelete && !Clinic.GetPermissionAccounts()
                .Any(account => account.Id == accountId && account.Role == "Admin"))
            return BadRequest("Chỉ tài khoản Admin mới được cấp quyền xóa dữ liệu.");
        Clinic.UpdatePermission(accountId, request);
        return NoContent();
    }

    [HttpPut("accounts/{accountId}/status")]
    [Authorize(Roles = "Admin")]
    [PermissionAuthorize("Tài khoản & phân quyền", PermissionAction.Edit)]
    public ActionResult UpdateAccountStatus(string accountId, [FromBody] UpdateClinicAccountStatusRequest request)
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
}
