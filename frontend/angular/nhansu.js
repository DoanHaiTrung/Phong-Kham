// Nhân sự: LoadNhanSu - XemChiTiet (get theo mã) - Luu (thêm/sửa) - Xoa.
angular.module("AppNhanSu", ["AppChung"]).controller("NhanSuCtrl", function ($scope, $http) {
    var hop = document.getElementById("nhanSuDialog");
    var url = current_url + "/nhansu";
    var boPhanKhac = ["Tiếp đón - Thu phí", "Dược - Nhà thuốc", "Điều hành"];
    var chuyenKhoa = [];
    $scope.listNhanSu = [];
    $scope.dsVaiTro = ["Admin", "Bác sĩ", "Dược sĩ", "Lễ tân"];
    $scope.tuKhoa = "";
    $scope.vaiTro = null;
    $scope.trangThai = "";

    $scope.LoadNhanSu = function () {
        $http({ method: "GET", url: url + "/getall", headers: tieuDeToken() })
            .then(function (res) { $scope.listNhanSu = res.data.DuLieu || []; },
                  function (res) { window.showApiError(new Error(cauLoi(res))); });
    };

    function GanBoPhan() {
        var ns = $scope.ns;
        var ds = chuyenKhoa.concat(ns && ns.VaiTro === "Bác sĩ" ? [] : boPhanKhac);
        if (ns && ns.BoPhan && ds.indexOf(ns.BoPhan) < 0) ds.push(ns.BoPhan);
        $scope.dsBoPhan = ds;
    }

    function LoadChuyenKhoa() {
        $http({ method: "GET", url: current_url + "/chuyenkhoa/getall", headers: tieuDeToken() })
            .then(function (res) {
                chuyenKhoa = (res.data.DuLieu || []).map(function (x) { return x.TenChuyenKhoa; });
                GanBoPhan();
            });
    }

    $scope.locDong = function (x) {
        if ($scope.vaiTro && x.VaiTro !== $scope.vaiTro) return false;
        if ($scope.trangThai && ($scope.trangThai === "active") !== !!x.DangLamViec) return false;
        return coTu($scope.tuKhoa, [x.HoTen, x.username, x.Email, x.SoDienThoai, x.VaiTro, x.ChucDanh, x.BoPhan, x.HocVi, x.CCCD]);
    };
    $scope.dem = function (vaiTro) {
        return $scope.listNhanSu.filter(function (x) { return !vaiTro || x.VaiTro === vaiTro; }).length;
    };
    $scope.ngay = ngayVN;

    $scope.Them = function () {
        $scope.ns = { MaTaiKhoan: "", HoTen: "", CCCD: "", ChucDanh: "", BoPhan: null, HocVi: "", NgaySinh: null, GioiTinh: "",
            DiaChi: "", ChungChiHanhNghe: "", SoNamKinhNghiem: null, GioiThieu: "", Email: "", SoDienThoai: "",
            NgayVaoLam: null, DangLamViec: true };
        $scope.laMoi = true;
        $scope.coCCCD = false;
        $scope.loi = "";
        GanBoPhan();
        hop.showModal();
    };

    $scope.XemChiTiet = function (maTaiKhoan) {
        $scope.ns = null;
        $scope.laMoi = false;
        $scope.loi = "";
        hop.showModal();
        $http({ method: "GET", url: url + "/" + encodeURIComponent(maTaiKhoan), headers: tieuDeToken() })
            .then(function (res) {
                $scope.ns = res.data.DuLieu;
                $scope.ns.BoPhan = $scope.ns.BoPhan || null;
                $scope.ns.NgaySinh = sangNgay($scope.ns.NgaySinh);
                $scope.ns.NgayVaoLam = sangNgay($scope.ns.NgayVaoLam);
                $scope.coCCCD = !!$scope.ns.CCCD;
                GanBoPhan();
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    $scope.Luu = function () {
        var duLieu = angular.copy($scope.ns);
        duLieu.NgaySinh = sangChuoi($scope.ns.NgaySinh);
        duLieu.NgayVaoLam = sangChuoi($scope.ns.NgayVaoLam);
        duLieu.BoPhan = duLieu.BoPhan || "";
        $scope.dangLuu = true;
        $scope.loi = "";
        $http({
            method: $scope.laMoi ? "POST" : "PUT",
            url: url + ($scope.laMoi ? "" : "/" + encodeURIComponent(duLieu.MaTaiKhoan)),
            data: duLieu,
            headers: tieuDeToken()
        }).then(function (res) {
            hop.close();
            window.hienThongBao(res.data.ThongBao);
            $scope.LoadNhanSu();
        }, function (res) { $scope.loi = cauLoi(res); })
          .finally(function () { $scope.dangLuu = false; });
    };

    $scope.Xoa = function (x) {
        window.confirmBox("Chuyển hồ sơ nhân sự " + x.HoTen + " vào thùng rác? Có thể khôi phục trong 30 ngày.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            $http({ method: "DELETE", url: url + "/" + encodeURIComponent(x.MaTaiKhoan), headers: tieuDeToken() })
                .then(function (res) { window.hienThongBao(res.data.ThongBao); $scope.LoadNhanSu(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.XuatExcel = function () {
        var dong = $scope.listNhanSu.filter($scope.locDong).map(function (x) {
            return [x.HoTen, x.VaiTro, x.ChucDanh, x.HocVi, x.BoPhan, x.CCCD, x.ChungChiHanhNghe, x.Email, x.SoDienThoai,
                ngayVN(x.NgayVaoLam), x.DangLamViec ? "Đang làm việc" : "Đã nghỉ"];
        });
        window.exportExcelFile(["Họ tên", "Vai trò", "Chức danh", "Học vị", "Chuyên khoa / bộ phận", "CCCD", "Chứng chỉ hành nghề",
            "Email", "Điện thoại", "Ngày vào làm", "Trạng thái làm việc"], dong, "nhan-su-" + homNay() + ".xls", "Nhân sự");
    };

    $scope.Dong = function () { hop.close(); };

    window.mountPage("Quản lý nhân sự", "staff");
    $scope.LoadNhanSu();
    LoadChuyenKhoa();
});
