const PATIENT_PAGE_SIZE = 25;

const patientTableDefinitions = {
    appointments: {
        path: "/portal/appointments",
        tableId: "appointmentsTable",
        headers: ["Mã lịch", "Thời gian", "Chuyên khoa", "Bác sĩ", "Trạng thái"],
        map: (item) => [
            patientValue(item, "code", "Code", "id", "Id"),
            formatPatientDate(patientValue(item, "startAt", "StartAt")),
            patientValue(item, "specialty", "Specialty"),
            patientValue(item, "doctor", "Doctor"),
            patientValue(item, "status", "Status")
        ]
    },
    encounters: {
        path: "/portal/encounters",
        tableId: "encountersTable",
        headers: ["Ngày khám", "Bác sĩ", "Triệu chứng", "Chẩn đoán", "Trạng thái"],
        map: (item) => [
            formatPatientDate(patientValue(item, "examinedAt", "ExaminedAt")),
            patientValue(item, "doctor", "Doctor"),
            patientValue(item, "symptoms", "Symptoms"),
            patientValue(item, "diagnosis", "Diagnosis"),
            patientValue(item, "status", "Status")
        ]
    },
    clinicalTests: {
        path: "/portal/clinical-tests",
        tableId: "clinicalTestsTable",
        headers: ["Loại", "Chỉ định", "Kết quả", "Trạng thái"],
        map: (item) => [
            patientValue(item, "type", "Type"),
            patientValue(item, "order", "Order"),
            patientValue(item, "result", "Result"),
            patientValue(item, "status", "Status")
        ]
    },
    prescriptions: {
        path: "/portal/prescriptions",
        tableId: "prescriptionsTable",
        headers: ["Ngày kê", "Bác sĩ", "Chẩn đoán", "Trạng thái"],
        map: (item) => [
            formatPatientDate(patientValue(item, "prescribedAt", "PrescribedAt")),
            patientValue(item, "doctor", "Doctor"),
            patientValue(item, "diagnosis", "Diagnosis"),
            patientValue(item, "status", "Status")
        ]
    },
    invoices: {
        path: "/portal/invoices",
        tableId: "invoicesTable",
        headers: ["Ngày lập", "Mã hóa đơn", "Tổng tiền", "Trạng thái"],
        map: (item) => [
            formatPatientDate(patientValue(item, "createdAt", "CreatedAt")),
            patientValue(item, "code", "Code"),
            formatPatientMoney(patientValue(item, "total", "Total")),
            patientValue(item, "status", "Status")
        ]
    }
};

const patientTablePages = new Map(Object.keys(patientTableDefinitions).map((key) => [key, 1]));
const patientTableRequests = new Map();

const patientValue = (item, ...keys) =>
    keys.map((key) => item?.[key]).find((value) => value !== undefined && value !== null && value !== "") ?? "—";

function patientText(value) {
    return value === null || value === undefined || value === "" ? "—" : String(value);
}

