// Chỉ khai báo địa chỉ Gateway và đường dẫn API. Đổi máy chủ hoặc đổi đường dẫn thì sửa ở đây.
var current_url = window.MEDCARE_API_BASE;   // lấy từ api-config.js, mặc định http://localhost:5000/Yuna

var api = {
    taiKhoanToi: current_url + "/taikhoan/toi",
    hoSo:        current_url + "/taikhoan/hoso",
    danhMuc:     current_url + "/danhmuc/get-danhmuc",
    chuyenKhoa:  current_url + "/chuyenkhoa",
    dichVu:      current_url + "/dichvu",
    benhNhan:    current_url + "/benhnhan",
    lichHen:     current_url + "/lichhen",
    lanKham:     current_url + "/lankham",
    canLamSang:  current_url + "/canlamsang",
    donThuoc:    current_url + "/donthuoc",
    hoaDon:      current_url + "/hoadon",
    thuoc:       current_url + "/thuoc",
    khoGiaoDich: current_url + "/kho/giaodich",
    nhanSu:      current_url + "/nhansu",
    nhatKy:      current_url + "/nhatky"
};
