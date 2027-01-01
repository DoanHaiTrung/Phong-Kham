using System;
using System.Collections.Generic;

namespace PhongKham.Model;

/// Tên thuộc tính tiếng Việt mà API trả về (và hiện trên Swagger). Sửa tên ở đây thì sửa cả frontend/nguoi-dung/dungchung/ten-truong.js.
public static class TenTiengViet
{
    private static readonly Dictionary<string, string> Chung = new() { ["Items"] = "DanhSach", ["TotalItems"] = "TongSo", ["Page"] = "Trang", ["PageSize"] = "KichThuocTrang", ["Message"] = "ThongBao", ["Data"] = "DuLieu", ["Success"] = "ThanhCong", ["Errors"] = "DanhSachLoi", ["message"] = "ThongBao", ["success"] = "ThanhCong", ["errors"] = "DanhSachLoi", ["status"] = "TrangThai", ["shortages"] = "DanhSachThieu", ["invoiceId"] = "MaHoaDon", ["invoice"] = "HoaDon", ["imported"] = "SoDaNhap", ["id"] = "Ma", ["found"] = "TimThay", ["patient"] = "BenhNhan", ["patientId"] = "MaBenhNhan", ["CanUndo"] = "DuocHoanTac", ["PatientId"] = "MaBenhNhan", ["PatientCode"] = "MaBenhNhan", ["PatientName"] = "TenBenhNhan", ["PatientPhone"] = "SoDienThoaiBenhNhan", ["PatientEmail"] = "EmailBenhNhan", ["PatientDateOfBirth"] = "NgaySinhBenhNhan", ["PatientGender"] = "GioiTinhBenhNhan", ["StartAt"] = "ThoiGianHen", ["BookedAt"] = "ThoiGianDat", ["Specialty"] = "ChuyenKhoa", ["Doctor"] = "BacSi", ["Reason"] = "LyDoKham", ["ServiceSummary"] = "DichVu", ["ServiceTotal"] = "TienDichVuDuKien", ["ServiceCodes"] = "DanhSachMaDichVu", ["Status"] = "TrangThai", ["CitizenId"] = "CCCD", ["DateOfBirth"] = "NgaySinh", ["Gender"] = "GioiTinh", ["Phone"] = "SoDienThoai", ["EmergencyContactName"] = "LienHeKhanCapHoTen", ["EmergencyContactPhone"] = "LienHeKhanCapSoDienThoai", ["Email"] = "Email", ["Address"] = "DiaChi", ["History"] = "TienSu", ["Allergy"] = "DiUng", ["EncounterId"] = "MaLanKham", ["EncounterCode"] = "MaLanKham", ["AppointmentId"] = "MaLichHen", ["AppointmentCode"] = "MaLichHen", ["Order"] = "ChiDinh", ["Result"] = "KetQua", ["Unit"] = "DonViTinh", ["OrderedAt"] = "NgayChiDinh", ["PerformedAt"] = "NgayThucHien", ["PerformedBy"] = "NguoiThucHien", ["ResultFile"] = "TepKetQua", ["ActiveIngredient"] = "HoatChat", ["Strength"] = "HamLuong", ["Stock"] = "SoLuongTon", ["ExpiryDate"] = "HanSuDung", ["Price"] = "DonGia", ["IsActive"] = "DangHoatDong", ["ExaminedAt"] = "NgayKham", ["Symptoms"] = "TrieuChung", ["Diagnosis"] = "ChanDoan", ["Pulse"] = "Mach", ["BloodPressure"] = "HuyetAp", ["Temperature"] = "NhietDo", ["Advice"] = "LoiDan", ["PrescribedAt"] = "NgayKe", ["Instructions"] = "LoiDan", ["PaymentStatus"] = "TrangThaiThanhToan", ["MedicationSummary"] = "TomTatThuoc", ["TotalPrice"] = "TongTienThuoc", ["DrugId"] = "MaThuoc", ["DrugCode"] = "MaThuoc", ["DrugName"] = "TenThuoc", ["Quantity"] = "SoLuong", ["Dosage"] = "LieuDung", ["Route"] = "DuongDung", ["Days"] = "SoNgayDung", ["CreatedAt"] = "ThoiGianTao", ["Total"] = "TongTien", ["ExaminationFee"] = "TienKham", ["MedicineFee"] = "TienThuoc", ["ServiceFee"] = "TienDichVu", ["PaymentMethod"] = "PhuongThucThanhToan", ["Description"] = "MoTa", ["UnitPrice"] = "DonGia", ["LineTotal"] = "ThanhTien", ["Recipient"] = "NguoiNhan", ["Channel"] = "Kenh", ["SendAt"] = "ThoiGianGui", ["Needed"] = "CanDung", ["InStock"] = "ConTrongKho", ["AccountId"] = "MaTaiKhoan", ["Username"] = "username", ["DisplayName"] = "TenHienThi", ["Role"] = "VaiTro", ["AccessToken"] = "MaTruyCap", ["ExpiresAt"] = "ThoiGianHetHan", ["Permissions"] = "DanhSachQuyen", ["EmailExists"] = "CoEmail", ["PhoneExists"] = "CoSoDienThoai", ["Valid"] = "HopLe", ["Department"] = "BoPhan", ["Position"] = "ChucDanh", ["Degree"] = "HocVi", ["LicenseNumber"] = "ChungChiHanhNghe", ["ExperienceYears"] = "SoNamKinhNghiem", ["Biography"] = "GioiThieu", ["StartDate"] = "NgayVaoLam", ["IsWorking"] = "DangLamViec", ["Group"] = "NhomDichVu", ["Doctors"] = "DanhSachBacSi", ["IsCustom"] = "CapRieng", ["Feature"] = "ChucNang", ["CanView"] = "DuocXem", ["CanCreate"] = "DuocThem", ["CanEdit"] = "DuocSua", ["CanDelete"] = "DuocXoa", ["Actor"] = "NguoiThucHien", ["Action"] = "HanhDong", ["ObjectName"] = "DoiTuong", ["RecordCode"] = "MaBanGhi", ["InvoiceCount"] = "SoHoaDon", ["Day"] = "Ngay", ["Revenue"] = "DoanhThu", ["Paid"] = "DaThu", ["Encounters"] = "LuotKham", ["Prescriptions"] = "DonThuoc", ["Invoices"] = "DanhSachHoaDon", ["Analysis"] = "PhanTich", ["Label"] = "Nhan", ["Count"] = "SoLuong", ["Amount"] = "SoTien", ["Rate"] = "TyLe", ["AccountCreated"] = "DaTaoTaiKhoan", ["accountCreated"] = "DaTaoTaiKhoan", ["temporaryPassword"] = "password", ["TemporaryPassword"] = "password", ["DeletedAt"] = "NgayXoa", ["DaysLeft"] = "SoNgayConLai", ["Key"] = "Khoa", ["Order_"] = "ThuTu", ["Body"] = "NoiDung", ["Subject"] = "TieuDe", ["Name"] = "Ten", ["Id"] = "Ma", ["Code"] = "Ma", ["Type"] = "Loai" };

