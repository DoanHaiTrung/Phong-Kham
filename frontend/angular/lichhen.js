// Lịch hẹn: LoadLichHen - Sua (get theo mã) - Luu - Xoa; thêm lịch dùng hộp tiếp nhận (tiep-nhan.js).
angular.module("MedCare.Receptionist").requires.push("AppChung");
angular.module("MedCare.Receptionist").controller("LichHenCtrl", function ($scope, GoiApi, DanhMuc, TaiKhoan) {
    var hop = document.getElementById("lichHenDialog");
    var cuaToi = new URLSearchParams(location.search).get("view") === "mine";
    var maBenhNhan = new URLSearchParams(location.search).get("patientId");
    $scope.listLichHen = [];
    $scope.tuKhoa = "";
    $scope.trangThai = null;
    $scope.ngayLoc = null;
    $scope.trang = 1;
    ganBang($scope);

    $scope.LoadLichHen = function () {
        GoiApi.LayDanhSach(api.lichHen)
            .then(function (res) {
                $scope.listLichHen = (res.DuLieu || []).filter(function (x) { return !(cuaToi && maBenhNhan) || x.MaBenhNhan === maBenhNhan; });
                $scope.dsTrangThai = $scope.listLichHen.map(function (x) { return x.TrangThai; })
                    .filter(function (v, i, ds) { return v && ds.indexOf(v) === i; }).sort();
            }, function (res) { window.showApiError(new Error(cauLoi(res))); });
    };

    $scope.locDong = function (x) {
        if ($scope.trangThai && x.TrangThai !== $scope.trangThai) return false;
        if ($scope.ngayLoc && sangChuoi(new Date(x.ThoiGianHen)) !== sangChuoi($scope.ngayLoc)) return false;
        return coTu($scope.tuKhoa, [x.MaLichHen, x.MaBenhNhan, x.TenBenhNhan, x.BacSi, x.ChuyenKhoa]);
    };
    $scope.gio = function (v) { return new Date(v).toLocaleString("vi-VN"); };
    $scope.coTheKham = function (x) { return $scope.laBacSi && ["Đã check-in", "Đang khám"].indexOf(x.TrangThai) >= 0; };

    // "Đã tới", "Không tới", "Hoàn tác" của lễ tân.
    $scope.TiepNhan = function (x, viec) {
        var hoi = viec === "khongtoi"
            ? window.confirmBox("Đánh dấu " + x.TenBenhNhan + " không tới? Bệnh nhân sẽ phải đặt lịch mới.")
            : Promise.resolve(true);
        hoi.then(function (dongY) {
            if (!dongY) return;
            GoiApi.ThaoTac(api.lichHen, x.MaLichHen, viec)
                .then(function (res) { window.hienThongBao(res.ThongBao); $scope.LoadLichHen(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    //thêm
    $scope.Them = function () { window.openBookingDialog({ onCreated: function () { $scope.LoadLichHen(); } }); };

    //xem chi tiết / sửa
    $scope.Sua = function (ma, duocSua) {
        $scope.lh = null;
        $scope.loi = "";
        $scope.duocSua = duocSua;
        hop.showModal();
        GoiApi.LayTheoMa(api.lichHen, ma)
            .then(function (res) {
                $scope.lh = res.DuLieu;
                var gio = new Date($scope.lh.ThoiGianHen);
                gio.setSeconds(0, 0);
                $scope.lh.ThoiGianHen = gio;
                $scope.dsChuyenKhoa = [$scope.lh.ChuyenKhoa];
                LoadChuyenKhoa($scope.lh.ChuyenKhoa);
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    function LoadChuyenKhoa(hienTai) {
        DanhMuc.LayChuyenKhoa().then(function (ds) {
            if (hienTai && ds.indexOf(hienTai) < 0) ds.push(hienTai);
            $scope.dsChuyenKhoa = ds;
        });
    }

    //lưu (thêm mới hoặc cập nhật)
    $scope.Luu = function () {
        var x = $scope.lh;
        $scope.dangLuu = true;
        $scope.loi = "";
        GoiApi.Sua(api.lichHen, x.MaLichHen, { MaBenhNhan: x.MaBenhNhan, ChuyenKhoa: x.ChuyenKhoa,
            ThoiGianHen: x.ThoiGianHen.toISOString(), LyDoKham: x.LyDoKham || "", TrangThai: x.TrangThai
        }).then(function (res) {
            hop.close();
            window.hienThongBao(res.ThongBao);
            $scope.LoadLichHen();
        }, function (res) { $scope.loi = cauLoi(res); })
          .finally(function () { $scope.dangLuu = false; });
    };

    //xóa
    $scope.Xoa = function (x) {
        window.confirmBox("Xóa lịch hẹn " + x.MaLichHen + "? Dữ liệu bị xóa được lưu lại trong nhật ký.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            GoiApi.Xoa(api.lichHen, x.MaLichHen)
                .then(function (res) { window.hienThongBao(res.ThongBao); $scope.LoadLichHen(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.XuatExcel = function () {
        var dong = $scope.listLichHen.filter($scope.locDong).map(function (x) {
            return [x.MaLichHen, x.MaBenhNhan, x.TenBenhNhan, x.SoDienThoaiBenhNhan, x.EmailBenhNhan,
                $scope.gio(x.ThoiGianHen), x.ChuyenKhoa, x.BacSi, x.LyDoKham, x.TrangThai];
        });
        window.exportExcelFile(["Mã lịch", "Mã bệnh nhân", "Bệnh nhân", "Điện thoại", "Email", "Thời gian", "Chuyên khoa", "Bác sĩ", "Lý do khám", "Trạng thái"],
            dong, "lich-hen-" + homNay() + ".xls", "Lịch hẹn");
    };

    $scope.Dong = function () { hop.close(); };

    TaiKhoan.Lay().then(function (vaiTro) {
        $scope.laBacSi = vaiTro === "Bác sĩ" && !cuaToi;
        window.mountPage(cuaToi ? "Lịch hẹn của tôi" : $scope.laBacSi ? "Hàng đợi khám theo chuyên khoa" : "Quản lý lịch hẹn", "appointments");
        $scope.duocQuanLy = !cuaToi && window.coQuyen("Lịch hẹn", ["Admin"]);
        // Lễ tân bị Admin tắt quyền sửa lịch thì không được tiếp nhận.
        var quyen = (JSON.parse(localStorage.getItem("currentUser")).permissions || [])
            .filter(function (q) { return q.feature === "Lịch hẹn"; })[0];
        var leTan = !cuaToi && vaiTro === "Lễ tân" && (!quyen || quyen.canEdit !== false);
        $scope.duocTiepNhan = $scope.duocQuanLy || leTan;
    }).finally($scope.LoadLichHen);
});
