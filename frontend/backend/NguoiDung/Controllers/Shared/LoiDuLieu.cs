using System.Reflection;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace PhongKham.API;

// Đổi lỗi kiểm tra dữ liệu mặc định (tiếng Anh) thành câu tiếng Việt có tên trường dễ hiểu.
public static class LoiDuLieu
{
    private static readonly Dictionary<string, string> Nhan = new(StringComparer.OrdinalIgnoreCase)
    {
        ["username"] = "tên đăng nhập", ["password"] = "mật khẩu",
        ["MatKhauHienTai"] = "mật khẩu hiện tại", ["MatKhauMoi"] = "mật khẩu mới",
        ["HoTen"] = "họ tên", ["CCCD"] = "số CCCD", ["NgaySinh"] = "ngày sinh", ["GioiTinh"] = "giới tính",
        ["Email"] = "email", ["SoDienThoai"] = "số điện thoại", ["DiaChi"] = "địa chỉ",
        ["TienSu"] = "tiền sử bệnh", ["DiUng"] = "thông tin dị ứng",
        ["LienHeKhanCapHoTen"] = "họ tên người liên hệ khẩn cấp",
        ["LienHeKhanCapSoDienThoai"] = "số điện thoại liên hệ khẩn cấp",
        ["MaBenhNhan"] = "mã bệnh nhân", ["MaLanKham"] = "mã lần khám", ["MaLichHen"] = "mã lịch hẹn",
        ["MaTaiKhoan"] = "mã tài khoản", ["MaThuoc"] = "mã thuốc", ["MaXacMinh"] = "mã xác minh", ["MaDatLai"] = "mã đặt lại mật khẩu",
        ["ChuyenKhoa"] = "chuyên khoa", ["ThoiGianHen"] = "thời gian hẹn", ["LyDoKham"] = "lý do khám",
        ["DanhSachDichVu"] = "danh sách dịch vụ", ["TrangThai"] = "trạng thái", ["BacSi"] = "tên bác sĩ",
        ["TrieuChung"] = "triệu chứng", ["ChanDoan"] = "chẩn đoán", ["LoiDan"] = "lời dặn",
        ["Mach"] = "mạch", ["HuyetAp"] = "huyết áp", ["NhietDo"] = "nhiệt độ", ["CapNhatHoSo"] = "lựa chọn cập nhật hồ sơ",
        ["LoaiXetNghiem"] = "loại xét nghiệm", ["ChiDinh"] = "nội dung chỉ định", ["Gia"] = "giá",
        ["DanhSachThuoc"] = "danh sách thuốc", ["SoLuong"] = "số lượng", ["LieuDung"] = "liều dùng",
        ["DuongDung"] = "đường dùng", ["SoNgayDung"] = "số ngày dùng",
        ["PhuongThucThanhToan"] = "phương thức thanh toán", ["TienKham"] = "tiền khám",
        ["TenThuoc"] = "tên thuốc", ["HoatChat"] = "hoạt chất", ["HamLuong"] = "hàm lượng",
        ["DonViTinh"] = "đơn vị tính", ["SoLuongTon"] = "số lượng tồn", ["HanSuDung"] = "hạn sử dụng", ["DonGia"] = "đơn giá",
        ["DangHoatDong"] = "trạng thái hoạt động", ["LoaiGiaoDich"] = "loại giao dịch", ["LyDo"] = "lý do",
        ["TenDichVu"] = "tên dịch vụ", ["NhomDichVu"] = "nhóm dịch vụ",
        ["ChucDanh"] = "chức danh", ["BoPhan"] = "bộ phận", ["NgayVaoLam"] = "ngày vào làm", ["DangLamViec"] = "trạng thái làm việc",
        ["ChucNang"] = "chức năng", ["DuocXem"] = "quyền xem", ["DuocThem"] = "quyền thêm", ["DuocSua"] = "quyền sửa", ["DuocXoa"] = "quyền xóa",
        ["Kenh"] = "kênh nhắc lịch", ["CachXuLy"] = "cách xử lý", ["TuNgay"] = "từ ngày", ["DenNgay"] = "đến ngày"
    };

