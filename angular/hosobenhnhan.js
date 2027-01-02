// Bệnh nhân: LoadBenhNhan - XemChiTiet (get theo mã) - Luu (sửa) - Xoa. Hồ sơ mới tạo khi đặt lịch (tiep-nhan.js).
angular.module("AppBenhNhan", ["AppChung"]).controller("BenhNhanCtrl", function ($scope, GoiApi, TaiKhoan) {
    var hop = document.getElementById("benhNhanDialog");
    $scope.listBenhNhan = [];
    $scope.tuKhoa = "";
    $scope.trang = 1;
    ganBang($scope);

    $scope.LoadBenhNhan = function () {
        $scope.dangTai = true;
        GoiApi.LayDanhSach(api.benhNhan)
            .then(function (res) { $scope.listBenhNhan = res.DuLieu || []; },
                  function (res) { window.showApiError(new Error(cauLoi(res))); })
            .finally(function () { $scope.dangTai = false; });
    };

    $scope.locDong = function (x) {
        return coTu($scope.tuKhoa, [x.MaBenhNhan, x.HoTen, x.SoDienThoai, x.Email, $scope.laAdmin ? x.CCCD : ""]);
    };
    $scope.ngay = ngayVN;
    $scope.vietTat = function (ten) { return window.initials(ten || ""); };

    // Xem/Sửa: get theo mã rồi đổ vào các ô (ràng buộc hai chiều ng-model).
    //xem chi tiết / sửa
    $scope.XemChiTiet = function (ma, duocSua) {
        $scope.bn = null;
        $scope.loi = "";
        $scope.duocSua = duocSua;
        hop.showModal();
        GoiApi.LayTheoMa(api.benhNhan, ma)
            .then(function (res) {
                $scope.bn = res.DuLieu;
                $scope.bn.NgaySinh = sangNgay($scope.bn.NgaySinh);
                $scope.coCCCD = !!$scope.bn.CCCD;   // đã có CCCD thì khóa, không cho đổi
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    //lưu (thêm mới hoặc cập nhật)
    $scope.Luu = function () {
        var duLieu = angular.copy($scope.bn);
        duLieu.NgaySinh = sangChuoi($scope.bn.NgaySinh);
        $scope.dangLuu = true;
        $scope.loi = "";
        GoiApi.Sua(api.benhNhan, duLieu.MaBenhNhan, duLieu)
            .then(function (res) {
                hop.close();
                window.hienThongBao(res.ThongBao);
                $scope.LoadBenhNhan();
            }, function (res) { $scope.loi = cauLoi(res); })
            .finally(function () { $scope.dangLuu = false; });
    };

    //xóa
    $scope.Xoa = function (x) {
        window.confirmBox("Xóa hồ sơ bệnh nhân " + x.HoTen + "? Dữ liệu bị xóa được lưu lại trong nhật ký.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            GoiApi.Xoa(api.benhNhan, x.MaBenhNhan)
                .then(function (res) { window.hienThongBao(res.ThongBao); $scope.LoadBenhNhan(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.NhapTep = function (tep) {
        if (!tep) return;
        GoiApi.NhapTep(api.benhNhan + "/import", tep).then(function (res) {
            window.hienThongBao("Đã nhập " + res.DuLieu.SoDaNhap + " hồ sơ bệnh nhân.");
            $scope.LoadBenhNhan();
        }, function (res) { window.hienThongBao(cauLoi(res)); });
    };

    $scope.XuatExcel = function () {
        var cccd = function (v) { return $scope.laAdmin ? [v] : []; };
        var dong = $scope.listBenhNhan.filter($scope.locDong).map(function (x) {
            return [x.MaBenhNhan].concat(cccd(x.CCCD || ""), [x.HoTen, ngayVN(x.NgaySinh), x.GioiTinh, x.SoDienThoai,
                x.LienHeKhanCapHoTen, x.LienHeKhanCapSoDienThoai, x.Email, x.DiaChi, x.TienSu, x.DiUng]);
        });
        window.exportExcelFile(["Mã bệnh nhân"].concat(cccd("CCCD / CMND"), ["Họ tên", "Ngày sinh", "Giới tính", "Điện thoại",
            "Người liên hệ khẩn cấp", "Điện thoại liên hệ khẩn cấp", "Email", "Địa chỉ", "Tiền sử", "Dị ứng"]),
            dong, "benhnhan-" + homNay() + ".xls", "Bệnh nhân");
    };

    $scope.Dong = function () { hop.close(); };

    window.mountPage("Quản lý bệnh nhân", "patients");
    TaiKhoan.Lay().then(function (vaiTro) {
        $scope.laAdmin = vaiTro === "Admin";
        $scope.laBacSi = vaiTro === "Bác sĩ";
        $scope.duocGhi = ["Admin", "Lễ tân"].indexOf(vaiTro) >= 0;
        $scope.duocNhap = window.coQuyen("Bệnh nhân", ["Admin", "Lễ tân"]);
    }).finally($scope.LoadBenhNhan);
});
