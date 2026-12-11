const API_BASE = "http://localhost:5000/api";

const navigation = [
    ["dashboard", "✚", "Tổng quan", "tong-quan.html"],
    ["appointments", "◷", "Lịch hẹn", "lich-hen.html"],
    ["patients", "♙", "Bệnh nhân", "benh-nhan.html"],
    ["encounters", "✚", "Khám bệnh", "kham-benh.html"],
    ["prescriptions", "▣", "Đơn thuốc", "don-thuoc.html"],
    ["pharmacy", "♧", "Nhà thuốc & kho", "nha-thuoc.html"],
    ["invoices", "₫", "Thu phí & hóa đơn", "thu-phi.html"],
    ["reports", "▥", "Báo cáo", "bao-cao.html"],
    ["users", "⚙", "Tài khoản & quyền", "tai-khoan.html"],
    ["audit", "◉", "Audit log", "nhat-ky.html"]
];

const roleFeatures = {
    "Admin": navigation.map(([page]) => page),
    "Lễ tân": ["dashboard", "appointments", "patients", "invoices"],
    "Bác sĩ": ["dashboard", "appointments", "patients", "encounters", "prescriptions"],
    "Dược sĩ": ["dashboard", "prescriptions", "pharmacy"],
    "Bệnh nhân": ["dashboard", "appointments"]
};

/* All staff pages live under their role folders; shared modules can still be linked across roles. */
const roleRoutes = {
    "Admin": {
        dashboard: "../../admin/pages/tong-quan.html",
        appointments: "../../le-tan/pages/lich-hen.html",
        patients: "../../le-tan/pages/benh-nhan.html",
        encounters: "../../bac-si/pages/kham-benh.html",
        prescriptions: "../../bac-si/pages/don-thuoc.html",
        pharmacy: "../../duoc-si/pages/nha-thuoc.html",
        invoices: "../../le-tan/pages/thu-phi.html",
        reports: "../../admin/pages/bao-cao.html",
        users: "../../admin/pages/tai-khoan.html",
        audit: "../../admin/pages/nhat-ky.html"
    },
    "Lễ tân": {
        dashboard: "../../le-tan/pages/lich-hen.html",
        appointments: "../../le-tan/pages/lich-hen.html",
        patients: "../../le-tan/pages/benh-nhan.html",
        invoices: "../../le-tan/pages/thu-phi.html"
    },
    "Bác sĩ": {
        dashboard: "../../bac-si/pages/kham-benh.html",
        appointments: "../../le-tan/pages/lich-hen.html",
        patients: "../../le-tan/pages/benh-nhan.html",
        encounters: "../../bac-si/pages/kham-benh.html",
        prescriptions: "../../bac-si/pages/don-thuoc.html"
    },
    "Dược sĩ": {
        dashboard: "../../duoc-si/pages/nha-thuoc.html",
        prescriptions: "../../bac-si/pages/don-thuoc.html",
        pharmacy: "../../duoc-si/pages/nha-thuoc.html"
    }
};