    public static IActionResult TraLoi(ActionContext context)
    {
        var fields = new Dictionary<string, (string Ten, Type Kieu)>(StringComparer.OrdinalIgnoreCase);
        foreach (var parameter in context.ActionDescriptor.Parameters)
            foreach (var property in parameter.ParameterType.GetProperties())
            {
                var ten = property.GetCustomAttribute<JsonPropertyNameAttribute>()?.Name ?? property.Name;
                var kieu = Nullable.GetUnderlyingType(property.PropertyType) ?? property.PropertyType;
                fields[property.Name] = fields[ten] = (ten, kieu);
                if (property.GetCustomAttribute<PhongKham.Model.TenCuAttribute>() is { } cu) fields[cu.Ten] = (ten, kieu);
            }

        // Báo lỗi theo đúng thứ tự các ô nhập (tên đăng nhập trước mật khẩu).
        var thuTu = context.ActionDescriptor.Parameters.SelectMany(p => p.ParameterType.GetProperties()).Select(p => p.Name).ToList();
        int ThuTu(string key) => thuTu.IndexOf(key) is var i && i >= 0 ? i : int.MaxValue;

        var loi = new List<string>();
        var thieuNoiDung = false;
        foreach (var (key, state) in context.ModelState.OrderBy(x => ThuTu(x.Key)))
        {
            if (state.ValidationState != ModelValidationState.Invalid) continue;
            // "$" hoặc "$.ten": JSON sai cú pháp hoặc sai kiểu dữ liệu.
            var saiKieu = key.StartsWith('$');
            var name = key.TrimStart('$', '.').Split('.').Last().Split('[')[0];
            if (name.Length == 0)
            {
                if (saiKieu) loi.Add("Nội dung JSON không đúng cú pháp.");
                else thieuNoiDung = true;
                continue;
            }
            var found = fields.TryGetValue(name, out var field);
            if (!found && context.ActionDescriptor.Parameters.Any(p => p.Name == key)) { thieuNoiDung = true; continue; }
            var ma = found ? field.Ten : name;
            var ten = Nhan.GetValueOrDefault(ma, ma);
            var message = state.Errors[0].ErrorMessage;
            if (saiKieu) loi.Add($"{VietHoa(ten)} không đúng định dạng{(found ? GoiY(field.Kieu) : "")}.");
            else if (message.Any(c => c > 127)) loi.Add(message); // thông báo đã viết sẵn bằng tiếng Việt
            else loi.Add(Dich(ten, message));
        }
        if (loi.Count == 0) loi.Add(thieuNoiDung ? "Vui lòng nhập dữ liệu cần gửi." : "Dữ liệu gửi lên chưa hợp lệ.");
        return new BadRequestObjectResult(new { message = string.Join(" ", loi.Distinct()) });
    }

    private static string Dich(string ten, string message)
    {
        if (message.Contains("is required", StringComparison.OrdinalIgnoreCase)) return $"Vui lòng nhập {ten}.";
        var so = Regex.Matches(message, @"'(-?[\d.,]+)'|between (-?\d+) and (-?\d+)|(-?\d+)")
            .Select(m => m.Value.Trim('\'')).ToArray();
        if (message.Contains("minimum length", StringComparison.OrdinalIgnoreCase) && so.Length > 0) return $"{VietHoa(ten)} phải có ít nhất {so[0]} ký tự.";
        if (message.Contains("maximum length", StringComparison.OrdinalIgnoreCase) && so.Length > 0) return $"{VietHoa(ten)} không được dài quá {so[0]} ký tự.";
        return $"{VietHoa(ten)} không hợp lệ.";
    }

    private static string VietHoa(string text) => text.Length == 0 ? text : char.ToUpper(text[0]) + text[1..];

    private static string GoiY(Type kieu) =>
        kieu == typeof(DateTime) || kieu == typeof(DateOnly) ? " (ngày dạng 2026-12-29)"
        : kieu == typeof(bool) ? " (chỉ nhận true hoặc false)"
        : kieu == typeof(int) || kieu == typeof(long) || kieu == typeof(decimal) ? " (phải là số)"
        : "";
}
