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
    [ThongDiep("Đăng nhập thành công.")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(ClinicLoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public ActionResult<ClinicLoginResponse> DangNhap([FromBody] ClinicLoginRequest request)
    {
        try
        {
            var result = Clinic.Login(request.Username.Trim(), request.Password);
            return result is null ? Unauthorized(new { message = "Tên đăng nhập hoặc mật khẩu không chính xác." }) : Ok(result);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể đăng nhập.");
        }
    }

    /// Tạo tài khoản và hồ sơ bệnh nhân liên kết.
    [AllowAnonymous]
    [HttpPost("login/register")]
    [ThongDiep("Đăng ký thành công. Bạn có thể đăng nhập ngay.")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public ActionResult Register([FromBody] ClinicPatientRegistrationRequest request)
    {
        try
        {
            Clinic.RegisterPatient(request);
            return StatusCode(StatusCodes.Status201Created, new { message = "Đăng ký thành công. Bạn có thể đăng nhập để đặt lịch." });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể đăng ký tài khoản.");
        }
    }

    /// Trả hồ sơ và quyền hiệu lực của phiên đăng nhập hiện tại.
    [HttpGet("taikhoan/toi")]
    [ThongDiep("Tải thông tin tài khoản thành công.")]
    [ProducesResponseType(typeof(ClinicCurrentUserResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public ActionResult<ClinicCurrentUserResponse> Me()
    {
        try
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
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin phiên đăng nhập.");
        }
    }

    [HttpGet("taikhoan/hoso")]
    [ThongDiep("Tải hồ sơ thành công.")]
    [ProducesResponseType(typeof(ClinicUserProfileModel), StatusCodes.Status200OK)]
    public ActionResult<ClinicUserProfileModel> GetProfile()
    {
        try
        {
            var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized();
            var profile = Clinic.GetUserProfile(accountId);
            return profile is null ? NotFound() : Ok(profile);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy hồ sơ.");
        }
    }

    // Nhân sự tự sửa họ tên, điện thoại, email. Bệnh nhân dùng PUT benhnhan/hoso.
    [HttpPut("taikhoan/hoso")]
    [ThongDiep("Đã cập nhật hồ sơ.")]
    [Authorize(Roles = "Admin,Lễ tân,Bác sĩ,Dược sĩ")]
    public ActionResult UpdateProfile([FromBody] UpdateStaffProfileRequest request)
    {
        try
        {
            var accountId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized();
            return UpdatedResponse(() => Clinic.UpdateStaffProfile(accountId, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật hồ sơ.");
        }
    }

    [HttpPut("taikhoan/matkhau")]
    [ThongDiep("Đổi mật khẩu thành công.")]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public ActionResult ChangePassword([FromBody] ClinicChangePasswordRequest request)
    {
        try
        {
            var username = User.Identity?.Name;
            if (string.IsNullOrWhiteSpace(username)) return Unauthorized();
            if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
                return BadRequest(new { message = "Mật khẩu mới phải khác mật khẩu hiện tại." });
            if (!Clinic.ChangePassword(username, request.CurrentPassword, request.NewPassword))
                return BadRequest(new { message = "Mật khẩu hiện tại không chính xác hoặc không thể đổi mật khẩu." });
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể đổi mật khẩu.");
        }
    }

    // Luôn trả nội dung chung để tránh dò tài khoản.
    [AllowAnonymous]
    [HttpPost("login/forgot-password")]
    [ThongDiep("Đã gửi hướng dẫn đặt lại mật khẩu.")]
    [EnableRateLimiting("auth")]
    public ActionResult<object> ForgotPassword([FromBody] ClinicForgotPasswordRequest request)
    {
        try
        {
            Clinic.RequestPasswordReset(request.Email);
            return Ok(new { message = "Nếu email thuộc tài khoản đang hoạt động, hướng dẫn đặt lại mật khẩu sẽ được gửi." });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể gửi yêu cầu khôi phục mật khẩu.");
        }
    }

    [AllowAnonymous]
    [HttpPost("login/forgot-password/phone")]
    [ThongDiep("Đã gửi mã xác minh.")]
    [EnableRateLimiting("auth")]
    public ActionResult<ClinicForgotPasswordPhoneResponse> ForgotPasswordByPhone([FromBody] ClinicForgotPasswordPhoneRequest request)
    {
        try
        {
            Clinic.RequestPasswordResetByPhone(request.Phone);
            return Ok(new ClinicForgotPasswordPhoneResponse(true, "Nếu số điện thoại thuộc tài khoản đang hoạt động, mã xác minh sẽ được gửi."));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể gửi mã xác minh.");
        }
    }

    [AllowAnonymous]
    [HttpPost("login/verify-reset-code")]
    [ThongDiep("Mã xác minh hợp lệ.")]
    [EnableRateLimiting("auth")]
    public ActionResult<ClinicPasswordResetCodeResponse> VerifyResetCode([FromBody] ClinicVerifyPasswordResetCodeRequest request)
    {
        try
        {
            var valid = Clinic.VerifyPasswordResetCode(request);
            return valid
                ? Ok(new ClinicPasswordResetCodeResponse(true, "Mã xác minh hợp lệ."))
                : BadRequest(new ClinicPasswordResetCodeResponse(false, "Mã xác minh không đúng hoặc đã hết hạn."));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể kiểm tra mã xác minh.");
        }
    }

    [AllowAnonymous]
    [HttpPost("login/reset-password/code")]
    [ThongDiep("Đặt lại mật khẩu thành công.")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPasswordByCode([FromBody] ClinicResetPasswordByCodeRequest request)
    {
        try
        {
            return Clinic.ResetPasswordByCode(request)
                ? NoContent()
                : BadRequest(new { message = "Mã xác minh không đúng, đã hết hạn hoặc tài khoản không tồn tại." });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể đặt lại mật khẩu.");
        }
    }

    [AllowAnonymous]
    [HttpPost("login/reset-password")]
    [ThongDiep("Đặt lại mật khẩu thành công.")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPassword([FromBody] ClinicResetPasswordRequest request)
    {
        try
        {
            Clinic.ResetPassword(request);
            return NoContent();
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể đặt lại mật khẩu.");
        }
    }
}
