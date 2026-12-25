(() => {
    "use strict";

    angular.module("MedCarePharmacy", ["MedCareCore"]).factory("PharmacyApi", ["ApiClient", function (api) {
        return {
            request: (path, options) => api.request(path, options),
            drugs: () => api.request("/drugs"),
            createDrug: (drug) => api.request("/duoc-si/thuoc", { method: "POST", body: drug }),
            updateDrug: (id, drug) => api.request(`/duoc-si/thuoc/${encodeURIComponent(id)}`, { method: "PUT", body: drug }),
            deleteDrug: (id) => api.request(`/duoc-si/thuoc/${encodeURIComponent(id)}`, { method: "DELETE" }),
            batches: () => api.request("/inventory/batches"),
            alerts: () => api.request("/inventory/alerts"),
            move: (movement) => api.request("/inventory/movements", { method: "POST", body: movement }),
            prescriptions: () => api.request("/prescriptions"),
            dispense: (prescriptionId) => api.request(`/prescriptions/${encodeURIComponent(prescriptionId)}/dispense`, { method: "POST" })
        };
    }]).controller("StockAlertsController", ["PharmacyApi", function (api) {
        const vm = this;
        vm.alerts = [];
        vm.batches = [];
        vm.error = "";
        vm.loading = true;
        api.alerts().then((items) => { vm.alerts = items || []; })
            .then(() => api.batches()).then((items) => { vm.batches = items || []; })
            .catch((error) => { vm.error = error.message; })
            .finally(() => { vm.loading = false; });
    }]);
})();
