using PhongKham.DAL.Helper;
using PhongKham.Model;
using Newtonsoft.Json;
using System;
using System.Collections.Generic;
using System.Data;
using System.Diagnostics;
using System.Linq;

namespace PhongKham.DAL;

public sealed class ClinicRepository : IClinicRepository
{
    private readonly IDatabaseHelper _database;

    public ClinicRepository(IDatabaseHelper database)
    {
        _database = database;
    }

    public List<ClinicAppointmentModel> GetAppointments(string? patientId = null, string? doctor = null)
    {
        var table = Execute("sp_LichHen_DanhSach", "@MaBenhNhan", patientId,
            "@TuNgay", null, "@DenNgay", null, "@BacSi", doctor);
        return table.ConvertTo<ClinicAppointmentModel>().ToList()
            .Select(MarkAppointmentTimeAsUtc).ToList();
    }

    public ClinicAppointmentModel? GetAppointment(string id)
    {
        var appointment = Execute("sp_LichHen_ChiTiet", "@MaLichHen", id)
            .ConvertTo<ClinicAppointmentModel>().FirstOrDefault();
        return appointment is null ? null : MarkAppointmentTimeAsUtc(appointment);
    }

    public List<ClinicDoctorDirectoryModel> GetDoctorDirectory(string? specialty = null)
        => Execute("sp_Clinic_BacSiChuyenKhoa_DanhSach", "@ChuyenKhoa", specialty)
            .ConvertTo<ClinicDoctorDirectoryModel>().ToList();

    public List<ClinicDoctorScheduleModel> GetDoctorSchedules(string? accountId = null)
        => Execute("sp_Clinic_BacSiLichLamViec_DanhSach", "@MaTaiKhoan", accountId)
            .ConvertTo<ClinicDoctorScheduleModel>().ToList();

    public List<ClinicAppointmentSlotModel> GetAvailableAppointmentSlots(DateOnly date, string specialty, string? doctor = null)
        => Execute("sp_Clinic_LichHen_KhungGio", "@Ngay", date.ToDateTime(TimeOnly.MinValue),
            "@ChuyenKhoa", specialty, "@BacSi", doctor)
            .ConvertTo<ClinicAppointmentSlotModel>().ToList()
            .Select(slot => { slot.StartAt = DateTime.SpecifyKind(slot.StartAt, DateTimeKind.Utc); return slot; }).ToList();

    public bool SaveDoctorProfile(string accountId, SaveClinicDoctorProfileRequest request)
        => ExecuteWrite("sp_Clinic_BacSiChuyenKhoa_CapNhat", "@MaTaiKhoan", accountId,
            "@ChuyenKhoa", request.Specialty.Trim(), "@HoSo", request.Profile?.Trim());

    public bool SaveDoctorSchedule(string accountId, SaveClinicDoctorScheduleRequest request)
        => ExecuteWrite("sp_Clinic_BacSiLichLamViec_CapNhat", "@MaTaiKhoan", accountId,
            "@DanhSachJson", JsonConvert.SerializeObject(request.Days));

    public bool UpdatePatientAppointment(string id, string patientId, SaveClinicAppointmentRequest request)
        => ExecuteWrite("sp_Clinic_LichHen_BenhNhanDoiLich", "@MaLichHen", id, "@MaBenhNhan", patientId,
            "@BacSi", request.Doctor, "@ChuyenKhoa", request.Specialty, "@ThoiGianHen", request.StartAt,
            "@LyDoKham", request.Reason);

    public bool CheckInAppointment(string id) => ExecuteWrite("sp_Clinic_LichHen_CheckIn", "@MaLichHen", id);
    public bool MarkAppointmentNoShow(string id) => ExecuteWrite("sp_Clinic_LichHen_KhongDen", "@MaLichHen", id);

    /// <summary>SQL datetime2 stores clinic timestamps without an offset; app requests persist them in UTC.</summary>
    private static ClinicAppointmentModel MarkAppointmentTimeAsUtc(ClinicAppointmentModel appointment)
    {
        appointment.StartAt = DateTime.SpecifyKind(appointment.StartAt, DateTimeKind.Utc);
        return appointment;
    }

