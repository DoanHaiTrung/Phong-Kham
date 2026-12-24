(() => {
    "use strict";

    // AngularJS API surface for the doctor workspace. Keep doctor-related
    // endpoints together here; ApiClient owns authentication and route mapping.
    angular.module("MedCareDoctor", ["MedCareCore"]).factory("BacSiApi", ["ApiClient", function (api) {
        function request(path, options = {}) {
            const method = String(options.method || "GET").toUpperCase();
            const value = String(path);
            const queryIndex = value.indexOf("?");
            let route = queryIndex < 0 ? value : value.slice(0, queryIndex);
            const query = queryIndex < 0 ? "" : value.slice(queryIndex);

            // These aliases keep the legacy page scripts stable while ensuring
            // doctor pages are sent to the doctor API surface, not receptionist routes.
            if (route === "/appointments") route = "/bac-si/lich-hen";
            else if (/^\/appointments\/.+/.test(route)) route = route.replace(/^\/appointments\//, "/bac-si/lich-hen/");
            else if (route === "/encounters") route = "/bac-si/lan-kham";
            else if (/^\/encounters\/.+/.test(route)) route = route.replace(/^\/encounters\//, "/bac-si/lan-kham/");
            else if (route === "/drugs") route = "/bac-si/thuoc";
            else if (route === "/prescriptions") route = "/bac-si/don-thuoc";
            else if (/^\/prescriptions\/[^/]+$/.test(route)) route = route.replace(/^\/prescriptions\//, "/bac-si/don-thuoc/");

            return api.request(route + query, { ...options, method });
        }

        return {
            request,
            appointments: () => api.request("/bac-si/lich-hen"),
            appointment: (id) => api.request(`/bac-si/lich-hen/${encodeURIComponent(id)}`),
            patients: (keyword = "") => api.request(`/patients?pageSize=100${keyword ? `&keyword=${encodeURIComponent(keyword)}` : ""}`),
            patient: (id) => api.request(`/patients/${encodeURIComponent(id)}`),
            encounters: () => request("/encounters"),
            encounter: (id) => request(`/encounters/${encodeURIComponent(id)}`),
            createEncounter: (encounter) => api.request("/bac-si/lan-kham", { method: "POST", body: encounter }),
            updateEncounter: (id, encounter) => api.request(`/bac-si/lan-kham/${encodeURIComponent(id)}`, { method: "PUT", body: encounter }),
            saveClinicalTest: (test) => api.request("/bac-si/can-lam-sang", { method: "POST", body: test }),
            clinicalTests: (patientId) => api.request(`/bac-si/benhnhan/${encodeURIComponent(patientId)}/canlamsang`),
            drugs: () => api.request("/bac-si/thuoc"),
            prescriptions: () => request("/prescriptions"),
            prescription: (id) => request(`/prescriptions/${encodeURIComponent(id)}`),
            createPrescription: (prescription) => request("/prescriptions", { method: "POST", body: prescription }),
            updatePrescription: (id, prescription) => request(`/prescriptions/${encodeURIComponent(id)}`, { method: "PUT", body: prescription }),
            prescriptionInvoice: (id) => api.request(`/invoices/${encodeURIComponent(id)}`)
        };
    }]);
})();