function initializeUserShell() {
    let user;
    try { user = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { user = null; }
    const name = user?.displayName?.trim() || user?.username?.trim() || "Người dùng";
    const avatar = initials(name) || "U";
    document.querySelectorAll(".user-chip").forEach((chip) => {
        const greeting = chip.querySelector("span");
        const badge = chip.querySelector(".avatar");
        if (greeting) {
            greeting.replaceChildren(document.createTextNode("Xin chào, "));
            const strong = document.createElement("b");
            strong.textContent = name;
            greeting.append(strong);
        }
        if (badge) badge.textContent = avatar;
    });

    const allowed = new Set(roleFeatures[user?.role] || []);
    document.querySelectorAll(".side-nav a[data-page]").forEach((link) => {
        const route = roleRoutes[user?.role]?.[link.dataset.page];
        if (route) link.href = route;
        link.style.display = allowed.has(link.dataset.page) ? "" : "none";
    });
}

initializeUserShell();

document.addEventListener("DOMContentLoaded", async () => {
    if (!localStorage.getItem("token")) return;
    try {
        const session = await requestApi("/auth/me");
        localStorage.setItem("currentUser", JSON.stringify(session));
        initializeUserShell();
        const featureByPage = {
            dashboard: "Tổng quan", appointments: "Lịch hẹn", patients: "Bệnh nhân",
            encounters: "Khám bệnh", prescriptions: "Đơn thuốc", pharmacy: "Kho thuốc",
            invoices: "Hóa đơn", reports: "Báo cáo", users: "Tài khoản & phân quyền", audit: "Nhật ký hệ thống"
        };
        const permissions = new Map((session.permissions || []).map((item) => [item.feature, item.canView]));
        document.querySelectorAll(".side-nav a[data-page]").forEach((link) => {
            if (permissions.has(featureByPage[link.dataset.page]))
                link.style.display = permissions.get(featureByPage[link.dataset.page]) ? "" : "none";
        });
        const page = document.querySelector(".side-nav a.active")?.dataset.page;
        if (page && permissions.has(featureByPage[page]) && !permissions.get(featureByPage[page]))
            showApiError(new Error("Tài khoản của bạn không được cấp quyền xem chức năng này. Hãy đăng nhập bằng đúng vai trò hoặc nhờ quản trị viên cấp quyền."));
    } catch { /* The page request below presents API/permission errors in its own panel. */ }
});

async function requestApi(path, options = {}) {
    const apiKey = localStorage.getItem("apiKey");
    const token = localStorage.getItem("token");
    const authHeaders = {
        ...(apiKey ? { "X-API-Key": apiKey } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
    let response;
    try {
        const headers = { ...authHeaders, ...(options.headers ?? {}) };
        if (!(options.body instanceof FormData) && !Object.keys(headers).some((key) => key.toLowerCase() === "content-type"))
            headers["Content-Type"] = "application/json";
        response = await fetch(`${API_BASE}${path}`, {
            headers,
            ...options
        });
    } catch {
        const error = new Error("NETWORK_UNAVAILABLE");
        error.name = "NetworkUnavailableError";
        throw error;
    }
    if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("currentUser");
        window.location.href = "../../index-chung/index.html";
        throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }
    if (!response.ok) {
        const body = await response.text();
        if (response.status === 403) throw new Error("Tài khoản của bạn không được cấp quyền xem chức năng này. Hãy đăng nhập bằng đúng vai trò hoặc nhờ quản trị viên cấp quyền.");
        let message = body;
        try {
            const payload = JSON.parse(body);
            message = [payload.message, ...(Array.isArray(payload.errors) ? payload.errors : [])].filter(Boolean).join("\n") || body;
        } catch { /* response is plain text */ }
        throw new Error(`Không thể tải dữ liệu (${response.status}): ${message}`);
    }
    return response.status === 204 ? null : response.json();
}

async function downloadApiFile(path, filename) {
    const token = localStorage.getItem("token");
    const apiKey = localStorage.getItem("apiKey");
    const response = await fetch(`${API_BASE}${path}`, { headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(apiKey ? { "X-API-Key": apiKey } : {})
    } });
    if (!response.ok) throw new Error(`Không thể xuất tệp (${response.status}): ${await response.text()}`);
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener("click", (event) => {
    const logoutLink = event.target.closest('.side-bottom a[href="../../index-chung/index.html"]');
    if (!logoutLink) return;
    localStorage.removeItem("token");
    localStorage.removeItem("currentUser");
});

function initials(name = "") {
    return name.split(" ").filter(Boolean).map((part) => part[0]).slice(-2).join("").toUpperCase();
}

function businessCode(prefix, id, code, width = 6) {
    const value = code ?? id;
    if (value === null || value === undefined || value === "") return "";
    const text = String(value);
    return /^[A-Za-z]+/.test(text) ? text : `${prefix}${text.padStart(width, "0")}`;
}

function statusBadge(status = "") {
    const badge = document.createElement("span");
    const normalized = status.toLowerCase();
    badge.className = "status";
    if (normalized.includes("chờ") || normalized.includes("chưa") || normalized.includes("sắp")) badge.classList.add("orange");
    if (normalized.includes("đang")) badge.classList.add("blue");
    if (normalized.includes("hủy")) badge.classList.add("red");
    badge.textContent = status;
    return badge;
}

function createCell(value, options = {}) {
    const cell = document.createElement(options.header ? "th" : "td");
    if (options.className) cell.className = options.className;
    if (options.bold) {
        const strong = document.createElement("b");
        strong.textContent = value ?? "";
        cell.append(strong);
    } else if (options.node) {
        cell.append(options.node);
    } else {
        cell.textContent = value ?? "";
    }
    return cell;
}

const interactiveTableIds = new Set(["patientsTable", "appointmentsTable", "encountersTable", "prescriptionsTable", "drugsTable", "invoicesTable", "auditTable", "dashboardAppointmentsTable"]);
const interactiveTables = new WeakMap();

function fillTable(table, headers, rows) {
    const head = table.querySelector("thead");
    const body = table.querySelector("tbody");
    head.replaceChildren();
    body.replaceChildren();
    const headerRow = document.createElement("tr");
    headers.forEach((header, index) => {
        const cell = createCell(header, { header: true });
        if (interactiveTableIds.has(table.id)) {
            const button = document.createElement("button");
            button.type = "button"; button.className = "table-sort-button"; button.textContent = header;
            button.setAttribute("aria-label", `Sắp xếp theo ${header}`);
            button.addEventListener("click", () => {
                const state = interactiveTables.get(table);
                state.direction = state.sortColumn === index ? -state.direction : 1;
                state.sortColumn = index; state.page = 1; renderInteractiveTable(table);
            });
            cell.replaceChildren(button);
        }
        headerRow.append(cell);
    });
    head.append(headerRow);
    if (!interactiveTableIds.has(table.id)) { rows.forEach((row) => body.append(row)); return; }

    const state = interactiveTables.get(table) || { query: "", page: 1, pageSize: 25, sortColumn: -1, direction: 1 };
    state.rows = rows; state.page = 1;
    interactiveTables.set(table, state);
    if (!state.footer) {
        state.footer = document.createElement("div"); state.footer.className = "table-pagination";
        state.summary = document.createElement("span");
        state.pageSizeSelect = document.createElement("select");
        state.pageSizeSelect.setAttribute("aria-label", "Số dòng mỗi trang");
        [25, 50, 100].forEach((size) => { const option = document.createElement("option"); option.value = String(size); option.textContent = `${size} / trang`; state.pageSizeSelect.append(option); });
        state.pageSizeSelect.addEventListener("change", () => { state.pageSize = Number(state.pageSizeSelect.value); state.page = 1; renderInteractiveTable(table); });
        state.previous = document.createElement("button"); state.previous.type = "button"; state.previous.className = "btn light"; state.previous.textContent = "‹ Trước";
        state.next = document.createElement("button"); state.next.type = "button"; state.next.className = "btn light"; state.next.textContent = "Tiếp ›";
        state.previous.addEventListener("click", () => { state.page--; renderInteractiveTable(table); });
        state.next.addEventListener("click", () => { state.page++; renderInteractiveTable(table); });
        state.footer.append(state.summary, state.pageSizeSelect, state.previous, state.next);
        table.closest(".panel")?.append(state.footer);
    }
    renderInteractiveTable(table);
}

function renderInteractiveTable(table) {
    const state = interactiveTables.get(table);
    if (!state) return;
    let rows = state.rows.filter((row) => row.innerText.toLocaleLowerCase().includes(state.query));
    if (state.sortColumn >= 0) rows = rows.slice().sort((a, b) =>
        (a.cells[state.sortColumn]?.innerText || "").localeCompare(b.cells[state.sortColumn]?.innerText || "", "vi", { numeric: true, sensitivity: "base" }) * state.direction);
    const pageCount = Math.max(1, Math.ceil(rows.length / state.pageSize));
    state.page = Math.min(Math.max(1, state.page), pageCount);
    table.querySelectorAll("thead th").forEach((header, index) => {
        header.setAttribute("aria-sort", state.sortColumn === index ? (state.direction === 1 ? "ascending" : "descending") : "none");
    });
    table.querySelector("tbody").replaceChildren(...rows.slice((state.page - 1) * state.pageSize, state.page * state.pageSize));
    state.summary.textContent = rows.length ? `${(state.page - 1) * state.pageSize + 1}–${Math.min(state.page * state.pageSize, rows.length)} / ${rows.length}` : "0 kết quả";
    state.previous.disabled = state.page <= 1; state.next.disabled = state.page >= pageCount;
    state.footer.hidden = rows.length === 0;
}

function mountPage(title, pageName) {
    document.querySelector("#pageTitle").textContent = title;
    document.querySelector("#pageCrumb").textContent = pageName === "dashboard" ? "MEDCARE · CONTROL CENTER" : "MEDCARE · NGHIỆP VỤ";
    document.querySelectorAll(".side-nav a").forEach((link) => link.classList.toggle("active", link.dataset.page === pageName));
}

function setupSearch() {
    document.querySelector(".search")?.addEventListener("input", (event) => {
        const table = [...interactiveTableIds].map((id) => document.getElementById(id)).find(Boolean);
        const state = table && interactiveTables.get(table);
        if (state) { state.query = event.target.value.trim().toLocaleLowerCase(); state.page = 1; renderInteractiveTable(table); return; }
        const value = event.target.value.toLowerCase();
        document.querySelectorAll("tbody tr").forEach((row) => { row.hidden = !row.innerText.toLowerCase().includes(value); });
    });
}

function showApiError(error) {
    if (isNetworkUnavailable(error)) return;
    const errorPanel = document.querySelector("#apiError");
    if (!errorPanel) return;
    errorPanel.hidden = false;
    errorPanel.querySelector("code").textContent = error.message;
    if (error.message.includes("không được cấp quyền")) {
        const title = errorPanel.querySelector("h2");
        const description = errorPanel.querySelector("p");
        if (title) title.textContent = "Bạn chưa được cấp quyền";
        if (description) description.textContent = "Nội dung nghiệp vụ được ẩn vì vai trò hiện tại không có quyền truy cập chức năng này.";
        const pageContent = document.querySelector("#pageContent");
        if (pageContent) pageContent.hidden = true;
    }
}

function showToast(message) {
    if (isNetworkUnavailable(message)) return;
    const toast = document.querySelector("#toastTemplate").content.firstElementChild.cloneNode(true);
    toast.querySelector(".toast-message").textContent = message;
    document.body.append(toast);
    window.setTimeout(() => toast.remove(), 2500);
}

function isNetworkUnavailable(error) {
    return error?.name === "NetworkUnavailableError" || error?.message === "NETWORK_UNAVAILABLE" || error === "Failed to fetch";
}

function showDetailModal(title, fields) {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop detail-backdrop";
    const modal = document.createElement("section");
    modal.className = "modal detail-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    const header = document.createElement("div");
    header.className = "panel-head";
    const heading = document.createElement("h2");
    heading.textContent = title;
    const close = document.createElement("button");
    close.className = "btn light";
    close.type = "button";
    close.textContent = "Đóng";
    header.append(heading, close);
    const grid = document.createElement("dl");
    grid.className = "detail-grid";
    fields.forEach(([label, value]) => {
        const item = document.createElement("div");
        const key = document.createElement("dt");
        key.textContent = label;
        const text = document.createElement("dd");
        text.textContent = value === null || value === undefined || value === "" ? "-" : value;
        item.append(key, text);
        grid.append(item);
    });
    modal.append(header, grid);
    backdrop.append(modal);
    const remove = () => backdrop.remove();
    close.addEventListener("click", remove);
    backdrop.addEventListener("click", (event) => { if (event.target === backdrop) remove(); });
    document.addEventListener("keydown", function escape(event) {
        if (event.key !== "Escape") return;
        document.removeEventListener("keydown", escape);
        remove();
    });
    document.body.append(backdrop);
}