    public ClinicPagedResponse<ClinicPatientModel> GetPatients(int page, int pageSize)
    {
        var table = Execute("sp_BenhNhan_DanhSach", "@Trang", page, "@KichThuocTrang", pageSize);
        var items = table.ConvertTo<ClinicPatientModel>().ToList();
        var total = table.Rows.Count == 0 ? 0 : Convert.ToInt64(table.Rows[0]["TotalItems"]);
        return new ClinicPagedResponse<ClinicPatientModel> { Items = items, TotalItems = total, Page = page, PageSize = pageSize };
    }

    public ClinicPatientModel? GetPatient(string id)
    {
        return Execute("sp_BenhNhan_ChiTiet", "@MaBenhNhan", id)
            .ConvertTo<ClinicPatientModel>().FirstOrDefault();
    }

    public List<ClinicPatientHistoryModel> GetPatientHistory(string patientId)
    {
        return Execute("sp_BenhNhan_LichSu", "@MaBenhNhan", patientId)
            .ConvertTo<ClinicPatientHistoryModel>().ToList();
    }

    public List<ClinicClinicalTestModel> GetClinicalTests(string patientId, string? encounterId = null)
    {
        return Execute("sp_CanLamSang_DanhSachTheoBenhNhan", "@MaBenhNhan", patientId, "@MaLanKham", encounterId)
            .ConvertTo<ClinicClinicalTestModel>().ToList();
    }

    public ClinicClinicalTestModel? GetClinicalTest(string id)
        => Execute("sp_CanLamSang_ChiTiet", "@MaCanLamSang", id)
            .ConvertTo<ClinicClinicalTestModel>().FirstOrDefault();

    public bool CreateClinicalTest(CreateClinicClinicalTestRequest request, string doctor)
        => ExecuteWrite("sp_CanLamSang_TaoChiDinh", "@MaBenhNhan", request.PatientId,
            "@MaLanKham", request.EncounterId, "@LoaiXetNghiem", request.Type,
            "@ChiDinh", request.Order, "@Gia", request.Price, "@BacSi", doctor);

    public bool UpdateClinicalTestResult(string id, UpdateClinicClinicalTestResultRequest request, string actor, string? doctor)
        => ExecuteWrite("sp_CanLamSang_CapNhatKetQua", "@MaCanLamSang", id,
            "@MaBenhNhan", request.PatientId, "@MaLanKham", request.EncounterId,
            "@KetQua", request.Result, "@DonVi", request.Unit, "@TepKetQua", request.ResultFile,
            "@NguoiThucHien", actor, "@BacSi", doctor);

    public List<ClinicDrugModel> GetDrugs()
    {
        return Execute("sp_Thuoc_DanhSach").ConvertTo<ClinicDrugModel>().ToList();
    }

    public List<ClinicDrugLotModel> GetDrugLots()
        => Execute("sp_KhoLo_DanhSach").ConvertTo<ClinicDrugLotModel>().ToList();

    public List<ClinicInventoryAlertModel> GetDrugStockAlerts()
        => Execute("sp_Kho_CanhBao").ConvertTo<ClinicInventoryAlertModel>().ToList();

    public long CountDrugs()
    {
        var result = Execute("sp_Thuoc_Dem");
        return result.Rows.Count == 0 ? 0 : Convert.ToInt64(result.Rows[0]["Total"]);
    }

    public ClinicDrugModel? GetDrug(string id)
    {
        return Execute("sp_Thuoc_ChiTiet", "@MaThuoc", id)
            .ConvertTo<ClinicDrugModel>().FirstOrDefault();
    }

    public List<ClinicEncounterModel> GetEncounters(string? keyword = null, string? status = null, string? patientId = null, string? doctor = null)
    {
        return Execute("sp_LanKham_DanhSach", "@TuKhoa", keyword, "@TrangThai", status, "@MaBenhNhan", patientId, "@BacSi", doctor ?? string.Empty)
            .ConvertTo<ClinicEncounterModel>().ToList();
    }

    public ClinicEncounterModel? GetEncounter(string id)
    {
        return Execute("sp_LanKham_ChiTiet", "@MaLanKham", id)
            .ConvertTo<ClinicEncounterModel>().FirstOrDefault();
    }

