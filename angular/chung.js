// Phần xử lý dùng chung: token, gọi API, tài khoản, danh mục. Đường dẫn khai báo ở global.js.
function tieuDeToken() {
    return { "Authorization": "Bearer " + localStorage.getItem("token"), "Content-Type": "application/json" };
}
// Ô <input type="date"> của AngularJS cần kiểu Date; API dùng chuỗi "yyyy-MM-dd".
function sangNgay(chuoi) { return chuoi ? new Date(String(chuoi).slice(0, 10) + "T00:00:00") : null; }
function sangChuoi(ngay) {
    if (!ngay) return null;
    return new Date(ngay.getTime() - ngay.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function cauLoi(res) {
    var d = res.data || {};
    if (res.status === 403) return "Bạn không có quyền với dữ liệu này.";
    return d.ThongBao || d.message || "Không thể kết nối máy chủ.";
}

// Phần dùng chung: nút biểu tượng, xử lý phiên hết hạn và đọc tài khoản đang đăng nhập.
angular.module("AppChung", [])
    .config(["$httpProvider", function ($httpProvider) {
        $httpProvider.interceptors.push(["$q", function ($q) {
            return {
                responseError: function (res) {
                    if (res.status === 401) {
                        localStorage.removeItem("token");
                        localStorage.removeItem("currentUser");
                        window.location.replace(window.commonPagePath("index.html"));
                    }
                    return $q.reject(res);
                }
            };
        }]);
    }])
    .directive("nutIcon", function () {
        return {
            link: function (scope, element, attrs) { window.setActionButtonIcon(element[0], attrs.nutIcon, attrs.title); }
        };
    })
    // Một nơi gọi API cho mọi màn hình, luôn đính kèm token.
    .factory("GoiApi", ["$http", function ($http) {
        function Goi(method, url, data) {
            return $http({ method: method, url: url, data: data, headers: tieuDeToken() })
                .then(function (res) { return res.data; });   // { ThongBao, DuLieu }
        }
        function theoMa(url, ma) { return url + "/" + encodeURIComponent(ma); }
        return {
            LayDanhSach: function (url) { return Goi("GET", url + "/getall"); },           //danh sách
            LayTheoMa: function (url, ma) { return Goi("GET", theoMa(url, ma)); },         //xem chi tiết
            Them: function (url, duLieu) { return Goi("POST", url, duLieu); },             //thêm
            Sua: function (url, ma, duLieu) { return Goi("PUT", theoMa(url, ma), duLieu); }, //sửa
            Xoa: function (url, ma) { return Goi("DELETE", theoMa(url, ma)); },            //xóa
            ThaoTac: function (url, ma, viec) { return Goi("POST", theoMa(url, ma) + "/" + viec); }, //check-in, hoàn tác...
            NhapTep: function (url, tep) {                                                  //nhập tệp
                var duLieu = new FormData();
                duLieu.append("TepTin", tep);
                // Content-Type để trống cho trình duyệt tự đặt kiểu multipart.
                return $http({ method: "POST", url: url, data: duLieu, transformRequest: angular.identity,
                    headers: { "Authorization": tieuDeToken().Authorization, "Content-Type": undefined } })
                    .then(function (res) { return res.data; });
            }
        };
    }])
    // Danh mục dùng chung cho nhiều màn hình.
    .factory("DanhMuc", ["GoiApi", function (GoiApi) {
        return {
            //lấy tên các chuyên khoa
            LayChuyenKhoa: function () {
                return GoiApi.LayDanhSach(api.chuyenKhoa).then(function (res) {
                    return (res.DuLieu || []).map(function (x) { return x.TenChuyenKhoa; });
                });
            }
        };
    }])
    .factory("TaiKhoan", ["$http", function ($http) {
        return {
            // Lấy vai trò hiện tại; lưu lại để coQuyen() trong common.js dùng được.
            Lay: function () {
                return $http({ method: "GET", url: api.taiKhoanToi, headers: tieuDeToken() })
                    .then(function (res) {
                        var vaiTro = res.data.DuLieu.VaiTro;
                        localStorage.setItem("currentUser", JSON.stringify(window.moGoi(res.data)));
                        return vaiTro;
                    });
            }
        };
    }]);

function coTu(tuKhoa, cacGiaTri) {
    return cacGiaTri.join(" ").toLocaleLowerCase("vi").indexOf(String(tuKhoa || "").trim().toLocaleLowerCase("vi")) >= 0;
}
function ngayVN(giaTri) { return giaTri ? new Date(giaTri).toLocaleDateString("vi-VN") : ""; }
function homNay() { return sangChuoi(new Date()); }
// Bấm tiêu đề cột để sắp xếp; danh sách ngắn lại thì quay về trang đầu.
function ganBang($scope) {
    $scope.SapXep = function (cot) {
        $scope.nguoc = $scope.cot === cot && !$scope.nguoc;
        $scope.cot = cot;
    };
    $scope.$watch("loc.length", function (n) { if (($scope.trang - 1) * 25 >= n) $scope.trang = 1; });
}
