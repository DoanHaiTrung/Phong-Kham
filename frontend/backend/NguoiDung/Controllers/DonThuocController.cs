using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.API;
using PhongKham.BLL;
using PhongKham.Model;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class DonThuocController(IClinicBusiness clinic) : ControllerNenPhongKham(clinic)
{
    // Nhân viên chuyên môn xem danh sách đơn thuốc.
    [HttpGet("donthuoc/getall")]
    [ThongDiep("Tải danh sách đơn thuốc thành công.")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<IReadOnlyList<ClinicPrescriptionModel>> GetPrescriptions()
    {
        try
        {
            var prescriptions = Clinic.GetPrescriptions();
            if (User.IsInRole("Bác sĩ"))
                prescriptions = prescriptions.Where(item => IsCurrentDoctor(item.Doctor)).ToList();
            return Ok(prescriptions);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách đơn thuốc.");
        }
    }

    // Lễ tân chỉ thấy các đơn đang chờ thu phí, không cần quyền xem toàn bộ đơn thuốc.
    [HttpGet("donthuoc/choketien")]
    [ThongDiep("Tải danh sách chờ thu phí thành công.")]
    [PermissionAuthorize("Hóa đơn", Roles = "Lễ tân,Admin")]
    public ActionResult<IReadOnlyList<ClinicPrescriptionModel>> GetPrescriptionsAwaitingPayment()
    {
        try
        {
            return Ok(Clinic.GetPrescriptions()
                .Where(item => (item.Status is "Đã cấp phát" or "Chưa cấp" or "Chờ thuốc")
                    && item.PaymentStatus is not ("Đã thanh toán" or "Đã thu dịch vụ")).ToList());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh sách đơn thuốc chờ thu phí.");
        }
    }

    [HttpGet("donthuoc/count")]
    [ThongDiep("Đã đếm số đơn thuốc.")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<long> GetPrescriptionCount()
    {
        try
        {
            return Ok(Clinic.CountPrescriptions(CurrentDoctorFilter));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể đếm đơn thuốc.");
        }
    }

    // Trả thông tin và dòng thuốc của một đơn.
    [HttpGet("donthuoc/{MaDonThuoc}")]
    [ThongDiep("Tải đơn thuốc thành công.")]
    [PermissionAuthorize("Đơn thuốc")]
    public ActionResult<ClinicPrescriptionModel> GetPrescription([FromRoute(Name = "MaDonThuoc")] string id)
    {
        try
        {
            var prescription = Clinic.GetPrescription(id);
            if (prescription is null) return NotFound();
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(prescription.Doctor)) return Forbid();
            return Ok(prescription);
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy thông tin đơn thuốc.");
        }
    }

    // Bác sĩ tạo đơn thuốc có ít nhất một dòng thuốc.
    [HttpPost("donthuoc")]
    [ThongDiep("Đã thêm đơn thuốc.")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Create, Roles = "Bác sĩ,Admin")]
    public ActionResult CreatePrescription([FromBody] CreateClinicPrescriptionRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PatientId) || string.IsNullOrWhiteSpace(request.EncounterId)
                || request.Items is null || request.Items.Count == 0
                || request.Items.Any(item => string.IsNullOrWhiteSpace(item.DrugId)
                    || item.Quantity <= 0 || item.Days <= 0
                    || string.IsNullOrWhiteSpace(item.Dosage) || string.IsNullOrWhiteSpace(item.Route)))
                return BadRequest(new { message = "Bệnh nhân, lượt khám và ít nhất một dòng thuốc hợp lệ là bắt buộc." });

            var encounter = Clinic.GetEncounter(request.EncounterId);
            if (encounter is null || !string.Equals(encounter.PatientCode, request.PatientId, StringComparison.Ordinal))
                return BadRequest(new { message = "Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn." });
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(encounter.Doctor)) return Forbid();
            if (encounter.Status is "Hoàn thành" or "Đã hoàn thành")
                return Conflict(new { message = "Lượt khám đã hoàn tất, không thể kê thêm đơn thuốc." });
            if (string.IsNullOrWhiteSpace(encounter.Symptoms) || string.IsNullOrWhiteSpace(encounter.Diagnosis))
                return Conflict(new { message = "Bác sĩ cần lưu triệu chứng và kết luận khám trước khi kê đơn." });
            if (Clinic.GetPrescriptions(request.PatientId).Any(item => item.EncounterId == request.EncounterId))
                return Conflict(new { message = "Lượt khám đã có đơn thuốc; chỉ được sửa đơn hiện có." });
            if (Clinic.GetInvoices(request.PatientId, null, null, null, null).Any(invoice => invoice.EncounterId == request.EncounterId))
                return Conflict(new { message = "Lượt khám đã có hóa đơn và không thể nhận thêm đơn thuốc." });

            request.Doctor = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Bác sĩ";
            Clinic.CreatePrescription(request);
            return StatusCode(StatusCodes.Status201Created, new { success = true });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể tạo đơn thuốc.");
        }
    }

    [HttpPut("donthuoc/{MaDonThuoc}")]
    [ThongDiep("Đã cập nhật đơn thuốc.")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Edit, Roles = "Bác sĩ,Admin")]
    public ActionResult UpdatePrescription([FromRoute(Name = "MaDonThuoc")] string id, [FromBody] CreateClinicPrescriptionRequest request)
    {
        try
        {
            if (request.Items is null || request.Items.Count == 0
                || request.Items.Any(item => string.IsNullOrWhiteSpace(item.DrugId)
                    || item.Quantity <= 0 || item.Days <= 0
                    || string.IsNullOrWhiteSpace(item.Dosage) || string.IsNullOrWhiteSpace(item.Route)))
                return BadRequest(new { message = "Đơn thuốc phải có ít nhất một dòng thuốc hợp lệ." });

            var current = Clinic.GetPrescription(id);
            if (current is null) return NotFound();
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(current.Doctor)) return Forbid();
            if (current.Status is not ("Chờ cấp phát" or "Cần đổi thuốc") || current.PaymentStatus == "Đã thanh toán")
                return Conflict(new { message = $"Không sửa được đơn {id}: trạng thái '{current.Status}', thanh toán '{current.PaymentStatus}'. Chỉ sửa đơn 'Chờ cấp phát' hoặc 'Cần đổi thuốc' chưa thu tiền thuốc." });
            return UpdatedResponse(() => Clinic.UpdatePrescription(id, request));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cập nhật đơn thuốc.");
        }
    }

    [HttpDelete("donthuoc/{MaDonThuoc}")]
    [ThongDiep("Đã xóa đơn thuốc.")]
    [PermissionAuthorize("Đơn thuốc", PermissionAction.Delete, Roles = "Admin")]
    public ActionResult DeletePrescription([FromRoute(Name = "MaDonThuoc")] string id)
    {
        try
        {
            var current = Clinic.GetPrescription(id);
            if (current is null) return NotFound();
            return DeletedResponse(() => Clinic.DeletePrescription(id));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xóa đơn thuốc.");
        }
    }

    [HttpPost("donthuoc/{MaDonThuoc}/capphat")]
    [ThongDiep("Đã cấp phát thuốc.")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit, Roles = "Dược sĩ,Admin")]
    public ActionResult DispensePrescription([FromRoute(Name = "MaDonThuoc")] string id)
    {
        try
        {
            var prescription = Clinic.GetPrescription(id);
            if (prescription is null) return NotFound();
            if (prescription.Status is not ("Chờ cấp phát" or "Chờ thuốc"))
                return Conflict(new { message = "Đơn thuốc không còn ở trạng thái chờ cấp phát." });
            var pharmacist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
            try
            {
                Clinic.DispensePrescription(id, pharmacist);
                // Trả trạng thái thực tế trong CSDL, không tự giả định thủ tục đã ghi đúng.
                var status = Clinic.GetPrescription(id)?.Status;
                if (status != "Đã cấp phát")
                    return Conflict(new { status, message = $"Đã gọi cấp phát nhưng CSDL đang lưu trạng thái '{status}'. Kiểm tra sp_DonThuoc_CapPhat." });
                return Ok(new { status, message = "Đã kiểm tra tồn kho và cấp đủ thuốc." });
            }
            catch (InvalidOperationException error)
            {
                // Phải phát đủ cả đơn: thiếu thuốc thì không đổi trạng thái, dược sĩ chọn hướng xử lý.
                var shortages = Clinic.GetPrescriptionShortages(id);
                if (shortages.Count > 0) return Conflict(new { message = "Kho không đủ thuốc để phát cả đơn.", shortages });
                return Conflict(new { message = PhongKham.API.Middleware.ClinicExceptionHandler.LyDoSql(error) ?? "Không thể cấp phát đơn thuốc." });
            }
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể cấp phát thuốc.");
        }
    }

    [HttpGet("donthuoc/{MaDonThuoc}/thieuthuoc")]
    [ThongDiep("Tải danh sách thuốc còn thiếu thành công.")]
    [PermissionAuthorize("Đơn thuốc", Roles = "Dược sĩ,Bác sĩ,Admin")]
    public ActionResult<IReadOnlyList<DrugShortageModel>> GetShortages([FromRoute(Name = "MaDonThuoc")] string id)
    {
        try
        {
            var prescription = Clinic.GetPrescription(id);
            if (prescription is null) return NotFound();
            if (User.IsInRole("Bác sĩ") && !IsCurrentDoctor(prescription.Doctor)) return Forbid();
            return Ok(Clinic.GetPrescriptionShortages(id));
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể kiểm tra tồn kho.");
        }
    }

    // Khi thiếu thuốc: chờ nhập, trả bác sĩ đổi thuốc, hoặc bệnh nhân mua ngoài cả đơn.
    [HttpPost("donthuoc/{MaDonThuoc}/xulythieu")]
    [ThongDiep("Đã xử lý đơn thiếu thuốc.")]
    [PermissionAuthorize("Kho thuốc", PermissionAction.Edit, Roles = "Dược sĩ,Admin")]
    public ActionResult HandleShortage([FromRoute(Name = "MaDonThuoc")] string id, [FromBody] HandleShortageRequest request)
    {
        try
        {
            var prescription = Clinic.GetPrescription(id);
            if (prescription is null) return NotFound();
            if (prescription.Status is not ("Chờ cấp phát" or "Chờ thuốc" or "Cần đổi thuốc"))
                return Conflict(new { message = "Đơn thuốc đã được xử lý." });
            var pharmacist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Dược sĩ";
            try
            {
                var action = (request.Action ?? "").Trim().ToLowerInvariant() switch
                {
                    "cho" or "chờ thuốc" or "chờ nhập thuốc" => "cho",
                    "doithuoc" or "cần đổi thuốc" or "đổi thuốc" => "doithuoc",
                    "muangoai" or "mua ngoài" => "muangoai",
                    _ => ""
                };
                switch (action)
                {
                    case "cho":
                        Clinic.SetPrescriptionWaiting(id, "Chờ thuốc", pharmacist);
                        return Ok(new { status = "Chờ thuốc", message = "Đơn chờ thuốc tối đa 7 ngày. Lễ tân chỉ thu tiền dịch vụ; bệnh nhân được báo khi đủ thuốc." });
                    case "doithuoc":
                        Clinic.SetPrescriptionWaiting(id, "Cần đổi thuốc", pharmacist);
                        return Ok(new { status = "Cần đổi thuốc", message = "Đã trả đơn cho bác sĩ đổi thuốc." });
                    case "muangoai":
                        Clinic.MarkPrescriptionNotDispensed(id, pharmacist);
                        return Ok(new { status = "Chưa cấp", message = "Đã đóng đơn. In đơn cho bệnh nhân mua ngoài." });
                    default:
                        return BadRequest(new { message = "Vui lòng chọn cách xử lý: Chờ thuốc, Cần đổi thuốc hoặc Mua ngoài." });
                }
            }
            catch (InvalidOperationException error)
            {
                return Conflict(new { message = error.Message.Contains("50102", StringComparison.Ordinal) ? "Đơn thuốc không còn ở trạng thái xử lý được." : "Không thể cập nhật đơn thuốc." });
            }
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể xử lý đơn thiếu thuốc.");
        }
    }

    [HttpPost("donthuoc/{MaDonThuoc}/thanhtoan")]
    [ThongDiep("Thanh toán thành công.")]
    [PermissionAuthorize("Hóa đơn", PermissionAction.Edit, Roles = "Lễ tân,Admin")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public ActionResult SettlePrescription([FromRoute(Name = "MaDonThuoc")] string id, [FromBody] SettleClinicPrescriptionRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.PaymentMethod))
                return BadRequest(new { message = "Phương thức thanh toán là bắt buộc." });
            var prescription = Clinic.GetPrescription(id);
            if (prescription is null) return NotFound();
            if (prescription.PaymentStatus is "Đã thanh toán" or "Đã thu dịch vụ")
                return Conflict(new { message = "Đơn thuốc đã được thanh toán." });
            if (prescription.Status is not ("Đã cấp phát" or "Chưa cấp" or "Chờ thuốc"))
                return Conflict(new { message = "Dược sĩ phải xác nhận đã cấp hoặc ghi nhận chưa cấp trước khi chuyển lễ tân thu phí." });
            var receptionist = User.FindFirst("display_name")?.Value ?? User.Identity?.Name ?? "Lễ tân";
            string invoiceId;
            try { invoiceId = Clinic.SettlePrescription(id, request.PaymentMethod.Trim(), receptionist); }
            catch (InvalidOperationException error) { return Conflict(new { message = PhongKham.API.Middleware.ClinicExceptionHandler.LyDoSql(error) ?? "Không thể thu tiền đơn thuốc." }); }
            return Ok(new { invoiceId, invoice = Clinic.GetInvoice(invoiceId) });
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể thanh toán đơn thuốc.");
        }
    }

}