    public List<ClinicPrescriptionModel> GetPrescriptions(string? patientId = null)
    {
        var table = string.IsNullOrWhiteSpace(patientId)
            ? Execute("sp_DonThuoc_DanhSach")
            : Execute("sp_DonThuoc_DanhSachTheoBenhNhan", "@MaBenhNhan", patientId);
        return table.ConvertTo<ClinicPrescriptionModel>().ToList();
    }

    public List<ClinicPrescriptionModel> SearchPrescriptionsByCode(string code)
    {
        var table = Execute("sp_DonThuoc_DanhSach", "@TuKhoa", code);
        return table.ConvertTo<ClinicPrescriptionModel>().ToList();
    }

    public long CountPrescriptions(string? doctor = null)
    {
        var result = Execute("sp_DonThuoc_Dem", "@BacSi", doctor);
        return result.Rows.Count == 0 ? 0 : Convert.ToInt64(result.Rows[0]["Total"]);
    }

    public ClinicPrescriptionModel? GetPrescription(string id)
    {
        var error = string.Empty;
        var dataSet = _database.ExecuteSProcedureReturnDataset(
            out error, "sp_DonThuoc_ChiTiet", "@MaDonThuoc", id);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        if (dataSet.Tables.Count == 0) return null;

        var prescription = dataSet.Tables[0].ConvertTo<ClinicPrescriptionModel>().FirstOrDefault();
        if (prescription is null) return null;
        prescription.Items = dataSet.Tables.Count > 1
            ? dataSet.Tables[1].ConvertTo<ClinicPrescriptionItemModel>().ToList()
            : new List<ClinicPrescriptionItemModel>();
        return prescription;
    }

    public bool CreatePrescription(CreateClinicPrescriptionRequest request)
    {
        var json = JsonConvert.SerializeObject(request.Items);
        var error = _database.ExecuteSProcedureWithTransaction(
            "sp_DonThuoc_Tao",
            "@MaLanKham", request.EncounterId,
            "@MaBenhNhan", request.PatientId,
            "@BacSi", request.Doctor,
            "@ChanDoan", request.Diagnosis,
            "@LoiDan", request.Instructions,
            "@DanhSachThuocJson", json);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return true;
    }

    public bool UpdatePrescription(string id, CreateClinicPrescriptionRequest request)
    {
        var json = JsonConvert.SerializeObject(request.Items);
        return ExecuteWrite("sp_DonThuoc_Sua", "@MaDonThuoc", id, "@ChanDoan", request.Diagnosis,
            "@LoiDan", request.Instructions, "@DanhSachThuocJson", json);
    }

    public bool DeletePrescription(string id) => ExecuteWrite("sp_DonThuoc_Xoa", "@MaDonThuoc", id);

    public bool ConfirmPrescription(string id, string doctor)
        => ExecuteWrite("sp_DonThuoc_XacNhan", "@MaDonThuoc", id, "@BacSi", doctor);

    public List<ClinicInvoiceModel> GetInvoices(
        string? patientId = null, string? keyword = null, string? status = null, DateTime? from = null, DateTime? to = null)
    {
        var table = Execute("sp_HoaDon_DanhSach", "@MaBenhNhan", patientId, "@TuKhoa", keyword,
            "@TrangThai", status, "@TuNgay", from, "@DenNgay", to);
        return table.ConvertTo<ClinicInvoiceModel>().ToList();
    }

    public List<ClinicUncollectedEncounterModel> GetUncollectedEncounters()
        => Execute("sp_HoaDon_LuotKhamChuaThu").ConvertTo<ClinicUncollectedEncounterModel>().ToList();

    public List<ClinicConsultationFeeModel> GetConsultationFees()
        => Execute("sp_BangGiaKham_DanhSach").ConvertTo<ClinicConsultationFeeModel>().ToList();

    public bool CreateConsultationFee(string? doctor, string? specialty, decimal price)
        => ExecuteWrite("sp_BangGiaKham_Them", "@BacSi", doctor, "@ChuyenKhoa", specialty, "@DonGia", price);

    public ClinicSandboxCheckoutModel? CreateSandboxCheckout(string invoiceId, string paymentId)
        => Execute("sp_HoaDon_SandboxCheckout", "@MaHoaDon", invoiceId, "@PaymentId", paymentId)
            .ConvertTo<ClinicSandboxCheckoutModel>().FirstOrDefault();

