let auditLogs = [];
let auditSearchTimer;
let auditLoadFailed = false;
let auditRequestVersion = 0;
let auditRequestController;
const auditCache = new Map();
const auditCacheTtl = 30000;

const auditValue = (item, name) => item?.[name] ?? item?.[name[0].toUpperCase() + name.slice(1)] ?? "";
const auditCollection = (data) => Array.isArray(data) ? data : data?.items ?? data?.Items ?? data?.data ?? data?.Data ?? [];
function mountAuditDateFilters() {
    const toolbar = document.querySelector("#auditSearch")?.parentElement;
    if (!toolbar) return;
    toolbar.classList.add("audit-toolbar");
    const makeDateControl = (id, label) => {
        const wrapper = document.createElement("label");
        wrapper.className = "audit-date-control";
        const caption = document.createElement("span");
        caption.textContent = label;
        const input = document.createElement("input");
        input.className = "select";
        input.id = id;
        input.type = "date";
        input.setAttribute("aria-label", label);
        wrapper.append(caption, input);
        toolbar.append(wrapper);
        return input;
    };
    makeDateControl("auditFrom", "Từ ngày");
    makeDateControl("auditTo", "Đến ngày");
    const empty = document.createElement("p");
    empty.id = "auditEmpty";
    empty.className = "audit-empty";
    empty.setAttribute("role", "status");
    empty.hidden = true;
    empty.textContent = "Không có bản ghi phù hợp với bộ lọc hiện tại.";
    document.querySelector("#auditTable")?.parentElement?.after(empty);
}

function auditDateBound(value, addDay = false) {
    if (!value) return "";
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    if (addDay) date.setDate(date.getDate() + 1);
    return date.toISOString();
}

async function loadAudit() {
    clearTimeout(auditSearchTimer);
    const from = document.querySelector("#auditFrom").value;
    const to = document.querySelector("#auditTo").value;
    if (from && to && from > to) {
        auditRequestController?.abort();
        auditRequestVersion++;
        auditLogs = [];
        auditLoadFailed = false;
        renderAudit();
        return;
    }
    const requestVersion = ++auditRequestVersion;
    const cacheKey = "all";
    const empty = document.querySelector("#auditEmpty");
    if (empty) {
        empty.hidden = false;
        empty.textContent = "Đang tải nhật ký…";
    }
    auditRequestController?.abort();
    const cached = auditCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < auditCacheTtl) {
        auditLogs = cached.logs;
        auditLoadFailed = false;
        renderAudit();
        return;
    }

    auditRequestController = new AbortController();
    try {
        const data = await requestApi("/audit-logs", { signal: auditRequestController.signal });
        if (requestVersion !== auditRequestVersion) return;
        auditLogs = auditCollection(data);
        auditCache.set(cacheKey, { logs: auditLogs, timestamp: Date.now() });
        auditLoadFailed = false;
    } catch (error) {
        if (error.name === "AbortError" || requestVersion !== auditRequestVersion) return;
        auditLogs = [];
        auditLoadFailed = true;
        showApiError(error);
    }
    renderAudit();
}

