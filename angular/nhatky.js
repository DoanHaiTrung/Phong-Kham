// Nhật ký: LoadNhatKy (danh sách) - XemChiTiet (get theo mã): ai làm, làm gì, dữ liệu trước và sau.
angular.module("AppNhatKy", ["AppChung"]).controller("NhatKyCtrl", function ($scope, GoiApi) {
    var hop = document.getElementById("auditDetailDialog");
    var tenTruong = {
        MaBenhNhan: "Mã bệnh nhân", HoTen: "Họ tên", TenHienThi: "Tên hiển thị", username: "Tên đăng nhập", CCCD: "CCCD",
        NgaySinh: "Ngày sinh", GioiTinh: "Giới tính", SoDienThoai: "Số điện thoại", Email: "Email", DiaChi: "Địa chỉ",
        TienSu: "Tiền sử", DiUng: "Dị ứng", LienHeKhanCapHoTen: "Người liên hệ khẩn cấp", LienHeKhanCapSoDienThoai: "Điện thoại khẩn cấp",
        MaLichHen: "Mã lịch hẹn", ThoiGianHen: "Thời gian hẹn", ThoiGianDat: "Thời gian đặt", ChuyenKhoa: "Chuyên khoa", BacSi: "Bác sĩ",
        LyDoKham: "Lý do khám", DichVu: "Dịch vụ", TrangThai: "Trạng thái", DuocHoanTac: "Được hoàn tác",
        MaLanKham: "Mã lượt khám", NgayKham: "Ngày khám", TrieuChung: "Triệu chứng", ChanDoan: "Chẩn đoán", LoiDan: "Lời dặn",
        Mach: "Mạch", HuyetAp: "Huyết áp", NhietDo: "Nhiệt độ", MaDonThuoc: "Mã đơn thuốc", DanhSachThuoc: "Thuốc",
        TrangThaiThanhToan: "Thanh toán", MaThuoc: "Mã thuốc", TenThuoc: "Tên thuốc", HoatChat: "Hoạt chất", HamLuong: "Hàm lượng",
        DonViTinh: "Đơn vị", SoLuongTon: "Tồn kho", SoLuong: "Số lượng", HanSuDung: "Hạn dùng", DonGia: "Đơn giá",
        DangHoatDong: "Đang hoạt động", LieuDung: "Liều dùng", DuongDung: "Đường dùng", SoNgayDung: "Số ngày",
        MaDichVu: "Mã dịch vụ", TenDichVu: "Tên dịch vụ", NhomDichVu: "Nhóm dịch vụ", MaHoaDon: "Mã hóa đơn", TongTien: "Tổng tiền",
        TienKham: "Tiền khám", TienThuoc: "Tiền thuốc", TienDichVu: "Tiền dịch vụ", PhuongThucThanhToan: "Phương thức thanh toán",
        MaTaiKhoan: "Mã tài khoản", MaNhanVien: "Mã nhân viên", VaiTro: "Vai trò", ChucDanh: "Chức danh", BoPhan: "Bộ phận",
        HocVi: "Học vị", ChungChiHanhNghe: "Chứng chỉ hành nghề", SoNamKinhNghiem: "Số năm kinh nghiệm", GioiThieu: "Giới thiệu",
        NgayVaoLam: "Ngày vào làm", DangLamViec: "Đang làm việc", ChucNang: "Chức năng", DuocXem: "Được xem", DuocThem: "Được thêm",
        DuocSua: "Được sửa", DuocXoa: "Được xóa", CapRieng: "Cấp riêng", LyDo: "Lý do", LoaiGiaoDich: "Loại giao dịch",
        ChiTiet: "Chi tiết", MoTa: "Mô tả", ThanhTien: "Thành tiền", MaChiTiet: "Mã chi tiết", DanhSachMaDichVu: "Mã dịch vụ đã chọn"
    };
    $scope.listNhatKy = [];
    $scope.tuKhoa = "";
    $scope.hanhDong = null;
    $scope.tuNgay = null;
    $scope.denNgay = null;
    $scope.trang = 1;
    ganBang($scope);

    //lấy danh sách nhật ký
    $scope.LoadNhatKy = function () {
        $scope.dangTai = true;
        GoiApi.LayDanhSach(api.nhatKy)
            .then(function (res) {
                $scope.listNhatKy = res.DuLieu || [];
                $scope.dsHanhDong = $scope.listNhatKy.map(function (x) { return x.HanhDong; })
                    .filter(function (v, i, ds) { return v && ds.indexOf(v) === i; }).sort();
            }, function (res) { window.showApiError(new Error(cauLoi(res))); })
            .finally(function () { $scope.dangTai = false; });
    };

    // Người thực hiện lưu dạng "mã tài khoản|tên đăng nhập|tên hiển thị".
    $scope.nguoi = function (actor) {
        var p = String(actor || "").split("|");
        return p.length < 3 ? actor : p[2] === p[1] ? p[1] : p[2] + " (" + p[1] + ")";
    };
    // Giờ lưu theo UTC, đổi sang giờ máy đang xem.
    function thoiDiem(v) { return new Date(/Z|[+-]\d\d:\d\d$/.test(v) ? v : v + "Z"); }
    $scope.gio = function (v) { return v ? thoiDiem(v).toLocaleString("vi-VN") : ""; };

    $scope.locDong = function (x) {
        if ($scope.hanhDong && x.HanhDong !== $scope.hanhDong) return false;
        var ngay = sangChuoi(thoiDiem(x.ThoiGianTao));
        if ($scope.tuNgay && ngay < sangChuoi($scope.tuNgay)) return false;
        if ($scope.denNgay && ngay > sangChuoi($scope.denNgay)) return false;
        return coTu($scope.tuKhoa, [$scope.nguoi(x.NguoiThucHien), x.HanhDong, x.DoiTuong, x.MaBanGhi]);
    };

    function hienGiaTri(v) {
        if (v === true) return "Có";
        if (v === false) return "Không";
        if (v === null || v === "") return "(trống)";
        if (/^\d{4}-\d\d-\d\dT00:00:00/.test(v)) return ngayVN(v.slice(0, 10) + "T00:00:00");
        if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v)) return new Date(v).toLocaleString("vi-VN");
        return String(v);
    }
    // Trải dữ liệu lồng nhau thành từng dòng "tên trường: giá trị" để so sánh.
    function trai(duLieu, dau, kq) {
        if (Array.isArray(duLieu)) {
            duLieu.forEach(function (x, i) {
                var ten = x && typeof x === "object" ? x.ChucNang || x.TenThuoc || x.MoTa || "dòng " + (i + 1) : "dòng " + (i + 1);
                trai(x, dau ? dau + " · " + ten : ten, kq);
            });
        } else if (duLieu && typeof duLieu === "object") {
            Object.keys(duLieu).forEach(function (k) {
                var ten = tenTruong[k] || k;
                trai(duLieu[k], dau ? dau + " · " + ten : ten, kq);
            });
        } else {
            kq[dau || "Giá trị"] = hienGiaTri(duLieu);
        }
        return kq;
    }
    function doc(chuoi) {
        if (!chuoi) return null;
        try { return trai(JSON.parse(chuoi), "", {}); } catch (e) { return { "Nội dung": chuoi }; }
    }
    function soSanh(ct) {
        var cu = doc(ct.DuLieuCu), moi = doc(ct.DuLieuMoi);
        var ten = Object.keys(angular.extend({}, cu, moi));
        var dong = ten.map(function (k) { return { ten: k, cu: cu && k in cu ? cu[k] : "—", moi: moi && k in moi ? moi[k] : "—" }; });
        if (cu && moi) {          //sửa: chỉ hiện trường thay đổi
            $scope.kieu = "sua";
            return dong.filter(function (d) { return d.cu !== d.moi; });
        }
        $scope.kieu = cu ? "xoa" : moi ? "them" : "khong";   //xóa: xóa những gì, thêm: thêm những gì
        return dong;
    }

    //xem chi tiết một thao tác
    $scope.XemChiTiet = function (ma) {
        $scope.ct = null;
        $scope.dsThayDoi = [];
        $scope.loi = "";
        hop.showModal();
        GoiApi.LayTheoMa(api.nhatKy, ma).then(function (res) {
            $scope.ct = res.DuLieu;
            $scope.dsThayDoi = soSanh($scope.ct);
        }, function (res) { $scope.loi = cauLoi(res); });
    };

    $scope.Dong = function () { hop.close(); };

    window.mountPage("Nhật ký hệ thống (Audit log)", "audit");
    $scope.LoadNhatKy();
});
