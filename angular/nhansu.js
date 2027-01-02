// Nhân sự: LoadNhanSu - XemChiTiet (get theo mã) - Luu (thêm/sửa) - Xoa.
angular.module("AppNhanSu", ["AppChung"]).controller("NhanSuCtrl", function ($scope, GoiApi, DanhMuc) {
    var hop = document.getElementById("nhanSuDialog");
    var boPhanKhac = ["Tiếp đón - Thu phí", "Dược - Nhà thuốc", "Điều hành"];
    var chuyenKhoa = [];
    $scope.listNhanSu = [];
    $scope.dsVaiTro = ["Admin", "Bác sĩ", "Dược sĩ", "Lễ tân"];
    $scope.tuKhoa = "";
    $scope.vaiTro = null;
    $scope.trangThai = "";

    $scope.LoadNhanSu = function () {
        GoiApi.LayDanhSach(api.nhanSu)
            .then(function (res) { $scope.listNhanSu = res.DuLieu || []; },
                  function (res) { window.showApiError(new Error(cauLoi(res))); });
    };

    function GanBoPhan() {
        var ns = $scope.ns;
        var ds = chuyenKhoa.concat(ns && ns.VaiTro === "Bác sĩ" ? [] : boPhanKhac);
        if (ns && ns.BoPhan && ds.indexOf(ns.BoPhan) < 0) ds.push(ns.BoPhan);
        $scope.dsBoPhan = ds;
    }

    function LoadChuyenKhoa() {
        DanhMuc.LayChuyenKhoa().then(function (ds) { chuyenKhoa = ds; GanBoPhan(); });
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

    //thêm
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

    //xem chi tiết / sửa
    $scope.XemChiTiet = function (maTaiKhoan) {
        $scope.ns = null;
        $scope.laMoi = false;
        $scope.loi = "";
        hop.showModal();
        GoiApi.LayTheoMa(api.nhanSu, maTaiKhoan)
            .then(function (res) {
                $scope.ns = res.DuLieu;
                $scope.ns.BoPhan = $scope.ns.BoPhan || null;
                $scope.ns.NgaySinh = sangNgay($scope.ns.NgaySinh);
                $scope.ns.NgayVaoLam = sangNgay($scope.ns.NgayVaoLam);
                $scope.coCCCD = !!$scope.ns.CCCD;
                GanBoPhan();
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    //lưu (thêm mới hoặc cập nhật)
    $scope.Luu = function () {
        var duLieu = angular.copy($scope.ns);
        duLieu.NgaySinh = sangChuoi($scope.ns.NgaySinh);
        duLieu.NgayVaoLam = sangChuoi($scope.ns.NgayVaoLam);
        duLieu.BoPhan = duLieu.BoPhan || "";
        $scope.dangLuu = true;
        $scope.loi = "";
        ($scope.laMoi ? GoiApi.Them(api.nhanSu, duLieu) : GoiApi.Sua(api.nhanSu, duLieu.MaTaiKhoan, duLieu))
        .then(function (res) {
            hop.close();
            window.hienThongBao(res.ThongBao);
            $scope.LoadNhanSu();
        }, function (res) { $scope.loi = cauLoi(res); })
          .finally(function () { $scope.dangLuu = false; });
    };

    //xóa
    $scope.Xoa = function (x) {
        window.confirmBox("Xóa hồ sơ nhân sự " + x.HoTen + "? Dữ liệu bị xóa được lưu lại trong nhật ký.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            GoiApi.Xoa(api.nhanSu, x.MaTaiKhoan)
                .then(function (res) { window.hienThongBao(res.ThongBao); $scope.LoadNhanSu(); },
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
