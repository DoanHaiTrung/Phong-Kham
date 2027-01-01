// Khai báo dùng chung cho các trang AngularJS: địa chỉ API và token đăng nhập.
var current_url = window.MEDCARE_API_BASE;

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
    .factory("TaiKhoan", ["$http", function ($http) {
        return {
            // Lấy vai trò hiện tại; lưu lại để coQuyen() trong common.js dùng được.
            Lay: function () {
                return $http({ method: "GET", url: current_url + "/taikhoan/toi", headers: tieuDeToken() })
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
