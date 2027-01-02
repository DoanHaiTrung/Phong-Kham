// Danh mục dịch vụ: LoadDichVu (danh sách) - Sua (get theo mã) - Luu (thêm/sửa) - Xoa.
angular.module("AppDichVu", ["AppChung"]).controller("DichVuCtrl", function ($scope, GoiApi, DanhMuc) {
    var hop = document.getElementById("serviceDialog");
    $scope.listDichVu = [];
    $scope.listChuyenKhoa = [];
    $scope.tuKhoa = "";

    $scope.LoadDichVu = function () {
        GoiApi.LayDanhSach(api.dichVu)
            .then(function (res) { $scope.listDichVu = res.DuLieu || []; },
                  function (res) { window.hienThongBao(cauLoi(res)); });
    };

    $scope.LoadChuyenKhoa = function () {
        DanhMuc.LayChuyenKhoa().then(function (ds) { $scope.listChuyenKhoa = ds; });
    };

    $scope.locDong = function (x) { return coTu($scope.tuKhoa, [x.MaDichVu, x.TenDichVu, x.ChuyenKhoa, x.NhomDichVu]); };
    $scope.tien = function (so) { return Number(so || 0).toLocaleString("vi-VN") + " đ"; };

    // Bấm "Thêm dịch vụ": form trống.
    //thêm
    $scope.Them = function () {
        $scope.dv = { TenDichVu: "", NhomDichVu: "", DonGia: 0, DangHoatDong: true, ChuyenKhoa: null };
        $scope.tieuDe = "Thêm dịch vụ";
        $scope.duocSua = true;
        $scope.loi = "";
        hop.showModal();
    };

    // Bấm "Xem" hoặc "Sửa": gọi get theo mã rồi đổ vào các ô.
    //xem chi tiết / sửa
    $scope.Sua = function (ma, duocSua) {
        $scope.dv = null;
        $scope.loi = "";
        $scope.duocSua = duocSua;
        $scope.tieuDe = duocSua ? "Cập nhật dịch vụ" : "Chi tiết dịch vụ";
        hop.showModal();
        GoiApi.LayTheoMa(api.dichVu, ma)
            .then(function (res) {
                var x = [].concat(res.DuLieu)[0];
                x.ChuyenKhoa = x.ChuyenKhoa || null;
                $scope.dv = x;
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    //lưu (thêm mới hoặc cập nhật)
    $scope.Luu = function () {
        var ma = $scope.dv.MaDichVu;
        $scope.dangLuu = true;
        $scope.loi = "";
        var duLieu = angular.extend({}, $scope.dv, { ChuyenKhoa: $scope.dv.ChuyenKhoa || "" });   // "" = dùng chung
        (ma ? GoiApi.Sua(api.dichVu, ma, duLieu) : GoiApi.Them(api.dichVu, duLieu))
        .then(function (res) {
            hop.close();
            window.hienThongBao(res.ThongBao);
            $scope.LoadDichVu();
        }, function (res) { $scope.loi = cauLoi(res); })
          .finally(function () { $scope.dangLuu = false; });
    };

    //xóa
    $scope.Xoa = function (x) {
        window.confirmBox("Xóa dịch vụ \"" + x.TenDichVu + "\"? Dữ liệu bị xóa được lưu lại trong nhật ký.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            GoiApi.Xoa(api.dichVu, x.MaDichVu)
                .then(function (res) { window.hienThongBao(res.ThongBao); $scope.LoadDichVu(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.Dong = function () { hop.close(); };

    $scope.LoadDichVu();
    $scope.LoadChuyenKhoa();
});
