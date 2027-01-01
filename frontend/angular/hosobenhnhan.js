// Bệnh nhân: LoadBenhNhan - XemChiTiet (get theo mã) - Luu (sửa) - Xoa. Hồ sơ mới tạo khi đặt lịch (tiep-nhan.js).
angular.module("AppBenhNhan", ["AppChung"]).controller("BenhNhanCtrl", function ($scope, $http, TaiKhoan) {
    var hop = document.getElementById("benhNhanDialog");
    var url = current_url + "/benhnhan";
    $scope.listBenhNhan = [];
    $scope.tuKhoa = "";
    $scope.trang = 1;
    ganBang($scope);

    $scope.LoadBenhNhan = function () {
        $scope.dangTai = true;
        $http({ method: "GET", url: url + "/getall", headers: tieuDeToken() })
            .then(function (res) { $scope.listBenhNhan = res.data.DuLieu || []; },
                  function (res) { window.showApiError(new Error(cauLoi(res))); })
            .finally(function () { $scope.dangTai = false; });
    };

    $scope.locDong = function (x) {
        return coTu($scope.tuKhoa, [x.MaBenhNhan, x.HoTen, x.SoDienThoai, x.Email, $scope.laAdmin ? x.CCCD : ""]);
    };
    $scope.ngay = ngayVN;
    $scope.vietTat = function (ten) { return window.initials(ten || ""); };

    // Xem/Sửa: get theo mã rồi đổ vào các ô (ràng buộc hai chiều ng-model).
    $scope.XemChiTiet = function (ma, duocSua) {
        $scope.bn = null;
        $scope.loi = "";
        $scope.duocSua = duocSua;
        hop.showModal();
        $http({ method: "GET", url: url + "/" + encodeURIComponent(ma), headers: tieuDeToken() })
            .then(function (res) {
                $scope.bn = res.data.DuLieu;
                $scope.bn.NgaySinh = sangNgay($scope.bn.NgaySinh);
                $scope.coCCCD = !!$scope.bn.CCCD;   // đã có CCCD thì khóa, không cho đổi
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    $scope.Luu = function () {
        var duLieu = angular.copy($scope.bn);
        duLieu.NgaySinh = sangChuoi($scope.bn.NgaySinh);
        $scope.dangLuu = true;
        $scope.loi = "";
        $http({ method: "PUT", url: url + "/" + encodeURIComponent(duLieu.MaBenhNhan), data: duLieu, headers: tieuDeToken() })
            .then(function (res) {
                hop.close();
                window.hienThongBao(res.data.ThongBao);
                $scope.LoadBenhNhan();
            }, function (res) { $scope.loi = cauLoi(res); })
            .finally(function () { $scope.dangLuu = false; });
    };

    $scope.Xoa = function (x) {
        window.confirmBox("Chuyển hồ sơ bệnh nhân " + x.HoTen + " vào thùng rác? Có thể khôi phục trong 30 ngày.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            $http({ method: "DELETE", url: url + "/" + encodeURIComponent(x.MaBenhNhan), headers: tieuDeToken() })
                .then(function (res) { window.hienThongBao(res.data.ThongBao); $scope.LoadBenhNhan(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.NhapTep = function (tep) {
        if (!tep) return;
        var duLieu = new FormData();
        duLieu.append("TepTin", tep);
        // Content-Type để trống cho trình duyệt tự đặt kiểu multipart.
        $http({ method: "POST", url: url + "/import", data: duLieu, transformRequest: angular.identity,
            headers: { "Authorization": tieuDeToken().Authorization, "Content-Type": undefined } })
            .then(function (res) {
                window.hienThongBao("Đã nhập " + res.data.DuLieu.SoDaNhap + " hồ sơ bệnh nhân.");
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
