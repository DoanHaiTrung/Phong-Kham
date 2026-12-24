using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>API cấp thấp dùng chung cho xác thực toàn hệ thống.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class DangNhapController(IClinicBusiness clinic) : ControllerBase
{
    /// <summary>Đăng nhập và cấp JWT.</summary>
    [AllowAnonymous, HttpPost("login"), EnableRateLimiting("auth")]
    public ActionResult<ClinicLoginResponse> DangNhap([FromBody] ClinicLoginRequest request)
    {
        var result = clinic.Login(request.Username.Trim(), request.Password);
        return result is null
            ? Unauthorized(new { message = "Tên đăng nhập hoặc mật khẩu không chính xác." })
            : Ok(result);
    }

    /// <summary>Đăng ký tài khoản bệnh nhân.</summary>
    [AllowAnonymous, HttpPost("login/register"), EnableRateLimiting("auth")]
    public ActionResult Register([FromBody] ClinicPatientRegistrationRequest request)
    {
        clinic.RegisterPatient(request);
        return StatusCode(StatusCodes.Status201Created, new { message = "Đăng ký thành công." });
    }

    /// <summary>Trả thông tin tài khoản hiện tại.</summary>
    [HttpGet("taikhoan/toi")]
    public ActionResult<ClinicCurrentUserResponse> Me()
    {
        var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized();
        var username = User.Identity?.Name ?? string.Empty;
        return Ok(new ClinicCurrentUserResponse(
            accountId,
            username,
            User.FindFirst("display_name")?.Value ?? username,
            User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value ?? string.Empty,
            clinic.GetPermissions(accountId)));
    }

    /// <summary>Trả hồ sơ cơ bản của tài khoản hiện tại.</summary>
    [HttpGet("taikhoan/hoso")]
    public ActionResult<ClinicUserProfileModel> Profile()
    {
        var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized();
        var profile = clinic.GetUserProfile(accountId);
        return profile is null ? NotFound() : Ok(profile);
    }

    /// <summary>Đổi mật khẩu khi biết mật khẩu hiện tại.</summary>
    [HttpPut("taikhoan/matkhau"), EnableRateLimiting("auth")]
    public ActionResult ChangePassword([FromBody] ClinicChangePasswordRequest request)
    {
        var username = User.Identity?.Name;
        if (string.IsNullOrWhiteSpace(username)) return Unauthorized();
        if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
            return BadRequest(new { message = "Mật khẩu mới phải khác mật khẩu hiện tại." });
        return clinic.ChangePassword(username, request.CurrentPassword, request.NewPassword)
            ? NoContent()
            : BadRequest(new { message = "Mật khẩu hiện tại không chính xác hoặc không thể đổi mật khẩu." });
    }

    /// <summary>Gửi mã khôi phục qua email.</summary>
    [AllowAnonymous, HttpPost("login/forgot-password"), EnableRateLimiting("auth")]
    public ActionResult<ClinicForgotPasswordResponse> ForgotPassword([FromBody] ClinicForgotPasswordRequest request)
    {
        var exists = clinic.RequestPasswordReset(request.Email);
        return Ok(new ClinicForgotPasswordResponse(exists, "Nếu email hợp lệ, mã khôi phục sẽ được gửi."));
    }

    /// <summary>Gửi mã khôi phục qua số điện thoại.</summary>
    [AllowAnonymous, HttpPost("login/forgot-password/phone"), EnableRateLimiting("auth")]
    public ActionResult<ClinicForgotPasswordPhoneResponse> ForgotPasswordByPhone([FromBody] ClinicForgotPasswordPhoneRequest request)
    {
        var exists = clinic.RequestPasswordResetByPhone(request.Phone);
        return Ok(new ClinicForgotPasswordPhoneResponse(exists, "Nếu số điện thoại hợp lệ, mã xác minh sẽ được gửi."));
    }

    /// <summary>Xác minh mã khôi phục.</summary>
    [AllowAnonymous, HttpPost("login/verify-reset-code"), EnableRateLimiting("auth")]
    public ActionResult<ClinicPasswordResetCodeResponse> VerifyResetCode([FromBody] ClinicVerifyPasswordResetCodeRequest request)
        => clinic.VerifyPasswordResetCode(request)
            ? Ok(new ClinicPasswordResetCodeResponse(true, "Mã xác minh hợp lệ."))
            : BadRequest(new ClinicPasswordResetCodeResponse(false, "Mã xác minh không đúng hoặc đã hết hạn."));

    /// <summary>Đặt mật khẩu mới bằng mã xác minh.</summary>
    [AllowAnonymous, HttpPost("login/reset-password/code"), EnableRateLimiting("auth")]
    public ActionResult ResetPasswordByCode([FromBody] ClinicResetPasswordByCodeRequest request)
        => clinic.ResetPasswordByCode(request)
            ? NoContent()
            : BadRequest(new { message = "Mã xác minh không đúng, đã hết hạn hoặc tài khoản không tồn tại." });

    /// <summary>Đặt mật khẩu mới bằng token một lần.</summary>
    [AllowAnonymous, HttpPost("login/reset-password"), EnableRateLimiting("auth")]
    public ActionResult ResetPassword([FromBody] ClinicResetPasswordRequest request)
        => clinic.ResetPassword(request)
            ? NoContent()
            : BadRequest(new { message = "Token không hợp lệ hoặc đã hết hạn." });
}
