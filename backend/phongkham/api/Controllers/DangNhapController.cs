using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>Các endpoint xác thực dùng chung cho ứng dụng phòng khám.</summary>
[ApiController]
[Authorize]
[Route("api")]
public sealed class DangNhapController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    /// <summary>Đăng nhập và cấp JWT.</summary>
    [AllowAnonymous]
    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(ClinicLoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public ActionResult<ClinicLoginResponse> DangNhap([FromBody] ClinicLoginRequest request)
    {
        var result = Clinic.Login(request.Username.Trim(), request.Password);
        return result is null
            ? Unauthorized(new { message = "Tên đăng nhập hoặc mật khẩu không chính xác." })
            : Ok(result);
    }

    /// <summary>Tạo tài khoản bệnh nhân mới.</summary>
    [AllowAnonymous]
    [HttpPost("login/register")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    public ActionResult Register([FromBody] ClinicPatientRegistrationRequest request)
    {
        Clinic.RegisterPatient(request);
        return StatusCode(StatusCodes.Status201Created, new { message = "Đăng ký thành công." });
    }

    /// <summary>Trả thông tin tài khoản đang đăng nhập.</summary>
    [HttpGet("taikhoan/toi")]
    [ProducesResponseType(typeof(ClinicCurrentUserResponse), StatusCodes.Status200OK)]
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
            Clinic.GetPermissions(accountId)));
    }

    /// <summary>Đổi mật khẩu khi biết mật khẩu hiện tại.</summary>
    [HttpPut("taikhoan/matkhau")]
    [EnableRateLimiting("auth")]
    public ActionResult ChangePassword([FromBody] ClinicChangePasswordRequest request)
    {
        var username = User.Identity?.Name;
        if (string.IsNullOrWhiteSpace(username)) return Unauthorized();
        if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
            return BadRequest(new { message = "Mật khẩu mới phải khác mật khẩu hiện tại." });
        return Clinic.ChangePassword(username, request.CurrentPassword, request.NewPassword)
            ? NoContent()
            : BadRequest(new { message = "Mật khẩu hiện tại không chính xác hoặc không thể đổi mật khẩu." });
    }

    /// <summary>Gửi mã khôi phục đến email nếu tài khoản tồn tại.</summary>
    [AllowAnonymous]
    [HttpPost("login/forgot-password")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(ClinicForgotPasswordResponse), StatusCodes.Status200OK)]
    public ActionResult<ClinicForgotPasswordResponse> ForgotPassword([FromBody] ClinicForgotPasswordRequest request)
    {
        var exists = Clinic.RequestPasswordReset(request.Email);
        return Ok(new ClinicForgotPasswordResponse(
            exists,
            "Nếu email thuộc tài khoản đang hoạt động, mã hướng dẫn khôi phục sẽ được gửi."));
    }

    /// <summary>Gửi mã khôi phục đến số điện thoại nếu tài khoản tồn tại.</summary>
    [AllowAnonymous]
    [HttpPost("login/forgot-password/phone")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(ClinicForgotPasswordPhoneResponse), StatusCodes.Status200OK)]
    public ActionResult<ClinicForgotPasswordPhoneResponse> ForgotPasswordByPhone([FromBody] ClinicForgotPasswordPhoneRequest request)
    {
        var exists = Clinic.RequestPasswordResetByPhone(request.Phone);
        return Ok(new ClinicForgotPasswordPhoneResponse(
            exists,
            "Nếu số điện thoại thuộc tài khoản đang hoạt động, mã xác minh sẽ được gửi."));
    }

    /// <summary>Xác minh mã khôi phục còn hiệu lực.</summary>
    [AllowAnonymous]
    [HttpPost("login/verify-reset-code")]
    [EnableRateLimiting("auth")]
    public ActionResult<ClinicPasswordResetCodeResponse> VerifyResetCode([FromBody] ClinicVerifyPasswordResetCodeRequest request)
        => Clinic.VerifyPasswordResetCode(request)
            ? Ok(new ClinicPasswordResetCodeResponse(true, "Mã xác minh hợp lệ."))
            : BadRequest(new ClinicPasswordResetCodeResponse(false, "Mã xác minh không đúng hoặc đã hết hạn."));

    /// <summary>Đặt mật khẩu mới bằng mã email hoặc SMS.</summary>
    [AllowAnonymous]
    [HttpPost("login/reset-password/code")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPasswordByCode([FromBody] ClinicResetPasswordByCodeRequest request)
        => Clinic.ResetPasswordByCode(request)
            ? NoContent()
            : BadRequest(new { message = "Mã xác minh không đúng, đã hết hạn hoặc tài khoản không tồn tại." });

    /// <summary>Đặt mật khẩu mới bằng token một lần.</summary>
    [AllowAnonymous]
    [HttpPost("login/reset-password")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPassword([FromBody] ClinicResetPasswordRequest request)
        => Clinic.ResetPassword(request) ? NoContent() : BadRequest(new { message = "Token không hợp lệ hoặc đã hết hạn." });
}