    public bool ProcessSandboxWebhook(ClinicSandboxWebhookRequest request)
        => ExecuteWrite("sp_HoaDon_SandboxWebhook", "@EventId", request.EventId, "@PaymentId", request.PaymentId,
            "@MaHoaDon", request.InvoiceId, "@SoTien", request.Amount, "@TrangThai", request.Status);

    public ClinicPagedResponse<ClinicInvoiceModel> GetInvoicesPage(
        int page, int pageSize, string? keyword = null, string? status = null, DateTime? from = null, DateTime? to = null)
    {
        var table = Execute("sp_HoaDon_DanhSach", "@MaBenhNhan", null, "@TuKhoa", keyword,
            "@TrangThai", status, "@TuNgay", from, "@DenNgay", to,
            "@Trang", page, "@KichThuocTrang", pageSize);
        var items = table.ConvertTo<ClinicInvoiceModel>().ToList();
        var total = table.Rows.Count == 0 ? 0 : Convert.ToInt64(table.Rows[0]["TotalItems"]);
        return new ClinicPagedResponse<ClinicInvoiceModel>
        {
            Items = items,
            TotalItems = total,
            Page = page,
            PageSize = pageSize
        };
    }

    public ClinicInvoiceModel? GetInvoice(string id)
    {
        var error = string.Empty;
        var dataSet = _database.ExecuteSProcedureReturnDataset(out error, "sp_HoaDon_ChiTiet", "@MaHoaDon", id);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        var invoice = dataSet.Tables.Count == 0
            ? null
            : dataSet.Tables[0].ConvertTo<ClinicInvoiceModel>().FirstOrDefault();
        if (invoice is not null && dataSet.Tables.Count > 1)
            invoice.Items = dataSet.Tables[1].ConvertTo<ClinicInvoiceItemModel>().ToList();
        return invoice;
    }

    public string CreateInvoice(CreateClinicInvoiceRequest request)
    {
        var error = string.Empty;
        var result = _database.ExecuteSProcedureReturnDataTable(out error, "usp_HoaDon_Tao",
            "@MaBenhNhan", request.PatientId, "@MaLanKham", request.EncounterId, "@TienKham", request.ExaminationFee);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return result.Rows.Count == 0 ? throw new InvalidOperationException("Invoice creation returned no identifier.")
            : Convert.ToString(result.Rows[0]["Id"]) ?? throw new InvalidOperationException("Invoice creation returned an empty identifier.");
    }

    public bool PayInvoice(string id, string paymentMethod, string actor)
        => ExecuteWrite("sp_HoaDon_ThanhToan", "@MaHoaDon", id,
            "@PhuongThucThanhToan", paymentMethod, "@NguoiThucHien", actor);

    public bool RefundInvoice(string id, RefundClinicInvoiceRequest request, string actor)
        => ExecuteWrite("sp_HoaDon_HoanTien", "@MaHoaDon", id, "@SoTien", request.Amount,
            "@PhuongThuc", request.PaymentMethod, "@LyDo", request.Reason, "@NguoiThucHien", actor);

    public bool ApproveInvoiceDiscount(string id, ApproveClinicInvoiceDiscountRequest request, string approver)
        => ExecuteWrite("sp_HoaDon_DuyetGiamGia", "@MaHoaDon", id, "@TienGiam", request.Amount,
            "@LyDo", request.Reason, "@NguoiDuyet", approver);

    public bool DispensePrescription(string id, string pharmacist)
        => ExecuteWrite("sp_DonThuoc_CapPhat", "@MaDonThuoc", id, "@NguoiThucHien", pharmacist);
    public bool ReturnPrescriptionToDoctor(string id, string reason, string pharmacist)
        => ExecuteWrite("sp_DonThuoc_TraLaiBacSi", "@MaDonThuoc", id, "@LyDo", reason, "@NguoiThucHien", pharmacist);

    public bool AccountExists(string identity)
    {
        var error = "";
        var result = _database.ExecuteScalarSProcedure(out error, "sp_TaiKhoan_KiemTra", "@Identity", identity);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return Convert.ToInt32(result ?? 0) > 0;
    }

