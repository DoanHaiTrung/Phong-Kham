(() => {
    "use strict";

    angular.module("MedCarePatient").controller("PatientHealthController", ["PatientApi", function (patientApi) {
        const vm = this;
        const pageSize = 25;

        function value(item, ...keys) {
            return keys.map((key) => item?.[key]).find((itemValue) => itemValue !== undefined && itemValue !== null && itemValue !== "") ?? "—";
        }

        function formatDate(input) {
            if (!input || input === "—") return "—";
            const date = new Date(input);
            return Number.isNaN(date.valueOf()) ? String(input) : date.toLocaleString("vi-VN", {
                day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
            });
        }

        function formatMoney(input) {
            if (input === undefined || input === null || input === "" || input === "—") return "—";
            const amount = Number(input);
            return Number.isFinite(amount) ? `${amount.toLocaleString("vi-VN")} đ` : String(input);
        }

        function collection(response) {
            if (Array.isArray(response)) return { items: response, hasMore: false };
            const items = response?.items ?? response?.Items ?? response?.data ?? response?.Data ?? [];
            return { items: Array.isArray(items) ? items : [], hasMore: Boolean(response?.hasMore ?? response?.HasMore) };
        }

        const definitions = {
            appointments: {
                path: "/portal/appointments",
                headers: ["Mã lịch", "Thời gian", "Chuyên khoa", "Bác sĩ", "Trạng thái"],
                map: (item) => [value(item, "code", "Code", "id", "Id"), formatDate(value(item, "startAt", "StartAt")), value(item, "specialty", "Specialty"), value(item, "doctor", "Doctor"), value(item, "status", "Status")]
            },
            encounters: {
                path: "/portal/encounters",
                headers: ["Ngày khám", "Bác sĩ", "Triệu chứng", "Chẩn đoán", "Trạng thái"],
                map: (item) => [formatDate(value(item, "examinedAt", "ExaminedAt")), value(item, "doctor", "Doctor"), value(item, "symptoms", "Symptoms"), value(item, "diagnosis", "Diagnosis"), value(item, "status", "Status")]
            },
            clinicalTests: {
                path: "/portal/clinical-tests",
                headers: ["Loại", "Chỉ định", "Kết quả", "Trạng thái"],
                map: (item) => [value(item, "type", "Type"), value(item, "order", "Order"), value(item, "result", "Result"), value(item, "status", "Status")]
            },
            prescriptions: {
                path: "/portal/prescriptions",
                headers: ["Ngày kê", "Bác sĩ", "Chẩn đoán", "Trạng thái"],
                map: (item) => [formatDate(value(item, "prescribedAt", "PrescribedAt")), value(item, "doctor", "Doctor"), value(item, "diagnosis", "Diagnosis"), value(item, "status", "Status")]
            },
            invoices: {
                path: "/portal/invoices",
                headers: ["Ngày lập", "Mã hóa đơn", "Tổng tiền", "Trạng thái"],
                map: (item) => [formatDate(value(item, "createdAt", "CreatedAt")), value(item, "code", "Code"), formatMoney(value(item, "total", "Total")), value(item, "status", "Status")]
            }
        };

        vm.error = "";
        vm.profile = null;
        vm.profileFields = [];
        vm.counts = { appointments: 0, encounters: 0, prescriptions: 0, invoices: 0 };
        vm.tables = {};
        Object.keys(definitions).forEach((key) => {
            vm.tables[key] = {
                headers: definitions[key].headers,
                rows: [],
                page: 1,
                hasMore: false,
                loading: true,
                error: "",
                requestId: 0
            };
        });

        vm.loadTable = (key) => {
            const definition = definitions[key];
            const table = vm.tables[key];
            if (!definition || !table) return;

            const requestId = ++table.requestId;
            table.loading = true;
            table.error = "";
            const query = new URLSearchParams({ page: String(table.page), pageSize: String(pageSize) });

            patientApi.request(`${definition.path}?${query}`).then((response) => {
                if (requestId !== table.requestId) return;
                const result = collection(response);
                table.rows = result.items.map(definition.map);
                table.hasMore = result.hasMore;
                if (Object.prototype.hasOwnProperty.call(vm.counts, key)) vm.counts[key] = table.rows.length;
            }).catch((error) => {
                if (requestId === table.requestId) table.error = error.message || "Không thể tải danh sách.";
            }).finally(() => {
                if (requestId === table.requestId) table.loading = false;
            });
        };

        vm.changePage = (key, delta) => {
            const table = vm.tables[key];
            if (!table) return;
            table.page = Math.max(1, table.page + delta);
            vm.loadTable(key);
        };

        patientApi.request("/portal/profile").then((profile) => {
            vm.profile = profile || {};
            const name = value(vm.profile, "name", "Name");
            vm.avatar = name.split(/\s+/).map((part) => part[0]).join("").slice(-2).toUpperCase() || "BN";
            vm.birthDate = formatDate(value(vm.profile, "dateOfBirth", "DateOfBirth"));
            vm.contact = [value(vm.profile, "phone", "Phone"), value(vm.profile, "email", "Email")]
                .filter((item) => item !== "—").join("  ·  ") || "Chưa có thông tin liên hệ";
            vm.profileFields = [
                { label: "Họ tên", value: name },
                { label: "Ngày sinh", value: formatDate(value(vm.profile, "dateOfBirth", "DateOfBirth")) },
                { label: "Giới tính", value: value(vm.profile, "gender", "Gender") },
                { label: "Điện thoại", value: value(vm.profile, "phone", "Phone") },
                { label: "Email", value: value(vm.profile, "email", "Email") },
                { label: "Địa chỉ", value: value(vm.profile, "address", "Address") },
                { label: "Tiền sử", value: value(vm.profile, "history", "History") },
                { label: "Dị ứng", value: value(vm.profile, "allergy", "Allergy") }
            ];
        }).catch((error) => {
            vm.error = error.message || "Không thể tải hồ sơ sức khỏe.";
        });

        Object.keys(definitions).forEach(vm.loadTable);
    }]);
})();
