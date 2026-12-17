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
    const params = new URLSearchParams();
    const keyword = document.querySelector("#auditSearch").value.trim();
    const action = document.querySelector("#auditAction").value;
    if (keyword) params.set("keyword", keyword);
    if (action) params.set("action", action);
    if (from) params.set("from", auditDateBound(from));
    if (to) params.set("to", auditDateBound(to, true));
    const query = params.toString();
    const cacheKey = query;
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
        const data = await requestApi(`/audit-logs${query ? `?${query}` : ""}`, { signal: auditRequestController.signal });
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
    const filtered = dateRangeInvalid ? [] : auditLogs;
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
        return row;
    });
    fillTable(document.querySelector("#auditTable"), ["ID", "Người thao tác", "Hành động", "Đối tượng", "Mã bản ghi", "Thời gian"], rows);
    if (empty) empty.hidden = rows.length > 0;
}

document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Nhật ký hệ thống (Audit log)", "audit");
    mountAuditDateFilters();
    document.querySelector("#auditSearch").addEventListener("input", () => {
        clearTimeout(auditSearchTimer);
        auditSearchTimer = setTimeout(loadAudit, 220);
    });
    document.querySelector("#auditAction").addEventListener("change", loadAudit);
    document.querySelector("#auditFrom").addEventListener("change", loadAudit);
    document.querySelector("#auditTo").addEventListener("change", loadAudit);
    loadAudit();
});
