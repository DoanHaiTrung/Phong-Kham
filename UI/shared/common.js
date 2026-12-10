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

async function requestApi(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
        headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
        ...options
    });
    if (!response.ok) throw new Error(`API ${response.status}: ${await response.text()}`);
    return response.status === 204 ? null : response.json();
}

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

function fillTable(table, headers, rows) {
    const head = table.querySelector("thead");
    const body = table.querySelector("tbody");
    head.replaceChildren();
    body.replaceChildren();
    const headerRow = document.createElement("tr");
    headers.forEach((header) => headerRow.append(createCell(header, { header: true })));
    head.append(headerRow);
    rows.forEach((row) => body.append(row));
}

function mountPage(title, pageName) {
    document.querySelector("#pageTitle").textContent = title;
    document.querySelector("#pageCrumb").textContent = pageName === "dashboard" ? "MEDCARE · CONTROL CENTER" : "MEDCARE · NGHIỆP VỤ";
    document.querySelectorAll(".side-nav a").forEach((link) => link.classList.toggle("active", link.dataset.page === pageName));
}

function setupSearch() {
    document.querySelector(".search")?.addEventListener("input", (event) => {
        const value = event.target.value.toLowerCase();
        document.querySelectorAll("tbody tr").forEach((row) => { row.hidden = !row.innerText.toLowerCase().includes(value); });
    });
}

function showApiError(error) {
    const errorPanel = document.querySelector("#apiError");
    if (!errorPanel) return;
    errorPanel.hidden = false;
    errorPanel.querySelector("code").textContent = error.message;
}

function showToast(message) {
    const toast = document.querySelector("#toastTemplate").content.firstElementChild.cloneNode(true);
    toast.querySelector(".toast-message").textContent = message;
    document.body.append(toast);
    window.setTimeout(() => toast.remove(), 2500);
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
