// Nhà thuốc: LoadThuoc - Sua (get theo mã) - Luu (thêm/sửa) - Xoa - nhập/xuất kho.
angular.module("MedCare.Pharmacist").requires.push("AppChung");
angular.module("MedCare.Pharmacist").controller("ThuocCtrl", function ($scope, GoiApi, TaiKhoan) {
    var hopThuoc = document.getElementById("drugEditorDialog");
    var hopKho = document.getElementById("stockMovementDialog");
    $scope.listThuoc = [];
    $scope.tuKhoa = "";
    $scope.mucTon = "";
    $scope.xem = "stock";
    $scope.trang = 1;
    ganBang($scope);
    $scope.dsDonVi = ["Viên", "Gói", "Ống", "Lọ", "Chai", "Tuýp", "Vỉ", "Hộp"];

    $scope.LoadThuoc = function () {
        $scope.dangTai = true;
        GoiApi.LayDanhSach(api.thuoc)
            .then(function (res) { $scope.listThuoc = res.DuLieu || []; },
                  function (res) { window.showApiError(new Error(cauLoi(res))); })
            .finally(function () { $scope.dangTai = false; });
    };

    $scope.sapHet = function (x) { return Number(x.SoLuongTon || 0) < 20; };
    $scope.locDong = function (x) {
        if ($scope.xem === "stock" && $scope.mucTon && ($scope.mucTon === "low") !== $scope.sapHet(x)) return false;
        return coTu($scope.tuKhoa, [x.MaThuoc, x.TenThuoc, x.HoatChat, x.HamLuong, x.DonViTinh]);
    };
    $scope.tien = function (so) { return Number(so || 0).toLocaleString("vi-VN") + " ₫"; };
    $scope.ngay = ngayVN;
    $scope.tinhTrang = function (x) { return !x.DangHoatDong ? "Ngừng bán" : $scope.sapHet(x) ? "Sắp hết" : "Còn hàng"; };
    $scope.ChonXem = function (xem) { $scope.xem = xem; $scope.trang = 1; };

    //thêm
    $scope.Them = function () {
        $scope.t = { TenThuoc: "", HoatChat: "", HamLuong: "", DonViTinh: "Viên", SoLuongTon: 0, HanSuDung: null, DonGia: 0, DangHoatDong: true };
        $scope.tieuDe = "Thêm thuốc vào danh mục";
        $scope.duocSua = true;
        $scope.loi = "";
        hopThuoc.showModal();
    };

    //xem chi tiết / sửa
    $scope.Sua = function (ma, duocSua) {
        $scope.t = null;
        $scope.loi = "";
        $scope.duocSua = duocSua;
        $scope.tieuDe = duocSua ? "Sửa thông tin thuốc" : "Chi tiết thuốc";
        hopThuoc.showModal();
        GoiApi.LayTheoMa(api.thuoc, ma)
            .then(function (res) {
                $scope.t = res.DuLieu;
                $scope.t.HanSuDung = sangNgay($scope.t.HanSuDung);
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    //lưu (thêm mới hoặc cập nhật)
    $scope.Luu = function () {
        var duLieu = angular.copy($scope.t);
        duLieu.HanSuDung = sangChuoi($scope.t.HanSuDung);
        $scope.dangLuu = true;
        $scope.loi = "";
        (duLieu.MaThuoc ? GoiApi.Sua(api.thuoc, duLieu.MaThuoc, duLieu) : GoiApi.Them(api.thuoc, duLieu))
        .then(function (res) {
            hopThuoc.close();
            window.hienThongBao(res.ThongBao);
            $scope.LoadThuoc();
        }, function (res) { $scope.loi = cauLoi(res); })
          .finally(function () { $scope.dangLuu = false; });
    };

    //xóa
    $scope.Xoa = function (x) {
        window.confirmBox("Xóa thuốc " + x.TenThuoc + "? Dữ liệu bị xóa được lưu lại trong nhật ký.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            GoiApi.Xoa(api.thuoc, x.MaThuoc)
                .then(function (res) { window.hienThongBao(res.ThongBao); $scope.LoadThuoc(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.MoKho = function (loai) {
        var nhap = loai === "NHAP";
        $scope.dsThuocBan = $scope.listThuoc.filter(function (x) { return x.DangHoatDong; });
        if (!$scope.dsThuocBan.length) { window.hienThongBao("Chưa có thuốc đang hoạt động để ghi giao dịch."); return; }
        $scope.dsLyDo = nhap ? ["Nhập hàng từ nhà cung cấp", "Trả hàng", "Điều chỉnh sau kiểm kê"]
            : ["Xuất sử dụng nội bộ", "Hư hỏng/hết hạn", "Điều chỉnh sau kiểm kê"];
        $scope.kho = { MaThuoc: $scope.dsThuocBan[0].MaThuoc, LoaiGiaoDich: loai, SoLuong: 1, LyDo: $scope.dsLyDo[0], GhiChu: "" };
        $scope.loi = "";
        hopKho.showModal();
    };

    $scope.LuuKho = function () {
        var k = $scope.kho;
        $scope.dangLuu = true;
        $scope.loi = "";
        GoiApi.Them(api.khoGiaoDich, { MaThuoc: k.MaThuoc, LoaiGiaoDich: k.LoaiGiaoDich, SoLuong: k.SoLuong,
            LyDo: k.GhiChu ? k.LyDo + " — " + k.GhiChu : k.LyDo
        }).then(function (res) {
            hopKho.close();
            window.hienThongBao(res.ThongBao);
            $scope.LoadThuoc();
        }, function (res) { $scope.loi = cauLoi(res); })
          .finally(function () { $scope.dangLuu = false; });
    };

    $scope.XuatExcel = function () {
        var ds = $scope.listThuoc.filter($scope.locDong), ton = $scope.xem === "stock";
        var dong = ds.map(function (x) {
            var trangThai = x.DangHoatDong ? "Đang bán" : "Ngừng bán";
            return ton ? [x.MaThuoc, x.TenThuoc, x.DonViTinh, x.SoLuongTon, ngayVN(x.HanSuDung), trangThai]
                : [x.MaThuoc, x.TenThuoc, x.HoatChat, x.HamLuong, x.DonViTinh, x.DonGia, trangThai];
        });
        window.exportExcelFile(ton ? ["Mã thuốc", "Tên thuốc", "Đơn vị", "Tồn kho", "Hạn dùng", "Trạng thái"]
            : ["Mã thuốc", "Tên thuốc", "Hoạt chất", "Hàm lượng", "Đơn vị", "Giá/đơn vị", "Trạng thái"],
            dong, (ton ? "ton-kho-" : "danh-muc-thuoc-") + homNay() + ".xls", "Nhà thuốc");
    };

    $scope.Dong = function () { hopThuoc.close(); hopKho.close(); };

    window.mountPage("Nhà thuốc & kho thuốc", "pharmacy");
    TaiKhoan.Lay().then(function (vaiTro) {
        $scope.laAdmin = vaiTro === "Admin";
        $scope.duocQuanLy = window.coQuyen("Kho thuốc", ["Admin", "Dược sĩ"]);
    }).finally($scope.LoadThuoc);
});
