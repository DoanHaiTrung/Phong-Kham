using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>API hồ sơ và bảo mật của tài khoản đang đăng nhập.</summary>
[ApiController]
[Authorize]
[Route("api/taikhoan")]
public sealed class TaiKhoanController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    [HttpGet("toi")]
    public ActionResult<ClinicCurrentUserResponse> Me()
    {
        var id = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(id)) return Unauthorized(new { success = false, message = "Phiên đăng nhập không hợp lệ." });
        var username = User.Identity?.Name ?? "";
        return Ok(new ClinicCurrentUserResponse(
            id,
            username,
            User.FindFirst("display_name")?.Value ?? username,
            User.FindFirst(ClaimTypes.Role)?.Value ?? "",
            Clinic.GetPermissions(id)));
    }

    [HttpGet("hoso")]
    public ActionResult<ClinicUserProfileModel> GetProfile()
    {
        var accountId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized(new { success = false, message = "Phiên đăng nhập không hợp lệ." });
        var profile = Clinic.GetUserProfile(accountId);
        return profile is null
            ? NotFound(new { success = false, message = "Không tìm thấy hồ sơ tài khoản." })
            : Ok(profile);
    }

    [HttpPut("matkhau")]
    [EnableRateLimiting("auth")]
    public ActionResult ChangePassword([FromBody] ClinicChangePasswordRequest request)
    {
        try
        {
            var username = User.Identity?.Name;
            if (string.IsNullOrWhiteSpace(username)) return Unauthorized(new { success = false, message = "Phiên đăng nhập không hợp lệ." });
            if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
                return BadRequest(new { success = false, message = "Mật khẩu mới phải khác mật khẩu hiện tại." });
            if (!Clinic.ChangePassword(username, request.CurrentPassword, request.NewPassword))
                return BadRequest(new { success = false, message = "Mật khẩu hiện tại không chính xác hoặc không thể đổi mật khẩu." });
            return Ok(new { success = true, message = "Đổi mật khẩu thành công." });
        }
        catch (ArgumentException exception) { return BadRequest(new { success = false, message = exception.Message }); }
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = exception.Message }); }
    }
}
