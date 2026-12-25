var current_url = window.MEDCARE_API_BASE;

(() => {
    "use strict";

    const apiBase = () => String(current_url || window.MEDCARE_API_BASE || "").replace(/\/+$/, "");
    const loginUrl = () => window.MEDCARE_FRONTEND_ROOT
        ? new URL("index.html", window.MEDCARE_FRONTEND_ROOT).href
        : "../../index.html";
    const isFormData = (data) => typeof FormData !== "undefined" && data instanceof FormData;

    angular.module("MedCare", []).config(["$httpProvider", function ($httpProvider) {
        $httpProvider.interceptors.push(["$q", function ($q) {
            return {
                request: function (config) {
                    const base = apiBase();
                    if (base && String(config.url || "").startsWith(base)) {
                        const token = localStorage.getItem("token");
                        if (token) {
                            config.headers = config.headers || {};
                            config.headers.Authorization = `Bearer ${token}`;
                        }
                    }

                    if (isFormData(config.data)) {
                        config.headers = config.headers || {};
                        config.headers["Content-Type"] = undefined;
                        config.transformRequest = angular.identity;
                    }
                    return config;
                },
                responseError: function (response) {
                    const base = apiBase();
                    const url = String(response?.config?.url || "");
                    const method = String(response?.config?.method || "").toUpperCase();
                    const isLoginRequest = method === "POST" && (url === `${base}/login` || url.startsWith(`${base}/login?`));

                    if (response?.status === 401 && !isLoginRequest) {
                        localStorage.removeItem("token");
                        localStorage.removeItem("currentUser");
                        window.location.replace(loginUrl());
                    }

                    if (response?.status === -1) {
                        const message = "Không kết nối được Gateway";
                        if (response.data && typeof response.data === "object") response.data.message = message;
                        else response.data = { message };
                    }
                    return $q.reject(response);
                }
            };
        }]);
    }]);

    // Compatibility bridge for pages that are being migrated in later steps.
    // New page controllers should call $http directly with current_url.
    angular.module("MedCareCore", ["MedCare"]).factory("ApiClient", ["$http", "$q", function ($http, $q) {
        function request(path, options = {}) {
            const method = String(options.method || "GET").toUpperCase();
            const base = apiBase();
            if (!base) return $q.reject(new Error("Chưa cấu hình địa chỉ Gateway/API. Hãy kiểm tra api-config.js."));
            const value = String(path);
            const queryIndex = value.indexOf("?");
            const route = queryIndex < 0 ? value : value.slice(0, queryIndex);
            const query = queryIndex < 0 ? "" : value.slice(queryIndex);
            const translated = typeof window.translateApiPath === "function"
                ? window.translateApiPath(route, method)
                : route;
            const token = localStorage.getItem("token");
            if (!token) {
                window.location.replace(loginUrl());
                return $q.reject(new Error("Vui lòng đăng nhập để tiếp tục."));
            }

            const apiKey = localStorage.getItem("apiKey");
            const formData = isFormData(options.body);
            const config = {
                method,
                url: `${base}${translated}${query}`,
                headers: {
                    ...(apiKey ? { "X-API-Key": apiKey } : {}),
                    ...(formData ? {} : { "Content-Type": "application/json" }),
                    ...(options.headers || {})
                }
            };
            if (options.body !== undefined) config.data = options.body;

            let abortHandler;
            if (options.signal) {
                const canceler = $q.defer();
                abortHandler = () => canceler.resolve();
                if (options.signal.aborted) abortHandler();
                else options.signal.addEventListener("abort", abortHandler, { once: true });
                config.timeout = canceler.promise;
            }

            return $http(config).then((response) => {
                const data = response.status === 204 ? null : response.data;
                if (method !== "GET") {
                    const fallback = method === "DELETE"
                        ? "Đã xóa dữ liệu thành công."
                        : method === "PUT" || method === "PATCH"
                            ? "Cập nhật thành công."
                            : "Thao tác thành công.";
                    const message = data && typeof data === "object" ? data.message : null;
                    window.dispatchEvent(new CustomEvent("medcare:api-success", {
                        detail: { message: message || options.successMessage || fallback }
                    }));
                }
                return data;
            }).catch((response) => {
                response = response || {};
                if (options.signal?.aborted) {
                    const cancelled = new Error("Yêu cầu đã bị hủy.");
                    cancelled.name = "AbortError";
                    return $q.reject(cancelled);
                }
                const body = response.data;
                const message = body && typeof body === "object" ? body.message || body.detail || body.title : body;
                if (Number(response.status) <= 0)
                    return $q.reject(new Error(message || "Không kết nối được Gateway"));
                return $q.reject(new Error(message || `Yêu cầu thất bại (${response.status}).`));
            }).finally(() => {
                if (abortHandler) options.signal.removeEventListener("abort", abortHandler);
            });
        }
        return { request };
    }]);

    angular.module("MedCareShell", ["MedCareCore", "MedCareHome"]).run(["$injector", function ($injector) {
        window.MedCareAngular = {
            service: function (name) {
                if (!$injector.has(name)) throw new Error("Angular service chưa được đăng ký: " + name);
                return $injector.get(name);
            }
        };
    }]);
})();
