(() => {
    "use strict";

    angular.module("MedCareCore", []).factory("ApiClient", ["$http", "$q", function ($http, $q) {
        function request(path, options = {}) {
            const method = String(options.method || "GET").toUpperCase();
            const apiBase = String(window.MEDCARE_API_BASE || "").replace(/\/+$/, "");
            if (!apiBase) return $q.reject(new Error("Chưa cấu hình địa chỉ Gateway/API. Hãy kiểm tra api-config.js."));
            const value = String(path);
            const queryIndex = value.indexOf("?");
            const route = queryIndex < 0 ? value : value.slice(0, queryIndex);
            const query = queryIndex < 0 ? "" : value.slice(queryIndex);
            const translated = typeof window.translateApiPath === "function"
                ? window.translateApiPath(route, method)
                : route;
            const token = localStorage.getItem("token");
            if (!token) {
                const loginPage = window.MEDCARE_FRONTEND_ROOT ? new URL("index.html", window.MEDCARE_FRONTEND_ROOT).href : "../../index.html";
                window.location.replace(loginPage);
                return $q.reject(new Error("Vui lòng đăng nhập để tiếp tục."));
            }

            const apiKey = localStorage.getItem("apiKey");
            const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
            const config = {
                method,
                url: `${apiBase}${translated}${query}`,
                headers: {
                    ...(apiKey ? { "X-API-Key": apiKey } : {}),
                    Authorization: `Bearer ${token}`,
                    ...(isFormData ? {} : { "Content-Type": "application/json" }),
                    ...(options.headers || {})
                }
            };
            if (options.body !== undefined) config.data = options.body;
            if (isFormData) config.headers["Content-Type"] = undefined;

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
                if (response.status === 401) {
                    localStorage.removeItem("token");
                    localStorage.removeItem("currentUser");
                    const loginPage = window.MEDCARE_FRONTEND_ROOT ? new URL("index.html", window.MEDCARE_FRONTEND_ROOT).href : "../../index.html";
                    window.location.replace(loginPage);
                }
                const body = response.data;
                const message = body && typeof body === "object" ? body.message || body.detail || body.title : body;
                if (Number(response.status) <= 0)
                    return $q.reject(new Error("Không thể kết nối Gateway. Vui lòng kiểm tra Gateway/API rồi thử lại."));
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
