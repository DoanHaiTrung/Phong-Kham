using Dapper;
using PhongKham.DAL.Helper;
using PhongKham.Model;
using Newtonsoft.Json;
using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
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

    /// <summary>SQL datetime2 stores clinic timestamps without an offset; app requests persist them in UTC.</summary>
    private static ClinicAppointmentModel MarkAppointmentTimeAsUtc(ClinicAppointmentModel appointment)
    {
        appointment.StartAt = DateTime.SpecifyKind(appointment.StartAt, DateTimeKind.Utc);
        return appointment;
    }

    public ClinicCursorPageResponse<ClinicPatientModel> GetPatients(string? cursor, int pageSize, string? keyword = null)
    {
        var term = string.IsNullOrWhiteSpace(keyword) ? null : keyword.Trim();
        var filter = term is null
            ? ""
            : " AND (MaBenhNhan LIKE @Search OR HoTen LIKE @Search OR SoDienThoai LIKE @Search OR Email LIKE @Search)";
        var parameters = new DynamicParameters();
        parameters.Add("Cursor", cursor, System.Data.DbType.String, size: 30);
        parameters.Add("Take", pageSize + 1);
        if (term is not null) parameters.Add("Search", $"%{term}%");

        const string selectColumns = "MaBenhNhan AS Id, MaBenhNhan AS Code, HoTen AS Name, NgaySinh AS DateOfBirth, " +
            "GioiTinh AS Gender, SoDienThoai AS Phone, Email, DiaChi AS Address, TienSu AS History, DiUng AS Allergy ";
        var sql = "SELECT TOP (@Take) " + selectColumns + "FROM dbo.BenhNhan " +
            "WHERE DaXoa=0 AND (@Cursor IS NULL OR MaBenhNhan > @Cursor)" + filter +
            " ORDER BY MaBenhNhan;";

        using var connection = new SqlConnection(_database.StrConnection);
        var fetched = connection.Query<ClinicPatientModel>(sql, parameters).AsList();
        var hasMore = fetched.Count > pageSize;
        if (hasMore) fetched.RemoveAt(fetched.Count - 1);
        return new ClinicCursorPageResponse<ClinicPatientModel>
        {
            Items = fetched,
            HasMore = hasMore,
            NextCursor = hasMore && fetched.Count > 0 ? fetched[^1].Id : null,
            PageSize = pageSize
        };
    }

    public long CountPatients()
    {
        using var connection = new SqlConnection(_database.StrConnection);
        return connection.ExecuteScalar<long>("SELECT COUNT_BIG(*) FROM dbo.BenhNhan WHERE DaXoa=0;");
    }
    public ClinicPatientModel? GetPatient(string id)
    {
        const string sql = "SELECT MaBenhNhan AS Id, MaBenhNhan AS Code, HoTen AS Name, NgaySinh AS DateOfBirth, " +
            "GioiTinh AS Gender, SoDienThoai AS Phone, Email, DiaChi AS Address, TienSu AS History, DiUng AS Allergy " +
            "FROM dbo.BenhNhan WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0;";
        using var connection = new SqlConnection(_database.StrConnection);
        return connection.QuerySingleOrDefault<ClinicPatientModel>(sql, new { MaBenhNhan = id });
    }
    public List<ClinicPatientHistoryModel> GetPatientHistory(string patientId)
    {
        const string sql = "SELECT TOP (100) MaLichSu AS Id, MaBenhNhan AS PatientId, HanhDong AS Action, HoTen, " +
            "NgaySinh, GioiTinh, SoDienThoai AS Phone, Email, DiaChi, TienSu, DiUng, " +
            "NguoiThayDoi AS ChangedBy, ThoiGian AS ChangedAt " +
            "FROM dbo.BenhNhanLichSu WHERE MaBenhNhan=@MaBenhNhan " +
            "ORDER BY ThoiGian DESC, MaLichSu DESC;";
        using var connection = new SqlConnection(_database.StrConnection);
        return connection.Query<ClinicPatientHistoryModel>(sql, new { MaBenhNhan = patientId }).AsList();
    }
    public List<ClinicClinicalTestModel> GetClinicalTests(string patientId, string? encounterId = null)
    {
        return Execute("sp_CanLamSang_DanhSachTheoBenhNhan", "@MaBenhNhan", patientId, "@MaLanKham", encounterId)
            .ConvertTo<ClinicClinicalTestModel>().ToList();
    }

    public bool CreateClinicalTest(CreateClinicClinicalTestRequest request, string doctor)
        => ExecuteWrite("sp_CanLamSang_TaoChiDinh", "@MaBenhNhan", request.PatientId,
            "@MaLanKham", request.EncounterId, "@LoaiXetNghiem", request.Type,
            "@ChiDinh", request.Order, "@Gia", request.Price, "@BacSi", doctor);

    public List<ClinicDrugModel> GetDrugs()
    {
        return Execute("sp_Thuoc_DanhSach").ConvertTo<ClinicDrugModel>().ToList();
    }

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

    public string SettlePrescription(string id, string paymentMethod, string pharmacist)
    {
        var error = string.Empty;
        var result = _database.ExecuteSProcedureReturnDataTable(out error, "sp_DonThuoc_ThanhToan",
            "@MaDonThuoc", id, "@PhuongThucThanhToan", paymentMethod, "@NguoiThucHien", pharmacist);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return result.Rows.Count == 0
            ? throw new InvalidOperationException("Prescription settlement returned no invoice identifier.")
            : Convert.ToString(result.Rows[0]["InvoiceId"]) ?? throw new InvalidOperationException("Prescription settlement returned an empty invoice identifier.");
    }

    public List<ClinicInvoiceModel> GetInvoices(
        string? patientId = null, string? keyword = null, string? status = null, DateTime? from = null, DateTime? to = null)
    {
        var table = Execute("sp_HoaDon_DanhSach", "@MaBenhNhan", patientId, "@TuKhoa", keyword,
            "@TrangThai", status, "@TuNgay", from, "@DenNgay", to);
        return table.ConvertTo<ClinicInvoiceModel>().ToList();
    }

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

    public List<ClinicStockBatchModel> GetStockBatches()
        => Execute("sp_KhoLo_DanhSach").ConvertTo<ClinicStockBatchModel>().ToList();

    public List<ClinicStockAlertModel> GetStockAlerts()
        => Execute("sp_Kho_CanhBao").ConvertTo<ClinicStockAlertModel>().ToList();

    public List<ClinicExaminationFeeModel> GetExaminationFees()
        => Execute("sp_BangGiaKham_DanhSach").ConvertTo<ClinicExaminationFeeModel>().ToList();

    public bool CreateExaminationFee(SaveClinicExaminationFeeRequest request)
        => ExecuteWrite("sp_BangGiaKham_Them", "@BacSi", string.IsNullOrWhiteSpace(request.Doctor) ? null : request.Doctor.Trim(),
            "@ChuyenKhoa", string.IsNullOrWhiteSpace(request.Specialty) ? null : request.Specialty.Trim(), "@DonGia", request.Price);

    public string CreateInvoice(CreateClinicInvoiceRequest request)
    {
        var error = string.Empty;
        var result = _database.ExecuteSProcedureReturnDataTable(out error, "usp_HoaDon_Tao",
            "@MaBenhNhan", request.PatientId, "@MaLanKham", request.EncounterId,
            "@TienGiamYeuCau", request.RequestedDiscount, "@LyDoGiam", request.DiscountReason);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return result.Rows.Count == 0 ? throw new InvalidOperationException("Invoice creation returned no identifier.")
            : Convert.ToString(result.Rows[0]["Id"]) ?? throw new InvalidOperationException("Invoice creation returned an empty identifier.");
    }

    public bool PayInvoice(string id, decimal amount, string paymentMethod, string cashier)
        => ExecuteWrite("sp_HoaDon_ThuTien", "@MaHoaDon", id, "@SoTien", amount,
            "@PhuongThuc", paymentMethod, "@NguoiThucHien", cashier, "@MaGiaoDichNgoai", null);

    public bool ApproveInvoiceDiscount(string id, string approver, string reason)
        => ExecuteWrite("sp_HoaDon_GiamGia_Duyet", "@MaHoaDon", id, "@NguoiDuyet", approver, "@LyDo", reason);

    public bool RefundInvoice(string id, decimal amount, string reason, string cashier)
        => ExecuteWrite("sp_HoaDon_HoanTien", "@MaHoaDon", id, "@SoTien", amount, "@LyDo", reason, "@NguoiThucHien", cashier);

    public bool ProcessSandboxPayment(ClinicSandboxPaymentWebhookRequest request)
        => ExecuteWrite("sp_ThanhToanSandbox_Webhook", "@EventId", request.EventId, "@PaymentId", request.PaymentId,
            "@MaHoaDon", request.InvoiceId, "@SoTien", request.Amount, "@TrangThai", request.Status);

    public bool DispensePrescription(string id, string pharmacist)
        => ExecuteWrite("sp_DonThuoc_CapPhat", "@MaDonThuoc", id, "@NguoiThucHien", pharmacist);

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

    public bool WriteAuditLog(string actor, string action, string objectName, string? recordCode)
        => ExecuteWrite("sp_AuditLog_Ghi", "@NguoiThucHien", actor, "@HanhDong", action, "@DoiTuong", objectName, "@MaBanGhi", recordCode);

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

    public bool CreatePatient(SaveClinicPatientRequest request)
    {
        const string sql = "INSERT dbo.BenhNhan(HoTen,NgaySinh,GioiTinh,SoDienThoai,Email,DiaChi,TienSu,DiUng) " +
            "VALUES(@Name,@DateOfBirth,@Gender,@Phone,@Email,@Address,@History,@Allergy);";
        using var connection = new SqlConnection(_database.StrConnection);
        return connection.Execute(sql, request) == 1;
    }
    public bool ImportPatients(IReadOnlyList<SaveClinicPatientRequest> patients)
    {
        var json = JsonConvert.SerializeObject(patients);
        var error = _database.ExecuteSProcedureWithTransaction("usp_BenhNhan_NhapNhieu", "@DanhSachJson", json);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return true;
    }
    public bool UpdatePatient(string id, SaveClinicPatientRequest request)
    {
        const string sql = "UPDATE dbo.BenhNhan SET HoTen=@Name,NgaySinh=@DateOfBirth,GioiTinh=@Gender," +
            "SoDienThoai=@Phone,Email=@Email,DiaChi=@Address,TienSu=@History,DiUng=@Allergy " +
            "WHERE MaBenhNhan=@Id AND DaXoa=0;";
        using var connection = new SqlConnection(_database.StrConnection);
        return connection.Execute(sql, new
        {
            Id = id,
            request.Name,
            request.DateOfBirth,
            request.Gender,
            request.Phone,
            request.Email,
            request.Address,
            request.History,
            request.Allergy
        }) == 1;
    }
    public bool DeletePatient(string id) => ExecuteWrite("usp_BenhNhan_Xoa", "@MaBenhNhan", id);
    public bool CreateDrug(SaveClinicDrugRequest r) => ExecuteWrite("usp_Thuoc_Them", "@TenThuoc", r.Name, "@HoatChat", r.ActiveIngredient, "@HamLuong", r.Strength, "@DonViTinh", r.Unit, "@SoLuongTon", r.Stock, "@HanSuDung", r.ExpiryDate, "@DonGia", r.Price, "@DangHoatDong", r.IsActive);
    public bool UpdateDrug(string id, SaveClinicDrugRequest r) => ExecuteWrite("usp_Thuoc_Sua", "@MaThuoc", id, "@TenThuoc", r.Name, "@HoatChat", r.ActiveIngredient, "@HamLuong", r.Strength, "@DonViTinh", r.Unit, "@SoLuongTon", r.Stock, "@HanSuDung", r.ExpiryDate, "@DonGia", r.Price, "@DangHoatDong", r.IsActive);
    public bool DeleteDrug(string id) => ExecuteWrite("usp_Thuoc_Xoa", "@MaThuoc", id);
    public bool MoveDrugStock(CreateClinicStockMovementRequest request, string changedBy)
        => ExecuteWrite("usp_KhoGiaoDich_Them", "@MaThuoc", request.DrugId, "@LoaiGiaoDich", request.Type,
            "@SoLuong", request.Quantity, "@LyDo", request.Reason.Trim(), "@NguoiThucHien", changedBy,
            "@SoLo", string.IsNullOrWhiteSpace(request.LotNumber) ? null : request.LotNumber.Trim(), "@HanSuDung", request.ExpiryDate?.Date);
    public string? CreatePatientAppointment(SaveClinicAppointmentRequest r)
    {
        var result = Execute("usp_LichHen_Them", "@MaBenhNhan", r.PatientId, "@BacSi", "",
            "@ChuyenKhoa", r.Specialty, "@ThoiGianHen", r.StartAt, "@LyDoKham", r.Reason,
            "@TrangThai", r.Status);
        return result.Rows.Count == 0 ? null : Convert.ToString(result.Rows[0]["MaLichHen"]);
    }
    public bool UpdateAppointment(string id, SaveClinicAppointmentRequest r) => ExecuteWrite("usp_LichHen_Sua", "@MaLichHen", id, "@BacSi", "", "@ChuyenKhoa", r.Specialty, "@ThoiGianHen", r.StartAt, "@LyDoKham", r.Reason, "@TrangThai", r.Status);
    public bool DeleteAppointment(string id) => ExecuteWrite("usp_LichHen_Xoa", "@MaLichHen", id);
    public bool ConfirmAppointment(string id, string doctor) => ExecuteWrite("usp_LichHen_XacNhan", "@MaLichHen", id, "@BacSi", doctor);
    public bool ReceptionConfirmAppointment(string id) => ExecuteWrite("dbo.usp_LichHen_TiepNhanXacNhan", "@MaLichHen", id);
    public bool ReceptionRejectAppointment(string id) => ExecuteWrite("dbo.usp_LichHen_TiepNhanTuChoi", "@MaLichHen", id);
    public bool RejectAppointment(string id, string doctor, string? reason) => ExecuteWrite("usp_LichHen_TuChoi", "@MaLichHen", id, "@BacSi", doctor, "@LyDo", reason);
    public bool CreateEncounter(SaveClinicEncounterRequest r) => ExecuteWrite("usp_LanKham_Them", "@MaBenhNhan", r.PatientId, "@MaLichHen", r.AppointmentId, "@BacSi", r.Doctor, "@TrieuChung", r.Symptoms, "@ChanDoan", r.Diagnosis, "@Mach", r.Pulse, "@HuyetAp", r.BloodPressure, "@NhietDo", r.Temperature, "@LoiDan", r.Advice, "@TrangThai", r.Status);
    public bool UpdateEncounter(string id, SaveClinicEncounterRequest r) => ExecuteWrite("usp_LanKham_HoanTat", "@MaLanKham", id, "@BacSi", r.Doctor, "@TrieuChung", r.Symptoms, "@ChanDoan", r.Diagnosis, "@Mach", r.Pulse, "@HuyetAp", r.BloodPressure, "@NhietDo", r.Temperature, "@LoiDan", r.Advice, "@TrangThai", r.Status, "@CapNhatHoSo", r.UpdatePatientProfile, "@TienSu", r.History, "@DiUng", r.Allergy, "@NguoiThucHien", r.Doctor);
    public bool DeleteEncounter(string id) => ExecuteWrite("usp_LanKham_Xoa", "@MaLanKham", id);

    private bool ExecuteWrite(string procedure, params object?[] parameters)
    {
        var error = _database.ExecuteSProcedureWithTransaction(procedure, parameters);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return true;
    }

    private bool ExecuteDirectWrite(string procedure, params object?[] parameters)
    {
        var error = _database.ExecuteSProcedure(procedure, parameters);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return true;
    }

    private DataTable Execute(string procedure, params object?[] parameters)
    {
        var error = "";
        var table = _database.ExecuteSProcedureReturnDataTable(out error, procedure, parameters);
        if (!string.IsNullOrWhiteSpace(error)) throw new InvalidOperationException(error);
        return table;
    }


}
