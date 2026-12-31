(function () {
    "use strict";
    angular.module("MedCareApp", [])
        .factory("ClinicApi", ["$http", "$q", function ($http, $q) {
            function request(method, path, data) {
                var token = localStorage.getItem("token");
                var loginPath = window.location.pathname.indexOf("/admin/") >= 0
                    ? "../../nguoi-dung/dungchung/index.html" : "../../dungchung/index.html";
                if (!token) {
                    window.location.replace(loginPath);
                    return $q.reject(new Error("Vui lòng đăng nhập."));
                }
                return $http({
                    method: method,
                    url: (window.MEDCARE_API_BASE || "") + path,
                    data: data,
                    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }
                }).then(function (response) {
                    if (method !== "GET" && response.data) window.baoThanhCong(response.data.message);
                    return window.moGoi(response.data);
                }, function (response) {
                    if (response.status === 401) {
                        localStorage.removeItem("token");
                        localStorage.removeItem("currentUser");
                        window.location.replace(loginPath);
                    }
                    var message = response.data && (response.data.message || response.data.detail || response.data.title);
                    if (!message && typeof response.data === "string") message = response.data;
                    return $q.reject(new Error(message || "Không thể kết nối máy chủ (" + response.status + ")."));
                });
            }
            return { get: function (path) { return request("GET", path); },
                post: function (path, data) { return request("POST", path, data); },
                put: function (path, data) { return request("PUT", path, data); },
                delete: function (path) { return request("DELETE", path); } };
        }])
        .controller("BookingController", ["$scope", "ClinicApi", function ($scope, api) {
            $scope.form = { specialty: null, startAt: "", reason: "" };
            var earliest = new Date(Date.now() + 60 * 60 * 1000);
            $scope.minStartAt = new Date(earliest.getTime() - earliest.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
            $scope.services = [];
            $scope.specialties = [];
            $scope.selectedServices = [];
            $scope.searchText = "";
            $scope.message = "";
            $scope.loading = false;
            $scope.priceTotal = 0;

            function updateTotal() {
                $scope.priceTotal = $scope.selectedServices.reduce(function (sum, item) {
                    return sum + $scope.priceOf(item);
                }, 0);
            }
            $scope.idOf = function (item) { return item.Id || item.id || ""; };
            $scope.nameOf = function (item) { return item.Name || item.name || ""; };
            $scope.priceOf = function (item) { return Number(item.Price || item.price || 0); };
            $scope.isSelected = function (service) {
                return $scope.selectedServices.some(function (item) { return $scope.idOf(item) === $scope.idOf(service); });
            };
            $scope.toggleService = function (service) {
                var index = $scope.selectedServices.findIndex(function (item) { return $scope.idOf(item) === $scope.idOf(service); });
                if (index >= 0) $scope.selectedServices.splice(index, 1);
                else $scope.selectedServices.push(service);
                updateTotal();
            };
            $scope.specialtyOf = function (item) { return item.Specialty || item.specialty || ""; };
            // Dịch vụ của khoa đang chọn đứng trước, sau đó là dịch vụ dùng chung.
            function specialtyServices() {
                var chosen = $scope.form.specialty;
                if (!chosen) return [];
                var own = $scope.services.filter(function (item) { return $scope.specialtyOf(item) === chosen; });
                return own.concat($scope.services.filter(function (item) { return !$scope.specialtyOf(item); }));
            }
            $scope.visibleServices = function () {
                var term = ($scope.searchText || "").toLocaleLowerCase("vi");
                return specialtyServices().filter(function (item) {
                    return !term || String($scope.nameOf(item)).toLocaleLowerCase("vi").indexOf(term) >= 0;
                });
            };
            $scope.allSelected = function () {
                var list = $scope.visibleServices();
                return list.length > 0 && list.every($scope.isSelected);
            };
            $scope.toggleAll = function () {
                var list = $scope.visibleServices(), select = !$scope.allSelected();
                list.forEach(function (service) {
                    if ($scope.isSelected(service) !== select) $scope.toggleService(service);
                });
            };
            $scope.doctorHint = function () {
                var found = $scope.specialties.filter(function (item) { return $scope.nameOf(item) === $scope.form.specialty; })[0];
                if (!found) return "";
                var names = found.Doctors || found.doctors;
                return names ? "Bác sĩ của khoa: " + names : "Khoa này hiện chưa có bác sĩ.";
            };
            // Đổi khoa thì bỏ các dịch vụ không thuộc khoa mới.
            $scope.$watch("form.specialty", function () {
                var allowed = specialtyServices().map($scope.idOf);
                $scope.selectedServices = $scope.selectedServices.filter(function (item) { return allowed.indexOf($scope.idOf(item)) >= 0; });
                updateTotal();
            });
            $scope.open = function () {
                $scope.message = "";
                var panel = document.getElementById("bookingPanel");
                if (panel) panel.hidden = false;
                var button = document.getElementById("openBooking");
                if (button) button.hidden = true;
            };
            $scope.close = function () {
                document.getElementById("bookingPanel").hidden = true;
                document.getElementById("openBooking").hidden = false;
            };
            $scope.submitBooking = function () {
                if ($scope.loading) return;
                if (!$scope.selectedServices.length) {
                    $scope.message = "Vui lòng chọn ít nhất một dịch vụ khám.";
                    return;
                }
                var specialtyExists = $scope.specialties.some(function (item) {
                    return String($scope.nameOf(item)).toLocaleLowerCase("vi") === String($scope.form.specialty || "").trim().toLocaleLowerCase("vi");
                });
                if (!specialtyExists) {
                    $scope.message = "Vui lòng chọn chuyên khoa trong danh sách của phòng khám.";
                    return;
                }
                if (new Date($scope.form.startAt).getTime() <= Date.now()) {
                    $scope.message = "Thời gian khám phải ở tương lai.";
                    return;
                }
                $scope.loading = true;
                $scope.message = "Đang gửi đăng ký…";
                var selectedIds = $scope.selectedServices.map(function (item) { return $scope.idOf(item); });
                api.post("/benhnhan/lichhen", {
                    specialty: $scope.form.specialty,
                    startAt: new Date($scope.form.startAt).toISOString(),
                    reason: $scope.form.reason || "",
                    serviceIds: selectedIds
                }).then(function (result) {
                    $scope.message = result && result.message
                        || "Đặt lịch thành công. Lễ tân sẽ kiểm tra và xác nhận lịch của bạn.";
                    $scope.form = { specialty: null, startAt: "", reason: "" };
                    $scope.selectedServices = [];
                    updateTotal();
                    if (typeof window.loadPatientPageTable === "function") {
                        window.loadPatientPageTable("appointments").catch(function (error) {
                            $scope.$applyAsync(function () {
                                $scope.message = "Đặt lịch thành công nhưng chưa tải lại được danh sách. " + (error.message || "");
                            });
                        });
                    } else {
                        window.location.reload();
                    }
                }).catch(function (error) {
                    $scope.message = error.message || "Không thể đăng ký lịch khám.";
                }).finally(function () { $scope.loading = false; });
            };

            api.get("/dichvu/getall").then(function (data) { $scope.services = data || []; })
                .catch(function (error) { $scope.message = error.message; });
            api.get("/chuyenkhoa/getall").then(function (data) { $scope.specialties = data || []; });
        }])
        .controller("ServiceCatalogController", ["$scope", "ClinicApi", function ($scope, api) {
            function field(item, key) { return item && (item[key] !== undefined ? item[key] : item[key[0].toLowerCase() + key.slice(1)]); }
            $scope.items = [];
            $scope.specialties = [];
            api.get("/chuyenkhoa/getall").then(function (data) {
                $scope.specialties = (data || []).map(function (item) { return item.Name || item.name; });
            });
            $scope.searchText = "";
            $scope.form = { id: "", name: "", group: "", price: 0, isActive: true };
            $scope.message = "";
            $scope.dialogTitle = "Thêm dịch vụ";
            $scope.loading = false;
            $scope.money = function (value) { return Number(value || 0).toLocaleString("vi-VN") + " đ"; };
            $scope.visibleItems = function () {
                var term = String($scope.searchText || "").toLocaleLowerCase("vi");
                return $scope.items.filter(function (item) {
                    return String(field(item, "Name") || "").toLocaleLowerCase("vi").indexOf(term) >= 0;
                });
            };
            $scope.load = function () {
                $scope.loading = true;
                api.get("/dichvu/getall").then(function (data) { $scope.items = data || []; })
                    .catch(function (error) { $scope.message = error.message; })
                    .finally(function () { $scope.loading = false; });
            };
            $scope.open = function (item) {
                $scope.dialogTitle = item ? "Cập nhật dịch vụ" : "Thêm dịch vụ";
                $scope.form = item ? {
                    id: field(item, "Id"), name: field(item, "Name"), group: field(item, "Group"),
                    price: Number(field(item, "Price") || 0), isActive: field(item, "IsActive") !== false,
                    specialty: field(item, "Specialty") || null
                } : { id: "", name: "", group: "", price: 0, isActive: true, specialty: null };
                $scope.message = "";
                document.getElementById("serviceDialog").showModal();
            };
            $scope.close = function () { document.getElementById("serviceDialog").close(); };
            $scope.detail = function (item) {
                api.get("/dichvu/" + encodeURIComponent(field(item, "Id"))).then(function (result) {
                    var row = Array.isArray(result) ? result[0] : result;
                    row = row || item;
                    showDetailModal("Chi tiết dịch vụ", [["Mã", field(row, "Id")], ["Tên", field(row, "Name")],
                        ["Nhóm", field(row, "Group")], ["Giá", $scope.money(field(row, "Price"))]]);
                }).catch(function (error) { $scope.message = error.message; });
            };
            $scope.save = function () {
                if ($scope.loading) return;
                if (!$scope.form.name || Number($scope.form.price) < 0) {
                    $scope.message = "Vui lòng nhập tên dịch vụ và giá hợp lệ."; return;
                }
                $scope.loading = true;
                var body = { name: $scope.form.name.trim(), group: $scope.form.group,
                    price: Number($scope.form.price), isActive: !!$scope.form.isActive, specialty: $scope.form.specialty || "" };
                var operation = $scope.form.id
                    ? api.put("/dichvu/" + encodeURIComponent($scope.form.id), body)
                    : api.post("/dichvu", body);
                operation.then(function () { $scope.close(); return $scope.load(); })
                    .catch(function (error) { $scope.message = error.message; })
                    .finally(function () { $scope.loading = false; });
            };
            $scope.remove = function (item) {
                confirmBox("Ngừng hoạt động dịch vụ \"" + field(item, "Name") + "\"?").then(function (agreed) {
                    if (!agreed) return;
                    $scope.$apply(function () {
                        $scope.loading = true;
                        api.delete("/dichvu/" + encodeURIComponent(field(item, "Id")))
                            .then(function () { return $scope.load(); })
                            .catch(function (error) { $scope.message = error.message; })
                            .finally(function () { $scope.loading = false; });
                    });
                });
            };
            $scope.load();
        }]);
})();