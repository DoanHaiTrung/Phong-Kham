(function () {
    "use strict";
    var gatewayUrl = (window.MEDCARE_API_BASE
        || window.location.protocol + "//" + window.location.hostname + ":5000/Yuna")
        .replace(/\/$/, "");
    angular.module("MedCare.Shared", [])
        .factory("GatewayApi", ["$http", "$q", "$window", function ($http, $q, $window) {
            function request(method, path, data) {
                return $http({
                    method: method,
                    url: gatewayUrl + "/" + String(path || "").replace(/^\/+/, ""),
                    data: data
                }).then(function (response) {
                    return window.moGoi(response.data);
                }, function (response) {
                    var body = window.moGoi(response.data);
                    var message = body && (body.message || body.title || body.detail);
                    if (!message && typeof body === "string") message = body;
                    var error = new Error(message || "Không thể kết nối Gateway (" + response.status + ").");
                    error.status = response.status;
                    return $q.reject(error);
                });
            }

            return {
                get: function (path) { return request("GET", path); }
            };
        }])
        .factory("PortalBootstrap", ["GatewayApi", "$q", function (api, $q) {
            function read(value, camelName, pascalName) {
                if (!value) return "";
                return value[camelName] !== undefined ? value[camelName] : (value[pascalName] || "");
            }

            function loadCatalog(path) {
                return api.get(path).then(function (items) {
                    return { items: Array.isArray(items) ? items : [], error: "" };
                }, function (error) {
                    return { items: [], error: error.message };
                });
            }

            return {
                load: function (expectedRole) {
                    return api.get("/taikhoan/toi").then(function (response) {
                        var rawPermissions = read(response, "permissions", "Permissions");
                        var user = {
                            accountId: read(response, "accountId", "AccountId"),
                            username: read(response, "username", "Username"),
                            displayName: read(response, "displayName", "DisplayName"),
                            role: read(response, "role", "Role")
                        };
                        if (user.role !== expectedRole)
                            return $q.reject(new Error("Phiên đăng nhập không thuộc khu vực " + expectedRole + "."));

                        var permissions = (Array.isArray(rawPermissions) ? rawPermissions : []).map(function (item) {
                            return {
                                feature: read(item, "feature", "Feature"),
                                canView: !!read(item, "canView", "CanView"),
                                canCreate: !!read(item, "canCreate", "CanCreate"),
                                canEdit: !!read(item, "canEdit", "CanEdit"),
                                canDelete: !!read(item, "canDelete", "CanDelete")
                            };
                        }).filter(function (item) { return !!item.feature; });
                        var cachedUser = {};
                        try { cachedUser = JSON.parse(window.localStorage.getItem("currentUser") || "{}"); } catch (ignore) { }
                        var servicesAreCached = Array.isArray(cachedUser.services) && cachedUser.services.length > 0;
                        var specialtiesAreCached = Array.isArray(cachedUser.specialties) && cachedUser.specialties.length > 0;
                        var serviceCatalog = servicesAreCached
                            ? $q.when({ items: cachedUser.services, error: "" })
                            : loadCatalog("/dichvu/getall");
                        var specialtyCatalog = specialtiesAreCached
                            ? $q.when({ items: cachedUser.specialties, error: "" })
                            : loadCatalog("/chuyenkhoa/getall");
                        return $q.all([serviceCatalog, specialtyCatalog]).then(function (catalogs) {
                            var services = catalogs[0].items;
                            var specialties = catalogs[1].items;
                            window.localStorage.setItem("currentUser", JSON.stringify({
                                accountId: user.accountId,
                                username: user.username,
                                displayName: user.displayName,
                                role: user.role,
                                permissions: permissions,
                                services: services,
                                specialties: specialties
                            }));
                            return {
                                user: user,
                                permissions: permissions,
                                services: services,
                                serviceError: catalogs[0].error,
                                specialties: specialties,
                                specialtyError: catalogs[1].error
                            };
                        });
                    });
                }
            };
        }])
        .config(["$httpProvider", function ($httpProvider) {
            $httpProvider.interceptors.push(["$q", "$window", function ($q, $window) {
                return {
                    request: function (config) {
                        var token = $window.localStorage.getItem("token");
                        if (token) config.headers.Authorization = "Bearer " + token;
                        return config;
                    },
                    responseError: function (response) {
                        if (response.status === 401) {
                            $window.localStorage.removeItem("token");
                            $window.localStorage.removeItem("currentUser");
                            var loginUrl = $window.document.body.getAttribute("data-login-url");
                            if (loginUrl) $window.location.replace(loginUrl);
                        }
                        return $q.reject(response);
                    }
                };
            }]);
        }]);
})();
