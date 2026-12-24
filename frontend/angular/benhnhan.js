(() => {
    "use strict";

    angular.module("MedCarePatient", ["MedCareCore"]).factory("PatientApi", ["ApiClient", function (api) {
        return {
            request: (path, options) => api.request(path, options),
            profile: () => api.request("/portal/profile"),
            appointments: () => api.request("/portal/appointments"),
            createAppointment: (appointment) => api.request("/portal/appointments", { method: "POST", body: appointment }),
            encounters: () => api.request("/portal/encounters"),
            clinicalTests: () => api.request("/portal/clinical-tests"),
            prescriptions: () => api.request("/portal/prescriptions"),
            invoices: () => api.request("/portal/invoices")
        };
    }]);
})();
