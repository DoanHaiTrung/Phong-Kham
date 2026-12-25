using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;
[ApiController]
[Authorize]
[Route("api")]
public sealed class DangNhapController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Xác thực thông tin và cấp JWT có thời hạn.
    [AllowAnonymous]
    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(ClinicLoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public ActionResult<ClinicLoginResponse> DangNhap([FromBody] ClinicLoginRequest request)
    {
        var result = Clinic.Login(request.Username.Trim(), request.Password);
        return result is null ? Unauthorized(new { message = "Tên đăng nhập hoặc mật khẩu không chính xác." }) : Ok(result);
    }

    /// Tạo tài khoản và hồ sơ bệnh nhân liên kết.
    [AllowAnonymous]
    [HttpPost("login/register")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public ActionResult Register([FromBody] ClinicPatientRegistrationRequest request)
    {
        if (!Clinic.RegisterPatient(request))
            return Conflict(new { success = false, message = "Không thể tạo tài khoản. Hãy kiểm tra email, số điện thoại hoặc tên đăng nhập." });
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Đăng ký thành công. Bạn có thể đăng nhập để đặt lịch." });
    }

    /// Trả hồ sơ và quyền hiệu lực của phiên đăng nhập hiện tại.
    [HttpGet("taikhoan/toi")]
    [ProducesResponseType(typeof(ClinicCurrentUserResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public ActionResult<ClinicCurrentUserResponse> Me()
    {
        var id = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(id)) return Unauthorized();
        var username = User.Identity?.Name ?? "";
        return Ok(new ClinicCurrentUserResponse(
            id!,
            username,
            User.FindFirst("display_name")?.Value ?? username,
            User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value ?? "",
            Clinic.GetPermissions(id!)));
    }

    /// <summary>Trả thông tin hồ sơ cơ bản của tài khoản đang đăng nhập.</summary>
    [HttpGet("taikhoan/hoso")]
    [ProducesResponseType(typeof(ClinicUserProfileModel), StatusCodes.Status200OK)]
    public ActionResult<ClinicUserProfileModel> GetProfile()
    {
        var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized();
        var profile = Clinic.GetUserProfile(accountId);
        return profile is null ? NotFound() : Ok(profile);
    }

    /// <summary>Đổi mật khẩu bằng cách xác minh mật khẩu hiện tại.</summary>
    [HttpPut("taikhoan/matkhau")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult ChangePassword([FromBody] ClinicChangePasswordRequest request)
    {
        var username = User.Identity?.Name;
        if (string.IsNullOrWhiteSpace(username)) return Unauthorized();
        if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
            return BadRequest("Mật khẩu mới phải khác mật khẩu hiện tại.");
        if (!Clinic.ChangePassword(username, request.CurrentPassword, request.NewPassword))
            return BadRequest("Mật khẩu hiện tại không chính xác hoặc không thể đổi mật khẩu.");
        return Ok(new { success = true, message = "Đổi mật khẩu thành công." });
    }

    // Luôn trả nội dung chung và cùng HTTP status để tránh dò tài khoản.
    [AllowAnonymous]
    [HttpPost("login/forgot-password")]
    [EnableRateLimiting("auth")]
    public ActionResult<object> ForgotPassword([FromBody] ClinicForgotPasswordRequest request)
    {
        Clinic.RequestPasswordReset(request.Email);
        return Ok(new { success = true, message = "Nếu email thuộc tài khoản đang hoạt động, hướng dẫn đặt lại mật khẩu sẽ được gửi." });
    }

    /// <summary>Đặt mật khẩu mới bằng token dùng một lần còn hiệu lực.</summary>
    [AllowAnonymous]
    [HttpPost("login/forgot-password/phone")]
    [EnableRateLimiting("auth")]
    public ActionResult<object> ForgotPasswordByPhone([FromBody] ClinicForgotPasswordPhoneRequest request)
    {
        Clinic.RequestPasswordResetByPhone(request.Phone);
        return Ok(new { success = true, message = "Nếu số điện thoại thuộc tài khoản đang hoạt động, mã xác minh sẽ được gửi." });
    }

    [AllowAnonymous]
    [HttpPost("login/verify-reset-code")]
    [EnableRateLimiting("auth")]
    public ActionResult<ClinicPasswordResetCodeResponse> VerifyResetCode([FromBody] ClinicVerifyPasswordResetCodeRequest request)
    {
        var valid = Clinic.VerifyPasswordResetCode(request);
        return valid
            ? Ok(new ClinicPasswordResetCodeResponse(true, "Mã xác minh hợp lệ."))
            : BadRequest(new ClinicPasswordResetCodeResponse(false, "Mã xác minh không đúng hoặc đã hết hạn."));
    }

    [AllowAnonymous]
    [HttpPost("login/reset-password/code")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPasswordByCode([FromBody] ClinicResetPasswordByCodeRequest request)
    {
        return Clinic.ResetPasswordByCode(request)
            ? Ok(new { success = true, message = "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập." })
            : BadRequest(new { success = false, message = "Mã xác minh không đúng hoặc đã hết hạn." });
    }

    [AllowAnonymous]
    [HttpPost("login/reset-password")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPassword([FromBody] ClinicResetPasswordRequest request)
    {
        return Clinic.ResetPassword(request)
            ? Ok(new { success = true, message = "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập." })
            : BadRequest(new { success = false, message = "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn." });
    }
}
