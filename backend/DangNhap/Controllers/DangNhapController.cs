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
        Clinic.RegisterPatient(request);
        return StatusCode(StatusCodes.Status201Created, new { message = "Đăng ký thành công. Bạn có thể đăng nhập để đặt lịch." });
    }

    /// Trả hồ sơ và quyền hiệu lực của phiên đăng nhập hiện tại.
    [HttpGet("account/me")]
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
    [HttpGet("account/profile")]
    [ProducesResponseType(typeof(ClinicUserProfileModel), StatusCodes.Status200OK)]
    public ActionResult<ClinicUserProfileModel> GetProfile()
    {
        var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized();
        var profile = Clinic.GetUserProfile(accountId);
        return profile is null ? NotFound() : Ok(profile);
    }

    /// <summary>Cập nhật ảnh đại diện của chính tài khoản đang đăng nhập.</summary>
    [HttpPut("account/avatar")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public ActionResult UpdateAvatar([FromBody] UpdateClinicAvatarRequest request)
    {
        const int maxDataUrlLength = 500_000;
        var image = request.AvatarDataUrl;
        var validImageType = image.StartsWith("data:image/jpeg;base64,", StringComparison.OrdinalIgnoreCase)
            || image.StartsWith("data:image/png;base64,", StringComparison.OrdinalIgnoreCase)
            || image.StartsWith("data:image/webp;base64,", StringComparison.OrdinalIgnoreCase);
        if (image.Length > maxDataUrlLength || !validImageType)
            return BadRequest("Ảnh đại diện cần là JPG, PNG hoặc WebP và không vượt quá 350 KB sau khi xử lý.");
        try { Convert.FromBase64String(image[(image.IndexOf(',') + 1)..]); }
        catch (FormatException) { return BadRequest("Dữ liệu ảnh không hợp lệ."); }

        var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized();
        Clinic.UpdateUserAvatar(accountId, image);
        return NoContent();
    }

    /// <summary>Đổi mật khẩu bằng cách xác minh mật khẩu hiện tại.</summary>
    [HttpPut("account/password")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public ActionResult ChangePassword([FromBody] ClinicChangePasswordRequest request)
    {
        var username = User.Identity?.Name;
        if (string.IsNullOrWhiteSpace(username)) return Unauthorized();
            return BadRequest("Đổi mật khẩu thành công vui lòng đăng nhập lại !.");
        if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
            return BadRequest("Mật khẩu mới phải khác mật khẩu hiện tại.");
        if (!Clinic.ChangePassword(username, request.CurrentPassword, request.NewPassword))
            return BadRequest("Mật khẩu hiện tại không chính xác hoặc không thể đổi mật khẩu.");
        return NoContent();
    }

    /// <summary>Kiểm tra email trong CSDL và xếp liên kết đặt lại mật khẩu vào hàng đợi gửi email.</summary>
    [AllowAnonymous]
    [HttpPost("login/forgot-password")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(ClinicForgotPasswordResponse), StatusCodes.Status200OK)]
    public ActionResult<ClinicForgotPasswordResponse> ForgotPassword([FromBody] ClinicForgotPasswordRequest request)
    {
        var emailExists = Clinic.RequestPasswordReset(request.Email);
        var message = emailExists
            ? "Đã gửi liên kết đặt lại mật khẩu đến email của bạn."
            : "Email không tồn tại trong hệ thống.";
        return Ok(new ClinicForgotPasswordResponse(emailExists, message));
    }

    /// <summary>Đặt mật khẩu mới bằng token dùng một lần còn hiệu lực.</summary>
    [AllowAnonymous]
    [HttpPost("login/reset-password")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPassword([FromBody] ClinicResetPasswordRequest request)
    {
        Clinic.ResetPassword(request);
        return NoContent();
    }
}
