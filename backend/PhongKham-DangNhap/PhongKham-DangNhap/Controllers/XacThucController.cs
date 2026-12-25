using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>Các API đăng nhập, đăng ký và khôi phục mật khẩu.</summary>
[ApiController]
[AllowAnonymous]
[Route("api/login")]
public sealed class XacThucController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    [HttpPost("")]
    [EnableRateLimiting("auth")]
    public ActionResult<ClinicLoginResponse> DangNhap([FromBody] ClinicLoginRequest request)
    {
        var result = Clinic.Login(request.Username.Trim(), request.Password);
        return result is null
            ? Unauthorized(new { success = false, message = "Tên đăng nhập hoặc mật khẩu không chính xác." })
            : Ok(result);
    }

    [HttpPost("register")]
    [EnableRateLimiting("auth")]
    public ActionResult Register([FromBody] ClinicPatientRegistrationRequest request)
    {
        try
        {
            Clinic.RegisterPatient(request);
            return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Đăng ký thành công." });
        }
        catch (ArgumentException exception) { return BadRequest(new { success = false, message = exception.Message }); }
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = exception.Message }); }
    }

    [HttpPost("forgot-password")]
    [EnableRateLimiting("auth")]
    public ActionResult ForgotPassword([FromBody] ClinicForgotPasswordRequest request)
    {
        var emailExists = Clinic.RequestPasswordReset(request.Email);
        return Ok(new { success = true, message = emailExists
            ? "Hướng dẫn đặt lại mật khẩu đã được tạo."
            : "Nếu email thuộc tài khoản đang hoạt động, hướng dẫn đặt lại mật khẩu sẽ được gửi." });
    }

    [HttpPost("forgot-password/phone")]
    [EnableRateLimiting("auth")]
    public ActionResult<ClinicForgotPasswordPhoneResponse> ForgotPasswordByPhone([FromBody] ClinicForgotPasswordPhoneRequest request)
    {
        var exists = Clinic.RequestPasswordResetByPhone(request.Phone);
        return Ok(new ClinicForgotPasswordPhoneResponse(true,
            exists ? "Mã xác minh đã được tạo." : "Nếu số điện thoại thuộc tài khoản đang hoạt động, mã xác minh sẽ được gửi."));
    }

    [HttpPost("verify-reset-code")]
    [EnableRateLimiting("auth")]
    public ActionResult<ClinicPasswordResetCodeResponse> VerifyResetCode([FromBody] ClinicVerifyPasswordResetCodeRequest request)
    {
        var valid = Clinic.VerifyPasswordResetCode(request);
        return valid
            ? Ok(new ClinicPasswordResetCodeResponse(true, "Mã xác minh hợp lệ."))
            : BadRequest(new ClinicPasswordResetCodeResponse(false, "Mã xác minh không đúng hoặc đã hết hạn."));
    }

    [HttpPost("reset-password/code")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPasswordByCode([FromBody] ClinicResetPasswordByCodeRequest request)
    {
        try
        {
            if (!Clinic.ResetPasswordByCode(request))
                return BadRequest(new { success = false, message = "Mã xác minh không đúng, đã hết hạn hoặc tài khoản không tồn tại." });
            return Ok(new { success = true, message = "Đặt lại mật khẩu thành công." });
        }
        catch (ArgumentException exception) { return BadRequest(new { success = false, message = exception.Message }); }
    }

    [HttpPost("reset-password")]
    [EnableRateLimiting("auth")]
    public ActionResult ResetPassword([FromBody] ClinicResetPasswordRequest request)
    {
        try
        {
            Clinic.ResetPassword(request);
            return Ok(new { success = true, message = "Đặt lại mật khẩu thành công." });
        }
        catch (ArgumentException exception) { return BadRequest(new { success = false, message = exception.Message }); }
        catch (InvalidOperationException exception) { return Conflict(new { success = false, message = exception.Message }); }
    }
}
