(() => {
    "use strict";

    angular.module("MedCareAdmin", ["MedCareCore"]).factory("AdminApi", ["ApiClient", function (api) {
        return {
            request: (path, options) => api.request(path, options),
            dashboard: () => api.request("/reports/daily-summary"),
            appointments: () => api.request("/appointments"),
            prescriptions: () => api.request("/prescriptions"),
            drugs: () => api.request("/drugs"),
            paidInvoices: (query = "") => api.request(`/reports/paid-invoices${query ? `?${query}` : ""}`),
            revenueByDoctor: (query = "") => api.request(`/reports/revenue-by-doctor${query ? `?${query}` : ""}`),
            analysis: (type, query = "") => api.request(`/reports/analysis/${encodeURIComponent(type)}${query ? `?${query}` : ""}`),
            staff: () => api.request("/staff"),
            createStaff: (staff) => api.request("/staff", { method: "POST", body: staff }),
            updateStaff: (id, staff) => api.request(`/staff/${encodeURIComponent(id)}`, { method: "PUT", body: staff }),
            accounts: () => api.request("/permissions/accounts"),
            accountPermissions: (id) => api.request(`/permissions/${encodeURIComponent(id)}`),
            updatePermissions: (id, permissions) => api.request(`/permissions/${encodeURIComponent(id)}`, { method: "PUT", body: permissions }),
            updateAccountStatus: (id, status) => api.request(`/accounts/${encodeURIComponent(id)}/status`, { method: "PUT", body: status }),
            auditLogs: (query = "") => api.request(`/audit-logs${query ? `?${query}` : ""}`),
            invoice: (id) => api.request(`/invoices/${encodeURIComponent(id)}`)
        };
    }]);
})();
