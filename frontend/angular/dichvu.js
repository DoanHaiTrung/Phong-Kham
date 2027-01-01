// Danh mục dịch vụ: LoadDichVu (danh sách) - Sua (get theo mã) - Luu (thêm/sửa) - Xoa.
angular.module("AppDichVu", ["AppChung"]).controller("DichVuCtrl", function ($scope, $http) {
    var hop = document.getElementById("serviceDialog");
    $scope.listDichVu = [];
    $scope.listChuyenKhoa = [];
    $scope.tuKhoa = "";

    $scope.LoadDichVu = function () {
        $http({ method: "GET", url: current_url + "/dichvu/getall", headers: tieuDeToken() })
            .then(function (res) { $scope.listDichVu = res.data.DuLieu || []; },
                  function (res) { window.hienThongBao(cauLoi(res)); });
    };

    $scope.LoadChuyenKhoa = function () {
        $http({ method: "GET", url: current_url + "/chuyenkhoa/getall", headers: tieuDeToken() })
            .then(function (res) { $scope.listChuyenKhoa = (res.data.DuLieu || []).map(function (x) { return x.TenChuyenKhoa; }); });
    };

    $scope.locDong = function (x) { return coTu($scope.tuKhoa, [x.MaDichVu, x.TenDichVu, x.ChuyenKhoa, x.NhomDichVu]); };
    $scope.tien = function (so) { return Number(so || 0).toLocaleString("vi-VN") + " đ"; };

    // Bấm "Thêm dịch vụ": form trống.
    $scope.Them = function () {
        $scope.dv = { TenDichVu: "", NhomDichVu: "", DonGia: 0, DangHoatDong: true, ChuyenKhoa: null };
        $scope.tieuDe = "Thêm dịch vụ";
        $scope.duocSua = true;
        $scope.loi = "";
        hop.showModal();
    };

    // Bấm "Xem" hoặc "Sửa": gọi get theo mã rồi đổ vào các ô.
    $scope.Sua = function (ma, duocSua) {
        $scope.dv = null;
        $scope.loi = "";
        $scope.duocSua = duocSua;
        $scope.tieuDe = duocSua ? "Cập nhật dịch vụ" : "Chi tiết dịch vụ";
        hop.showModal();
        $http({ method: "GET", url: current_url + "/dichvu/" + encodeURIComponent(ma), headers: tieuDeToken() })
            .then(function (res) {
                var x = [].concat(res.data.DuLieu)[0];
                x.ChuyenKhoa = x.ChuyenKhoa || null;
                $scope.dv = x;
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    $scope.Luu = function () {
        var ma = $scope.dv.MaDichVu;
        $scope.dangLuu = true;
        $scope.loi = "";
        $http({
            method: ma ? "PUT" : "POST",
            url: current_url + "/dichvu" + (ma ? "/" + encodeURIComponent(ma) : ""),
            data: angular.extend({}, $scope.dv, { ChuyenKhoa: $scope.dv.ChuyenKhoa || "" }),   // "" = dùng chung
            headers: tieuDeToken()
        }).then(function (res) {
            hop.close();
            window.hienThongBao(res.data.ThongBao);
            $scope.LoadDichVu();
        }, function (res) { $scope.loi = cauLoi(res); })
          .finally(function () { $scope.dangLuu = false; });
    };

    $scope.Xoa = function (x) {
        window.confirmBox("Chuyển dịch vụ \"" + x.TenDichVu + "\" vào thùng rác? Có thể khôi phục trong 30 ngày.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            $http({ method: "DELETE", url: current_url + "/dichvu/" + encodeURIComponent(x.MaDichVu), headers: tieuDeToken() })
                .then(function (res) { window.hienThongBao(res.data.ThongBao); $scope.LoadDichVu(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.Dong = function () { hop.close(); };

    $scope.LoadDichVu();
    $scope.LoadChuyenKhoa();
});