    public ClinicAuthenticatedAccount? GetAccountForAuthentication(string username)
    {
        return Execute("sp_TaiKhoan_DangNhap", "@TenDangNhap", username)
            .ConvertTo<ClinicAuthenticatedAccount>().FirstOrDefault();
    }

    public ClinicUserProfileModel? GetUserProfile(string accountId)
        => Execute("sp_TaiKhoan_HoSoCaNhan", "@MaTaiKhoan", accountId)
            .ConvertTo<ClinicUserProfileModel>().FirstOrDefault();

    public bool UpdateUserAvatar(string accountId, string avatarDataUrl)
        => ExecuteWrite("sp_TaiKhoan_CapNhatAnhDaiDien", "@MaTaiKhoan", accountId,
            "@AvatarDataUrl", avatarDataUrl);

    public bool UpdatePasswordHash(string accountId, string passwordHash)
        => ExecuteWrite("sp_TaiKhoan_CapNhatMatKhauHash", "@MaTaiKhoan", accountId, "@PasswordHash", passwordHash);
    public bool RegisterPatient(ClinicPatientRegistrationRequest request, string passwordHash)
        => ExecuteWrite("sp_TaiKhoan_DangKyBenhNhan", "@HoTen", request.Name.Trim(), "@Email", request.Email.Trim(),
            "@SoDienThoai", request.Phone.Trim(), "@TenDangNhap", request.Username.Trim(), "@PasswordHash", passwordHash);
    public bool QueuePasswordReset(string email, string codeHash, string code, DateTime expiresAt)
    {
        var result = Execute("sp_TaiKhoan_TaoMaDatLaiMatKhauTheoEmail", "@Email", email, "@CodeHash", codeHash,
            "@Code", code, "@ExpiresAt", expiresAt);
        return result.Rows.Count > 0 && Convert.ToBoolean(result.Rows[0]["EmailExists"]);
    }
    public bool QueuePasswordResetByPhone(string phone, string codeHash, string code, DateTime expiresAt)
    {
        var result = Execute("sp_TaiKhoan_TaoMaDatLaiMatKhauTheoSoDienThoai", "@Phone", phone, "@CodeHash", codeHash,
            "@Code", code, "@ExpiresAt", expiresAt);
        return result.Rows.Count > 0 && Convert.ToBoolean(result.Rows[0]["PhoneExists"]);
    }
    public bool ResetPassword(string tokenHash, string passwordHash)
        => ExecuteWrite("sp_TaiKhoan_DatLaiMatKhau", "@TokenHash", tokenHash, "@PasswordHash", passwordHash);
    public bool IsPasswordResetCodeValid(string? email, string? phone, string codeHash)
    {
        var result = Execute("sp_TaiKhoan_XacMinhMaDatLaiMatKhau", "@Email", email, "@Phone", phone, "@CodeHash", codeHash);
        return result.Rows.Count > 0 && Convert.ToBoolean(result.Rows[0]["IsValid"]);
    }
    public bool ResetPasswordByCode(string? email, string? phone, string codeHash, string passwordHash)
    {
        var result = Execute("sp_TaiKhoan_DatLaiMatKhauBangMa", "@Email", email, "@Phone", phone,
            "@CodeHash", codeHash, "@PasswordHash", passwordHash);
        return result.Rows.Count > 0 && Convert.ToBoolean(result.Rows[0]["PasswordChanged"]);
    }
    public List<ClinicNotificationModel> GetPendingNotifications()
        => Execute("sp_ThongBao_LayChoGui").ConvertTo<ClinicNotificationModel>().ToList();
    public bool MarkNotificationSent(long id, bool sent)
        => ExecuteDirectWrite("sp_ThongBao_CapNhatTrangThai", "@MaThongBao", id, "@GuiThanhCong", sent);
    public bool DispatchDueReminders()
        // The stored procedure manages its own transaction. Starting a second
        // transaction here only adds a round-trip before the queue can be processed.
        => ExecuteDirectWrite("sp_LichHenNhac_DayVaoHangDoi");

    public List<ClinicAccountModel> GetPermissionAccounts()
    {
        return Execute("sp_PhanQuyen_DanhSachTaiKhoan").ConvertTo<ClinicAccountModel>().ToList();
    }

    public List<ClinicStaffModel> GetStaff()
        => Execute("sp_NhanVien_DanhSach").ConvertTo<ClinicStaffModel>().ToList();