function renderAudit() {
    const from = document.querySelector("#auditFrom")?.value || "";
    const to = document.querySelector("#auditTo")?.value || "";
    const empty = document.querySelector("#auditEmpty");
    const dateRangeInvalid = Boolean(from && to && from > to);
    if (empty) {
        empty.textContent = dateRangeInvalid
            ? "Ngày bắt đầu không thể sau ngày kết thúc."
            : auditLoadFailed ? "Không tải được nhật ký. Hãy kiểm tra kết nối API." : "Không có bản ghi phù hợp với bộ lọc hiện tại.";
    }
    const keyword = document.querySelector("#auditSearch")?.value.trim().toLocaleLowerCase("vi") || "";
    const action = document.querySelector("#auditAction")?.value || "";
    const filtered = dateRangeInvalid ? [] : auditLogs.filter((item) => {
        const text = [auditValue(item, "actor"), auditValue(item, "action"), auditValue(item, "objectName"),
            auditValue(item, "recordCode"), auditValue(item, "oldValue"), auditValue(item, "newValue"),
            auditValue(item, "ipAddress"), auditValue(item, "device")]
            .join(" ").toLocaleLowerCase("vi");
        const createdAt = auditValue(item, "createdAt");
        const day = createdAt ? new Date(createdAt).toISOString().slice(0, 10) : "";
        return (!keyword || text.includes(keyword))
            && (!action || auditValue(item, "action") === action)
            && (!from || day >= from) && (!to || day <= to);
    });
    const rows = filtered.map((item) => {
        const row = document.createElement("tr");
        const createdAt = auditValue(item, "createdAt");
        const date = createdAt ? new Date(createdAt) : null;
        row.append(
            createCell(auditValue(item, "id")),
            createCell(auditValue(item, "actor"), { bold: true }),
            createCell(auditValue(item, "action")),
            createCell(auditValue(item, "objectName")),
            createCell(auditValue(item, "recordCode")),
            createCell(date && !Number.isNaN(date.getTime()) ? date.toLocaleString("vi-VN") : "—")
        );
        const detailButton = document.createElement("button");
        detailButton.type = "button";
        detailButton.className = "btn btn-outline btn-sm";
        detailButton.textContent = "Xem chi tiết";
        detailButton.addEventListener("click", () => openAuditDetail(item));
        row.append(createCell("", { node: detailButton }));
        return row;
    });
    fillTable(document.querySelector("#auditTable"), ["ID", "Người thao tác", "Hành động", "Đối tượng", "Mã bản ghi", "Thời gian", "Thao tác"], rows);
    if (empty) empty.hidden = rows.length > 0;
}

function openAuditDetail(item) {
    const dialog = document.querySelector("#auditDetailDialog");
    const content = document.querySelector("#auditDetailContent");
    if (!dialog || !content) return;
    const createdAt = auditValue(item, "createdAt");
    const date = createdAt ? new Date(createdAt) : null;
    const formatAuditValue = (value) => {
        if (!value) return "—";
        try { return JSON.stringify(JSON.parse(value), null, 2); }
        catch { return value; }
    };
    const fields = [
        ["Mã nhật ký", auditValue(item, "id")],
        ["Người thao tác", auditValue(item, "actor")],
        ["Hành động", auditValue(item, "action")],
        ["Đối tượng", auditValue(item, "objectName")],
        ["Mã bản ghi", auditValue(item, "recordCode")],
        ["Thời gian", date && !Number.isNaN(date.getTime()) ? date.toLocaleString("vi-VN") : "—"],
        ["Giá trị cũ", formatAuditValue(auditValue(item, "oldValue"))],
        ["Giá trị mới", formatAuditValue(auditValue(item, "newValue"))],
        ["Địa chỉ IP", auditValue(item, "ipAddress")],
        ["Thiết bị / User-Agent", auditValue(item, "device")],
        ["Nội dung", auditValue(item, "description") || auditValue(item, "details") || "Không có nội dung chi tiết."]
    ];
    content.replaceChildren(...fields.map(([label, value]) => {
        const itemElement = document.createElement("div");
        const labelElement = document.createElement("span");
        labelElement.textContent = label;
        const valueElement = document.createElement("strong");
        valueElement.textContent = value || "—";
        itemElement.append(labelElement, valueElement);
        return itemElement;
    }));
    dialog.showModal();
}

document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Nhật ký hệ thống (Audit log)", "audit");
    mountAuditDateFilters();
    document.querySelector("#auditDetailDialog .dialog-close")?.addEventListener("click", () => document.querySelector("#auditDetailDialog")?.close());
    document.querySelector("#auditSearch").addEventListener("input", () => {
        clearTimeout(auditSearchTimer);
        auditSearchTimer = setTimeout(loadAudit, 220);
    });
    document.querySelector("#auditAction").addEventListener("change", loadAudit);
    document.querySelector("#auditFrom").addEventListener("change", loadAudit);
    document.querySelector("#auditTo").addEventListener("change", loadAudit);
    loadAudit();
});
