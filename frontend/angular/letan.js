(() => {
    "use strict";

    angular.module("MedCareReception", ["MedCareCore"]).factory("LeTanApi", ["ApiClient", function (api) {
        return {
            request: (path, options) => api.request(path, options),
            appointments: () => api.request("/appointments"),
            appointment: (id) => api.request(`/appointments/${encodeURIComponent(id)}`),
            confirmAppointment: (id) => api.request(`/le-tan/lich-hen/${encodeURIComponent(id)}/xac-nhan`, { method: "POST" }),
            rejectAppointment: (id) => api.request(`/le-tan/lich-hen/${encodeURIComponent(id)}/tu-choi`, { method: "POST" }),
            updateAppointment: (id, appointment) => api.request(`/appointments/${encodeURIComponent(id)}`, { method: "PUT", body: appointment }),
            patients: (query = "") => api.request(`/patients${query ? `?${query}` : ""}`),
            patient: (id) => api.request(`/patients/${encodeURIComponent(id)}`),
            createPatient: (patient) => api.request("/le-tan/benh-nhan", { method: "POST", body: patient }),
            updatePatient: (id, patient) => api.request(`/le-tan/benh-nhan/${encodeURIComponent(id)}`, { method: "PUT", body: patient }),
            importPatients: (formData) => api.request("/le-tan/benh-nhan/import", { method: "POST", body: formData }),
            invoices: () => api.request("/invoices"),
            invoice: (id) => api.request(`/invoices/${encodeURIComponent(id)}`),
            createInvoice: (invoice) => api.request("/invoices", { method: "POST", body: invoice }),
            payInvoice: (id, payment) => api.request(`/invoices/${encodeURIComponent(id)}/payment`, { method: "PUT", body: payment })
        };
    }]);

    angular.module("MedCareBilling", ["MedCareCore"])
        .factory("BillingApi", ["ApiClient", function (api) {
            return {
                request: (path, options) => api.request(path, options),
                patients: (keyword = "") => api.request(`/patients?pageSize=100${keyword ? `&keyword=${encodeURIComponent(keyword)}` : ""}`),
                encounters: () => api.request("/billing/encounters"),
                fees: () => api.request("/billing/examination-fees"),
                createFee: (fee) => api.request("/billing/examination-fees", { method: "POST", body: fee }),
                invoices: () => api.request("/invoices"),
                invoicesPage: (query, options = {}) => {
                    const value = query instanceof URLSearchParams ? query.toString() : new URLSearchParams(query || {}).toString();
                    return api.request(`/invoices/page${value ? `?${value}` : ""}`, options);
                },
                invoice: (id) => api.request(`/invoices/${encodeURIComponent(id)}`),
                create: (invoice) => api.request("/invoices", { method: "POST", body: invoice }),
                pay: (id, payment) => api.request(`/invoices/${encodeURIComponent(id)}/payment`, { method: "PUT", body: payment }),
                approveDiscount: (id, reason) => api.request(`/invoices/${encodeURIComponent(id)}/discount/approve`, { method: "POST", body: { reason } }),
                refund: (id, amount, reason) => api.request(`/invoices/${encodeURIComponent(id)}/refund`, { method: "POST", body: { amount, reason } }),
                checkout: (id) => api.request(`/invoices/${encodeURIComponent(id)}/sandbox/checkout`, { method: "POST" }),
                webhook: (checkout) => api.request("/invoices/sandbox/webhook", {
                    method: "POST", body: checkout.payload,
                    headers: { "X-Sandbox-Signature": checkout.signature }
                })
            };
        }])
        .controller("BillingWorkspaceController", ["BillingApi", "$q", function (api, $q) {
            const vm = this;
            vm.open = false;
            vm.loading = false;
            vm.saving = false;
            vm.error = "";
            vm.message = "";
            vm.patients = [];
            vm.encounters = [];
            vm.isAdmin = false;
            vm.fees = [];
            vm.newFee = { doctor: "", specialty: "", price: 0 };
            vm.invoice = { patientId: "", encounterId: "", requestedDiscount: 0, discountReason: "" };
            vm.load = () => {
                vm.loading = true;
                try { vm.isAdmin = JSON.parse(localStorage.getItem("currentUser") || "null")?.role === "Admin"; } catch { vm.isAdmin = false; }
                const requests = [api.patients(), api.encounters()];
                if (vm.isAdmin) requests.push(api.fees());
                $q.all(requests).then(([patients, encounters, fees]) => {
                    vm.patients = patients?.items || patients?.Items || [];
                    vm.encounters = Array.isArray(encounters) ? encounters : encounters?.items || encounters?.Items || [];
                    vm.fees = Array.isArray(fees) ? fees : fees?.items || fees?.Items || [];
                }).catch((error) => { vm.error = error.message; }).finally(() => { vm.loading = false; });
            };
            vm.createFee = () => {
                vm.error = "";
                api.createFee({ doctor: vm.newFee.doctor.trim(), specialty: vm.newFee.specialty.trim(), price: Number(vm.newFee.price) })
                    .then(() => api.fees()).then((fees) => { vm.fees = fees || []; vm.newFee = { doctor: "", specialty: "", price: 0 }; })
                    .catch((error) => { vm.error = error.message; });
            };
            vm.create = () => {
                vm.error = "";
                vm.message = "";
                vm.saving = true;
                const payload = {
                    patientId: vm.invoice.patientId,
                    encounterId: vm.invoice.encounterId || null,
                    requestedDiscount: Number(vm.invoice.requestedDiscount || 0),
                    discountReason: vm.invoice.discountReason.trim()
                };
                api.create(payload).then(() => {
                    vm.message = payload.requestedDiscount > 0
                        ? "Đã lập hóa đơn; khoản giảm đang chờ người có quyền duyệt."
                        : "Đã lập hóa đơn từ phí và dịch vụ thực tế.";
                    vm.invoice = { patientId: "", encounterId: "", requestedDiscount: 0, discountReason: "" };
                    window.dispatchEvent(new CustomEvent("medcare:invoice-created"));
                }).catch((error) => { vm.error = error.message; }).finally(() => { vm.saving = false; });
            };
        }]);
})();