    public bool CreateStaff(SaveClinicStaffRequest request)
        => ExecuteWrite("sp_NhanVien_Them", "@MaTaiKhoan", request.AccountId, "@HoTen", request.Name,
            "@Email", request.Email, "@SoDienThoai", request.Phone, "@ChucDanh", request.Position,
            "@BoPhan", request.Department, "@NgayVaoLam", request.StartDate, "@DangLamViec", request.IsWorking);

    public bool UpdateStaff(string accountId, SaveClinicStaffRequest request)
        => ExecuteWrite("sp_NhanVien_Sua", "@MaTaiKhoan", accountId, "@HoTen", request.Name,
            "@Email", request.Email, "@SoDienThoai", request.Phone, "@ChucDanh", request.Position,
            "@BoPhan", request.Department, "@NgayVaoLam", request.StartDate, "@DangLamViec", request.IsWorking);

    public bool DeleteStaff(string accountId)
        => ExecuteWrite("sp_NhanVien_Xoa", "@MaTaiKhoan", accountId);

    public bool SetAccountActive(string accountId, bool isActive, string changedBy)
        => ExecuteWrite("sp_QuanTri_TaiKhoan_CapNhatTrangThai", "@MaTaiKhoan", accountId,
            "@DangHoatDong", isActive, "@NguoiThucHien", changedBy);

    public List<ClinicPermissionModel> GetPermissions(string accountId)
    {
        return Execute("sp_PhanQuyen_ChiTiet", "@MaTaiKhoan", accountId)
            .ConvertTo<ClinicPermissionModel>().ToList();
    }

    public List<ClinicAuditLogModel> GetAuditLogs(string? keyword = null, string? action = null, DateTime? from = null, DateTime? to = null)
    {
        return Execute("sp_AuditLog_DanhSach", "@TuKhoa", keyword, "@HanhDong", action,
                "@TuNgay", from, "@DenNgay", to)
            .ConvertTo<ClinicAuditLogModel>().ToList();
    }

    public List<ClinicDoctorRevenueModel> GetDoctorRevenue(DateTime from, DateTime to)
        => Execute("sp_BaoCaoDoanhThuTheoBacSi", "@TuNgay", from.Date, "@DenNgay", to.Date)
            .ConvertTo<ClinicDoctorRevenueModel>().ToList();

    public List<ClinicDailyReportModel> GetDailyReport(DateTime? from, DateTime? to)
        => Execute("sp_BaoCao_TongHopTheoNgay", "@TuNgay", from?.Date, "@DenNgay", to?.Date)
            .ConvertTo<ClinicDailyReportModel>().ToList();

    public List<ClinicAnalysisReportModel> GetAnalysisReport(string type, DateTime from, DateTime to)
        => Execute("sp_BaoCao_DuLieuPhanTich", "@LoaiBaoCao", type, "@TuNgay", from.Date, "@DenNgay", to.Date)
            .ConvertTo<ClinicAnalysisReportModel>().ToList();

    public List<ClinicInvoiceModel> GetPaidInvoicesByPaymentDate(DateTime from, DateTime to)
        => Execute("sp_BaoCao_HoaDonTheoNgayThanhToan", "@TuNgay", from.Date, "@DenNgay", to.Date)
            .ConvertTo<ClinicInvoiceModel>().ToList();

    public bool WriteAuditLog(string actor, string action, string objectName, string? recordCode,
        string? oldValue = null, string? newValue = null, string? ipAddress = null, string? device = null)
        => ExecuteWrite("sp_AuditLog_Ghi", "@NguoiThucHien", actor, "@HanhDong", action,
            "@DoiTuong", objectName, "@MaBanGhi", recordCode, "@GiaTriCu", oldValue,
            "@GiaTriMoi", newValue, "@DiaChiIP", ipAddress, "@ThietBi", device);

    public bool UpdatePermission(string accountId, UpdateClinicPermissionRequest request)
    {
        var error = _database.ExecuteSProcedureWithTransaction(
            "sp_PhanQuyen_CapNhat", "@MaTaiKhoan", accountId,
            "@MaChucNang", request.Feature, "@DuocXem", request.CanView,
            "@DuocThem", request.CanCreate, "@DuocSua", request.CanEdit,
            "@DuocXoa", request.CanDelete);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return true;
    }

