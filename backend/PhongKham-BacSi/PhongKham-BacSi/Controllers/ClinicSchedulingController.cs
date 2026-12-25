using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>Quản trị hồ sơ bác sĩ, chuyên khoa và lịch làm việc.</summary>
[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/quantri/bacsi")]
public sealed class ClinicSchedulingController(IClinicBusiness clinic) : ControllerBase
{
    [HttpGet]
    public ActionResult<IReadOnlyList<ClinicDoctorDirectoryModel>> GetDoctorDirectory()
        => Ok(clinic.GetDoctorDirectory());

    [HttpGet("{accountId}/lichlamviec")]
    public ActionResult<IReadOnlyList<ClinicDoctorScheduleModel>> GetDoctorSchedule(string accountId)
        => Ok(clinic.GetDoctorSchedules(accountId));

    [HttpPut("{accountId}/chuyenkhoa")]
    public ActionResult SaveDoctorProfile(string accountId, [FromBody] SaveClinicDoctorProfileRequest request)
    {
        try
        {
            clinic.SaveDoctorProfile(accountId, request);
            return Ok(new { success = true, message = "Đã lưu chuyên khoa và hồ sơ bác sĩ." });
        }
        catch (ArgumentException exception) { return BadRequest(new { message = exception.Message }); }
    }

    [HttpPut("{accountId}/lichlamviec")]
    public ActionResult SaveDoctorSchedule(string accountId, [FromBody] SaveClinicDoctorScheduleRequest request)
    {
        try
        {
            clinic.SaveDoctorSchedule(accountId, request);
            return Ok(new { success = true, message = "Đã lưu lịch làm việc." });
        }
        catch (ArgumentException exception) { return BadRequest(new { message = exception.Message }); }
    }
}
