// Thùng rác: xem dữ liệu đã xóa và khôi phục trong 30 ngày.
var appThungRac = angular.module("AppThungRac", []);

appThungRac.controller("ThungRacCtrl", function ($scope, $http) {
    $scope.ds = [];
    $scope.tuKhoa = "";

    $scope.LoadThungRac = function () {
        $scope.dangTai = true;
        $http({ method: "GET", url: current_url + "/thungrac/getall", headers: tieuDeToken() })
            .then(function (res) { $scope.ds = res.data.DuLieu || []; $scope.loi = ""; },
                  function (res) { $scope.loi = cauLoi(res); })
            .finally(function () { $scope.dangTai = false; });
    };

    $scope.KhoiPhuc = function (x) {
        window.confirmBox("Khôi phục " + x.Loai.toLowerCase() + " " + x.TenBanGhi + "?", "Khôi phục").then(function (dongY) {
            if (!dongY) return;
            $http({ method: "POST", url: current_url + "/thungrac/" + x.MaThungRac + "/khoiphuc", headers: tieuDeToken() })
                .then(function (res) { window.hienThongBao(res.data.ThongBao); $scope.LoadThungRac(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.LoadThungRac();
});