    private static readonly Dictionary<string, Dictionary<string, string>> Rieng = new()
    {
        ["ClinicAppointmentModel"] = new() { ["Id"] = "MaLichHen", ["Code"] = "MaLichHen" },
        ["ClinicPatientModel"] = new() { ["Id"] = "MaBenhNhan", ["Code"] = "MaBenhNhan", ["Name"] = "HoTen" },
        ["ClinicPatientLookupModel"] = new() { ["Id"] = "MaBenhNhan", ["Name"] = "HoTen" },
        ["ClinicClinicalTestModel"] = new() { ["Id"] = "MaCanLamSang", ["Type"] = "LoaiXetNghiem" },
        ["ClinicDrugModel"] = new() { ["Id"] = "MaThuoc", ["Code"] = "MaThuoc", ["Name"] = "TenThuoc" },
        ["ClinicEncounterModel"] = new() { ["Id"] = "MaLanKham", ["Code"] = "MaLanKham" },
        ["ClinicPrescriptionModel"] = new() { ["Id"] = "MaDonThuoc", ["Code"] = "MaDonThuoc", ["Items"] = "DanhSachThuoc" },
        ["ClinicPrescriptionItemModel"] = new() { ["Id"] = "MaChiTiet", ["Code"] = "MaChiTiet" },
        ["ClinicInvoiceModel"] = new() { ["Id"] = "MaHoaDon", ["Code"] = "MaHoaDon", ["Items"] = "ChiTiet" },
        ["ClinicInvoiceItemModel"] = new() { ["Id"] = "MaChiTiet" },
        ["ClinicServiceModel"] = new() { ["Id"] = "MaDichVu", ["Name"] = "TenDichVu" },
        ["ClinicSpecialtyModel"] = new() { ["Name"] = "TenChuyenKhoa" },
        ["ClinicAccountModel"] = new() { ["Id"] = "MaTaiKhoan", ["Code"] = "MaTaiKhoan", ["Name"] = "HoTen", ["PatientCode"] = "MaBenhNhan" },
        ["ClinicStaffModel"] = new() { ["Id"] = "MaNhanVien", ["Name"] = "HoTen" },
        ["ClinicUserProfileModel"] = new() { ["DisplayName"] = "HoTen" },
        ["ClinicAuditLogModel"] = new() { ["Id"] = "MaNhatKy" },
        ["ClinicTrashModel"] = new() { ["Id"] = "MaThungRac", ["Code"] = "MaBanGhi", ["Name"] = "TenBanGhi" },
    };

    public static string Lay(Type loai, string ten)
        => Rieng.TryGetValue(loai.Name, out var rieng) && rieng.TryGetValue(ten, out var a) ? a
            : Chung.GetValueOrDefault(ten, ten);

    // Chỉ đổi tên các lớp của dự án (kể cả đối tượng ẩn danh), không đụng đối tượng của thư viện.
    public static bool CuaDuAn(Type loai)
        => loai.Assembly.GetName().Name?.StartsWith("PhongKham", StringComparison.Ordinal) == true
            || loai.Assembly.GetName().Name is "Model" or "BLL" or "DAL";
}