    public bool CreatePatient(SaveClinicPatientRequest r) => ExecuteWrite("usp_BenhNhan_Them", "@HoTen", r.Name, "@NgaySinh", r.DateOfBirth, "@GioiTinh", r.Gender, "@SoDienThoai", r.Phone, "@Email", r.Email, "@DiaChi", r.Address, "@TienSu", r.History, "@DiUng", r.Allergy, "@Cccd", r.GovernmentId, "@LienHeKhanCapHoTen", r.EmergencyContactName, "@LienHeKhanCapSoDienThoai", r.EmergencyContactPhone, "@DiUngMucDo", r.AllergySeverity);
    public bool ImportPatients(IReadOnlyList<SaveClinicPatientRequest> patients)
    {
        var json = JsonConvert.SerializeObject(patients);
        var error = _database.ExecuteSProcedureWithTransaction("usp_BenhNhan_NhapNhieu", "@DanhSachJson", json);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return true;
    }
    public bool UpdatePatient(string id, SaveClinicPatientRequest r) => ExecuteWrite("usp_BenhNhan_Sua", "@MaBenhNhan", id, "@HoTen", r.Name, "@NgaySinh", r.DateOfBirth, "@GioiTinh", r.Gender, "@SoDienThoai", r.Phone, "@Email", r.Email, "@DiaChi", r.Address, "@TienSu", r.History, "@DiUng", r.Allergy, "@Cccd", r.GovernmentId, "@LienHeKhanCapHoTen", r.EmergencyContactName, "@LienHeKhanCapSoDienThoai", r.EmergencyContactPhone, "@DiUngMucDo", r.AllergySeverity);
    public bool DeletePatient(string id) => ExecuteWrite("usp_BenhNhan_Xoa", "@MaBenhNhan", id);
    public bool CreateDrug(SaveClinicDrugRequest r) => ExecuteWrite("usp_Thuoc_Them", "@TenThuoc", r.Name, "@HoatChat", r.ActiveIngredient, "@HamLuong", r.Strength, "@DonViTinh", r.Unit, "@SoLuongTon", r.Stock, "@HanSuDung", r.ExpiryDate, "@DonGia", r.Price, "@DangHoatDong", r.IsActive);
    public bool UpdateDrug(string id, SaveClinicDrugRequest r) => ExecuteWrite("usp_Thuoc_Sua", "@MaThuoc", id, "@TenThuoc", r.Name, "@HoatChat", r.ActiveIngredient, "@HamLuong", r.Strength, "@DonViTinh", r.Unit, "@SoLuongTon", r.Stock, "@HanSuDung", r.ExpiryDate, "@DonGia", r.Price, "@DangHoatDong", r.IsActive);
    public bool DeleteDrug(string id) => ExecuteWrite("usp_Thuoc_Xoa", "@MaThuoc", id);
    public bool MoveDrugStock(CreateClinicStockMovementRequest request, string changedBy)
        => ExecuteWrite("usp_KhoGiaoDich_Them", "@MaThuoc", request.DrugId, "@LoaiGiaoDich", request.Type,
            "@SoLuong", request.Quantity, "@LyDo", request.Reason.Trim(), "@NguoiThucHien", changedBy,
            "@SoLo", request.BatchNumber, "@HanSuDung", request.ExpiryDate, "@DonGiaNhap", request.PurchaseUnitPrice);
    public bool CreateAppointment(SaveClinicAppointmentRequest r) => ExecuteWrite("usp_LichHen_Them", "@MaBenhNhan", r.PatientId, "@BacSi", r.Doctor, "@ChuyenKhoa", r.Specialty, "@ThoiGianHen", r.StartAt, "@LyDoKham", r.Reason, "@TrangThai", r.Status);
    public string? CreatePatientAppointment(SaveClinicAppointmentRequest r)
    {
        var result = Execute("usp_LichHen_Them", "@MaBenhNhan", r.PatientId, "@BacSi", r.Doctor,
            "@ChuyenKhoa", r.Specialty, "@ThoiGianHen", r.StartAt, "@LyDoKham", r.Reason,
            "@TrangThai", r.Status);
        return result.Rows.Count == 0 ? null : Convert.ToString(result.Rows[0]["MaLichHen"]);
    }
    public bool UpdateAppointment(string id, SaveClinicAppointmentRequest r) => ExecuteWrite("usp_LichHen_Sua", "@MaLichHen", id, "@BacSi", r.Doctor, "@ChuyenKhoa", r.Specialty, "@ThoiGianHen", r.StartAt, "@LyDoKham", r.Reason, "@TrangThai", r.Status);
    public bool DeleteAppointment(string id) => ExecuteWrite("usp_LichHen_Xoa", "@MaLichHen", id);
    public bool ConfirmAppointment(string id, string doctor) => ExecuteWrite("usp_LichHen_XacNhan", "@MaLichHen", id, "@BacSi", doctor);
    public bool ReceptionConfirmAppointment(string id) => ExecuteWrite("dbo.usp_LichHen_TiepNhanXacNhan", "@MaLichHen", id);
    public bool ReceptionRejectAppointment(string id) => ExecuteWrite("dbo.usp_LichHen_TiepNhanTuChoi", "@MaLichHen", id);
    public bool RejectAppointment(string id, string doctor, string? reason) => ExecuteWrite("usp_LichHen_TuChoi", "@MaLichHen", id, "@BacSi", doctor, "@LyDo", reason);
    public bool CreateEncounter(SaveClinicEncounterRequest r) => ExecuteWrite("usp_LanKham_Them", "@MaBenhNhan", r.PatientId, "@MaLichHen", r.AppointmentId, "@BacSi", r.Doctor, "@TrieuChung", r.Symptoms, "@ChanDoan", r.Diagnosis, "@Mach", r.Pulse, "@HuyetAp", r.BloodPressure, "@NhietDo", r.Temperature, "@LoiDan", r.Advice, "@TrangThai", r.Status, "@NhipTho", r.RespiratoryRate, "@ChieuCaoCm", r.HeightCm, "@CanNangKg", r.WeightKg, "@MaICD10", r.Icd10Code);
    public bool UpdateEncounter(string id, SaveClinicEncounterRequest r) => ExecuteWrite("usp_LanKham_HoanTat", "@MaLanKham", id, "@BacSi", r.Doctor, "@TrieuChung", r.Symptoms, "@ChanDoan", r.Diagnosis, "@Mach", r.Pulse, "@HuyetAp", r.BloodPressure, "@NhietDo", r.Temperature, "@LoiDan", r.Advice, "@TrangThai", r.Status, "@CapNhatHoSo", r.UpdatePatientProfile, "@TienSu", r.History, "@DiUng", r.Allergy, "@NguoiThucHien", r.Doctor, "@NhipTho", r.RespiratoryRate, "@ChieuCaoCm", r.HeightCm, "@CanNangKg", r.WeightKg, "@MaICD10", r.Icd10Code, "@DiUngMucDo", r.AllergySeverity);
    public bool DeleteEncounter(string id) => ExecuteWrite("usp_LanKham_Xoa", "@MaLanKham", id);

    private bool ExecuteWrite(string procedure, params object?[] parameters)
    {
        try
        {
            var error = _database.ExecuteSProcedureWithTransaction(procedure, parameters);
            if (!string.IsNullOrWhiteSpace(error))
            {
                Debug.WriteLine($"Stored procedure {procedure} failed: {error}");
                return false;
            }
            return true;
        }
        catch (Exception error)
        {
            Debug.WriteLine($"Stored procedure {procedure} failed: {error}");
            return false;
        }
    }

    private bool ExecuteDirectWrite(string procedure, params object?[] parameters)
    {
        try
        {
            var error = _database.ExecuteSProcedure(procedure, parameters);
            if (!string.IsNullOrWhiteSpace(error))
            {
                Debug.WriteLine($"Stored procedure {procedure} failed: {error}");
                return false;
            }
            return true;
        }
        catch (Exception error)
        {
            Debug.WriteLine($"Stored procedure {procedure} failed: {error}");
            return false;
        }
    }

    private DataTable Execute(string procedure, params object?[] parameters)
    {
        var error = "";
        var table = _database.ExecuteSProcedureReturnDataTable(out error, procedure, parameters);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return table;
    }
}
