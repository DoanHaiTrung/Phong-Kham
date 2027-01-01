using System;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class LanKhamController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Tìm lượt khám theo từ khóa và trạng thái.
    [HttpGet("lankham/getall")]
    [ThongDiep("Tải danh sách lượt khám thành công.")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<IReadOnlyList<ClinicEncounterModel>> GetEncounters()
    {
        try
        {
            return Ok(Clinic.GetEncounters(null, null, null, CurrentDoctorFilter));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách lượt khám.");
        }
    }

    // Trả chi tiết một lượt khám.
    [HttpGet("lankham/{MaLanKham}")]
    [ThongDiep("Tải lượt khám thành công.")]
    [PermissionAuthorize("Khám bệnh")]
    public ActionResult<ClinicEncounterModel> GetEncounter([FromRoute(Name = "MaLanKham")] string id)
    {
        try
        {
            var encounter = Clinic.GetEncounter(id);
            if (encounter is null) return NotFound();
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
            return Ok(encounter);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin lượt khám.");
        }
    }

    [HttpPost("lankham")]
    [ThongDiep("Đã thêm lượt khám.")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Create, Roles = "Bác sĩ,Admin")]
    public ActionResult CreateEncounter([FromBody] SaveClinicEncounterRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PatientId))
                return BadRequest(new { message = "Mã bệnh nhân là bắt buộc." });
            request.PatientId = request.PatientId.Trim();
            // Admin được chỉ định bác sĩ; bác sĩ luôn đứng tên chính mình.
            request.Doctor = User.IsInRole("Admin") && !string.IsNullOrWhiteSpace(request.Doctor)
                ? request.Doctor.Trim()
                : CurrentDoctorName;
            if (Clinic.GetPatient(request.PatientId) is null)
                return NotFound(new { message = "Không tìm thấy hồ sơ bệnh nhân. Hãy tạo hồ sơ bệnh nhân trước khi khám." });
            if (string.IsNullOrWhiteSpace(request.AppointmentId)
                && BenhNhanCuaBacSi() is { } cuaToi && !cuaToi.Contains(request.PatientId))
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "Bạn chỉ được mở lượt khám cho bệnh nhân của mình." });
            if (!string.IsNullOrWhiteSpace(request.AppointmentId))
            {
                var appointment = Clinic.GetAppointment(request.AppointmentId.Trim());
                if (appointment is null) return NotFound(new { message = "Không tìm thấy lịch hẹn." });
                if (SaiChuyenKhoa(appointment.Specialty))
                    return StatusCode(StatusCodes.Status403Forbidden, new { message = "Lịch hẹn này thuộc chuyên khoa khác." });
                if (!string.Equals(appointment.PatientId, request.PatientId, StringComparison.Ordinal))
                    return BadRequest(new { message = "Lịch hẹn không thuộc bệnh nhân đã chọn." });
                if (appointment.Status is not ("Đã check-in" or "Đang khám"))
                    return Conflict(new { message = "Chỉ có thể mở hồ sơ khám sau khi lễ tân check-in." });
                try { Clinic.ConfirmAppointment(appointment.Id, request.Doctor); }
                catch (InvalidOperationException) { return Conflict(new { message = "Hồ sơ đã được bác sĩ khác tiếp nhận." }); }
                request.AppointmentId = appointment.Id;
            }
            Clinic.CreateEncounter(request);
            return StatusCode(StatusCodes.Status201Created, new { message = "Đã mở lượt khám.", patientId = request.PatientId });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể tạo lượt khám.");
        }
    }

    [HttpPut("lankham/{MaLanKham}")]
    [ThongDiep("Đã cập nhật lượt khám.")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Edit, Roles = "Bác sĩ,Admin")]
    public ActionResult UpdateEncounter([FromRoute(Name = "MaLanKham")] string id, [FromBody] SaveClinicEncounterRequest request)
    {
        try
        {
            var encounter = Clinic.GetEncounter(id);
            if (encounter is null) return NotFound();
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
            if ((request.Status is "Hoàn thành" or "Đã hoàn thành") && string.IsNullOrWhiteSpace(request.Symptoms))
                return BadRequest(new { message = "Vui lòng ghi triệu chứng trước khi hoàn tất lượt khám." });
            if (request.UpdatePatientProfile && (request.History.Length > 1000 || request.Allergy.Length > 1000))
                return BadRequest(new { message = "Tiền sử và dị ứng không được vượt quá 1000 ký tự." });
            request.Symptoms = request.Symptoms?.Trim() ?? "";
            request.Doctor = User.IsInRole("Admin")
                ? (string.IsNullOrWhiteSpace(request.Doctor) ? encounter.Doctor : request.Doctor.Trim())
                : CurrentDoctorName;
            return UpdatedResponse(() => Clinic.UpdateEncounter(id, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật lượt khám.");
        }
    }

    [HttpDelete("lankham/{MaLanKham}")]
    [ThongDiep("Đã xóa lượt khám.")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Delete, Roles = "Admin")]
    public ActionResult DeleteEncounter([FromRoute(Name = "MaLanKham")] string id)
    {
        try
        {
            return DeletedResponse(() => Clinic.DeleteEncounter(id));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xóa lượt khám.");
        }
    }

    [HttpGet("benhnhan/{MaBenhNhan}/canlamsang")]
    [ThongDiep("Tải chỉ định cận lâm sàng thành công.")]
    [PermissionAuthorize("Khám bệnh", Roles = "Bác sĩ,Admin")]
    public ActionResult<IReadOnlyList<ClinicClinicalTestModel>> GetClinicalTests([FromRoute(Name = "MaBenhNhan")] string patientId)
    {
        try
        {
            if (Clinic.GetPatient(patientId) is null) return NotFound();
            if (BenhNhanCuaBacSi() is not { } cuaToi) return Ok(Clinic.GetClinicalTests(patientId));
            if (!cuaToi.Contains(patientId)) return Forbid();
            // Chỉ trả chỉ định thuộc lượt khám do chính bác sĩ này khám.
            var luotCuaToi = Clinic.GetEncounters(null, null, patientId, CurrentDoctorFilter).Select(x => x.Id).ToHashSet();
            return Ok(Clinic.GetClinicalTests(patientId).Where(x => luotCuaToi.Contains(x.EncounterId)).ToList());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy kết quả cận lâm sàng.");
        }
    }

    [HttpPost("canlamsang")]
    [ThongDiep("Đã thêm chỉ định cận lâm sàng.")]
    [PermissionAuthorize("Khám bệnh", PermissionAction.Create, Roles = "Bác sĩ,Admin")]
    public ActionResult CreateClinicalTest([FromBody] CreateClinicClinicalTestRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.EncounterId)
                || string.IsNullOrWhiteSpace(request.Type) || request.Price < 0)
                return BadRequest(new { message = "Bệnh nhân, lượt khám, loại xét nghiệm và giá hợp lệ là bắt buộc." });
            if (Clinic.GetPatient(request.PatientId) is null) return NotFound(new { message = "Không tìm thấy bệnh nhân." });
            var encounter = Clinic.GetEncounter(request.EncounterId);
            if (encounter is null) return NotFound(new { message = "Không tìm thấy lượt khám." });
            if (!string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
                return BadRequest(new { message = "Lượt khám không thuộc bệnh nhân đã chọn." });
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
            Clinic.CreateClinicalTest(request, CurrentDoctorName);
            return StatusCode(StatusCodes.Status201Created);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thêm chỉ định cận lâm sàng.");
        }
    }

    private string CurrentDoctorName
        => User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
}
