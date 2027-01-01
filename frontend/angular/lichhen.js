// Lịch hẹn: LoadLichHen - Sua (get theo mã) - Luu - Xoa; thêm lịch dùng hộp tiếp nhận (tiep-nhan.js).
angular.module("MedCare.Receptionist").requires.push("AppChung");
angular.module("MedCare.Receptionist").controller("LichHenCtrl", function ($scope, $http, TaiKhoan) {
    var hop = document.getElementById("lichHenDialog");
    var url = current_url + "/lichhen";
    var cuaToi = new URLSearchParams(location.search).get("view") === "mine";
    var maBenhNhan = new URLSearchParams(location.search).get("patientId");
    $scope.listLichHen = [];
    $scope.tuKhoa = "";
    $scope.trangThai = null;
    $scope.ngayLoc = null;
    $scope.trang = 1;
    ganBang($scope);

    $scope.LoadLichHen = function () {
        $http({ method: "GET", url: url + "/getall" + (cuaToi && maBenhNhan ? "?patientId=" + encodeURIComponent(maBenhNhan) : ""), headers: tieuDeToken() })
            .then(function (res) {
                $scope.listLichHen = res.data.DuLieu || [];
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
            $http({ method: "POST", url: url + "/" + encodeURIComponent(x.MaLichHen) + "/" + viec, headers: tieuDeToken() })
                .then(function (res) { window.hienThongBao(res.data.ThongBao); $scope.LoadLichHen(); },
                      function (res) { window.hienThongBao(cauLoi(res)); });
        });
    };

    $scope.Them = function () { window.openBookingDialog({ onCreated: function () { $scope.LoadLichHen(); } }); };

    $scope.Sua = function (ma, duocSua) {
        $scope.lh = null;
        $scope.loi = "";
        $scope.duocSua = duocSua;
        hop.showModal();
        $http({ method: "GET", url: url + "/" + encodeURIComponent(ma), headers: tieuDeToken() })
            .then(function (res) {
                $scope.lh = res.data.DuLieu;
                var gio = new Date($scope.lh.ThoiGianHen);
                gio.setSeconds(0, 0);
                $scope.lh.ThoiGianHen = gio;
                $scope.dsChuyenKhoa = [$scope.lh.ChuyenKhoa];
                LoadChuyenKhoa($scope.lh.ChuyenKhoa);
            }, function (res) { $scope.loi = cauLoi(res); });
    };

    function LoadChuyenKhoa(hienTai) {
        $http({ method: "GET", url: current_url + "/chuyenkhoa/getall", headers: tieuDeToken() })
            .then(function (res) {
                var ds = (res.data.DuLieu || []).map(function (x) { return x.TenChuyenKhoa; });
                if (hienTai && ds.indexOf(hienTai) < 0) ds.push(hienTai);
                $scope.dsChuyenKhoa = ds;
            });
    }

    $scope.Luu = function () {
        var x = $scope.lh;
        $scope.dangLuu = true;
        $scope.loi = "";
        $http({
            method: "PUT", url: url + "/" + encodeURIComponent(x.MaLichHen), headers: tieuDeToken(),
            data: { MaBenhNhan: x.MaBenhNhan, ChuyenKhoa: x.ChuyenKhoa, ThoiGianHen: x.ThoiGianHen.toISOString(),
                LyDoKham: x.LyDoKham || "", TrangThai: x.TrangThai }
        }).then(function (res) {
            hop.close();
            window.hienThongBao(res.data.ThongBao);
            $scope.LoadLichHen();
        }, function (res) { $scope.loi = cauLoi(res); })
          .finally(function () { $scope.dangLuu = false; });
    };

    $scope.Xoa = function (x) {
        window.confirmBox("Chuyển lịch hẹn " + x.MaLichHen + " vào thùng rác? Có thể khôi phục trong 30 ngày.", "Xóa").then(function (dongY) {
            if (!dongY) return;
            $http({ method: "DELETE", url: url + "/" + encodeURIComponent(x.MaLichHen), headers: tieuDeToken() })
                .then(function (res) { window.hienThongBao(res.data.ThongBao); $scope.LoadLichHen(); },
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
