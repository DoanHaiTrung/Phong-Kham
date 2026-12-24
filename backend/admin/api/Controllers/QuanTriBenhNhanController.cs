using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

/// <summary>Quản trị viên tạo và cập nhật hồ sơ bệnh nhân.</summary>
[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/quantri/benhnhan")]
public sealed class QuanTriBenhNhanController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    [HttpPost]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Create)]
    public ActionResult Create([FromBody] SaveClinicPatientRequest request)
        => CreatedResponse(() => Clinic.CreatePatient(request));

    [HttpPut("{id}")]
    [PermissionAuthorize("Bệnh nhân", PermissionAction.Edit)]
    public ActionResult Update(string id, [FromBody] SaveClinicPatientRequest request)
        => UpdatedResponse(() => Clinic.UpdatePatient(id, request));
}