function formatPatientDate(value) {
    if (!value || value === "—") return "—";
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? String(value) : date.toLocaleString("vi-VN", {
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
}

function formatPatientMoney(value) {
    if (value === "—" || value === undefined || value === null || value === "") return "—";
    const number = Number(value);
    return Number.isFinite(number) ? `${number.toLocaleString("vi-VN")} đ` : String(value);
}

function getPatientCollection(response) {
    if (Array.isArray(response)) return { items: response, hasMore: false };
    const items = response?.items ?? response?.Items ?? response?.data ?? response?.Data ?? [];
    return { items: Array.isArray(items) ? items : [], hasMore: Boolean(response?.hasMore ?? response?.HasMore) };
}

function updatePatientCount(key, count) {
    const label = document.querySelector(`[data-count-for="${key}"]`);
    if (label) label.textContent = `${count} mục`;
    const cardCount = document.querySelector(`#${key}Count`);
    if (cardCount) cardCount.textContent = String(count);
}

function renderPatientTable(id, headers, rows) {
    const table = document.querySelector(`#${id}`);
    if (!table) return;
    table.replaceChildren();

    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    headers.forEach((header) => {
        const cell = document.createElement("th");
        cell.textContent = header;
        headRow.append(cell);
    });
    head.append(headRow);

    const body = document.createElement("tbody");
    if (!rows.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = headers.length;
        cell.className = "patient-empty";
        cell.textContent = "Chưa có dữ liệu.";
        row.append(cell);
        body.append(row);
    } else {
        rows.forEach((values) => {
            const row = document.createElement("tr");
            values.forEach((value) => {
                const cell = document.createElement("td");
                cell.textContent = patientText(value);
                row.append(cell);
            });
            body.append(row);
        });
    }
    table.append(head, body);
}

function renderPatientTableMessage(id, headers, message, retry) {
    const table = document.querySelector(`#${id}`);
    if (!table) return;
    table.replaceChildren();
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = headers.length;
    cell.className = "patient-empty";
    cell.textContent = message;
    if (retry) {
        const button = document.createElement("button");
        button.className = "patient-retry-button";
        button.type = "button";
        button.textContent = "Thử lại";
        button.addEventListener("click", retry, { once: true });
        cell.append(" ", button);
    }
    row.append(cell);
    table.append(row);
}

function updatePatientPager(key, page, hasMore) {
    const pager = document.querySelector(`[data-pager="${key}"]`);
    if (!pager) return;
    pager.hidden = page === 1 && !hasMore;
    pager.querySelector("[data-page-label]").textContent = `Trang ${page}`;
    pager.querySelector('[data-page-action="previous"]').disabled = page <= 1;
    pager.querySelector('[data-page-action="next"]').disabled = !hasMore;
}

async function loadPatientTable(key) {
    const definition = patientTableDefinitions[key];
    if (!definition) return;

    patientTableRequests.get(key)?.abort();
    const controller = new AbortController();
    patientTableRequests.set(key, controller);
    const page = patientTablePages.get(key) ?? 1;
    renderPatientTableMessage(definition.tableId, definition.headers, "Đang tải dữ liệu…");
    updatePatientPager(key, page, false);

    try {
        const query = new URLSearchParams({ page: String(page), pageSize: String(PATIENT_PAGE_SIZE) });
        const response = await patientApi(`${definition.path}?${query}`, { signal: controller.signal });
        if (controller.signal.aborted) return;

        const collection = getPatientCollection(response);
        const items = collection.items;
        const hasMore = collection.hasMore;
        renderPatientTable(definition.tableId, definition.headers, items.map(definition.map));
        if (key === "appointments" && typeof addAppointmentActionColumn === "function")
            addAppointmentActionColumn(document.querySelector(`#${definition.tableId}`), items, () => loadPatientTable("appointments"));
        updatePatientCount(key, items.length);
        updatePatientPager(key, page, hasMore);
    } catch (error) {
        if (controller.signal.aborted || error?.name === "AbortError") return;
        renderPatientTableMessage(
            definition.tableId,
            definition.headers,
            error.message || "Không thể tải danh sách.",
            () => void loadPatientTable(key)
        );
        updatePatientPager(key, page, false);
    } finally {
        if (patientTableRequests.get(key) === controller) patientTableRequests.delete(key);
    }
}

async function loadPatientProfile() {
    const profile = await patientApi("/portal/profile");
    const profileFields = [
        ["Họ tên", patientValue(profile, "name", "Name")],
        ["CCCD / CMND", patientValue(profile, "citizenId", "CitizenId")],
        ["Ngày sinh", formatPatientDate(patientValue(profile, "dateOfBirth", "DateOfBirth")).replace(/^\d{1,2}:\d{2}\s*/, "")],
        ["Giới tính", patientValue(profile, "gender", "Gender")],
        ["Điện thoại", patientValue(profile, "phone", "Phone")],
        ["Người liên hệ khẩn cấp", patientValue(profile, "emergencyContactName", "EmergencyContactName")],
        ["Điện thoại liên hệ khẩn cấp", patientValue(profile, "emergencyContactPhone", "EmergencyContactPhone")],
        ["Email", patientValue(profile, "email", "Email")],
        ["Địa chỉ", patientValue(profile, "address", "Address")],
        ["Tiền sử", patientValue(profile, "history", "History")],
        ["Dị ứng", patientValue(profile, "allergy", "Allergy")]
    ];
    const profileBox = document.querySelector("#patientProfile");
    const name = patientValue(profile, "name", "Name");
    document.querySelector("#patientName").textContent = patientText(name);
    document.querySelector("#patientAvatar").textContent = patientText(name).split(/\s+/).map((part) => part[0]).join("").slice(-2).toUpperCase() || "BN";
    document.querySelector("#patientCode").textContent = patientText(patientValue(profile, "code", "Code"));
    document.querySelector("#patientGender").textContent = patientText(patientValue(profile, "gender", "Gender"));
    document.querySelector("#patientBirthDate").textContent = formatPatientDate(patientValue(profile, "dateOfBirth", "DateOfBirth")).replace(/^\d{1,2}:\d{2}\s*/, "");
    document.querySelector("#patientContact").textContent = [patientValue(profile, "phone", "Phone"), patientValue(profile, "email", "Email")].filter((value) => value !== "—").join("  ·  ") || "Chưa có thông tin liên hệ";
    profileBox.replaceChildren();
    profileFields.forEach(([label, value]) => {
        const item = document.createElement("div");
        item.className = "patient-profile-item";
        const title = document.createElement("b");
        title.textContent = label;
        const content = document.createElement("span");
        content.textContent = patientText(value);
        item.append(title, content);
        profileBox.append(item);
    });
}

async function runPatientLoads(tasks, concurrency = 2) {
    let nextTask = 0;
    const worker = async () => {
        while (nextTask < tasks.length) {
            const task = tasks[nextTask++];
            await task();
        }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
}

document.addEventListener("DOMContentLoaded", () => {
    document.querySelector('.side-nav a[data-page="dashboard"]')?.classList.add("active");
    document.querySelectorAll("[data-pager] [data-page-action]").forEach((button) => {
        button.addEventListener("click", () => {
            const key = button.closest("[data-pager]").dataset.pager;
            const current = patientTablePages.get(key) ?? 1;
            patientTablePages.set(key, Math.max(1, current + (button.dataset.pageAction === "next" ? 1 : -1)));
            void loadPatientTable(key);
        });
    });

    const profileError = document.querySelector("#patientPortalError");
    const tasks = [
        async () => {
            try {
                await loadPatientProfile();
                profileError.hidden = true;
            } catch (error) {
                profileError.hidden = false;
                profileError.textContent = error.message || "Không thể tải hồ sơ sức khỏe.";
            }
        },
        ...Object.keys(patientTableDefinitions).map((key) => () => loadPatientTable(key))
    ];
    void runPatientLoads(tasks, 2);
});
