const auditDemo = [
    { id: 1, actor: "Nguyễn Minh", action: "Tạo mới", objectName: "Lần khám", recordCode: "LK000001", createdAt: "2026-12-09T08:42:00" },
    { id: 2, actor: "Trần Thu Hà", action: "Cập nhật", objectName: "Lịch hẹn", recordCode: "LH000001", createdAt: "2026-12-09T08:25:00" },
    { id: 3, actor: "Phạm Thị Lan", action: "Nhập kho", objectName: "Kho thuốc", recordCode: "THUOC0001", createdAt: "2026-12-09T06:58:00" }
];

let auditLogs = [];

function auditValue(item, ...keys) { return keys.map((key) => item[key]).find((value) => value !== undefined && value !== null) ?? ""; }

function showAuditDetail(item) {
    const dialog = document.querySelector("#auditDetailDialog");
    const content = document.querySelector("#auditDetailContent");
    const createdAt = auditValue(item, "createdAt", "CreatedAt");
    const details = auditValue(item, "details", "Details", "changeSummary", "ChangeSummary") || "API chưa cung cấp nội dung thay đổi cho thao tác này.";
    document.querySelector("#auditDetailTitle").textContent = `${auditValue(item, "action", "Action")} · ${auditValue(item, "objectName", "ObjectName")}`;
    content.replaceChildren();
    [["Người thao tác", auditValue(item, "actor", "Actor")], ["Mã bản ghi", auditValue(item, "recordCode", "RecordCode")], ["Thời gian", new Date(createdAt).toLocaleString("vi-VN")]].forEach(([label, value]) => {
        const row = document.createElement("div");
        row.className = "audit-detail-row";
        const labelNode = document.createElement("b");
        labelNode.textContent = label;
        const valueNode = document.createElement("span");
        valueNode.textContent = value;
        row.append(labelNode, valueNode);
        content.append(row);
    });
    const change = document.createElement("div");
    change.className = "audit-change";
    change.textContent = details;
    content.append(change);
    dialog.showModal();
}

function renderAudit() {
    const keyword = document.querySelector("#auditSearch").value.trim().toLowerCase();
    const action = document.querySelector("#auditAction").value;
    document.querySelector("#auditAction").classList.add("audit-select");
    const rows = auditLogs.filter((item) => {
        const text = [item.actor, item.action, item.objectName, item.recordCode].join(" ").toLowerCase();
        return text.includes(keyword) && (!action || auditValue(item, "action", "Action") === action);
    }).map((item) => {
        const row = document.createElement("tr");
        row.append(
            createCell(auditValue(item, "id", "Id")),
            createCell(auditValue(item, "actor", "Actor"), { bold: true }),
            createCell(auditValue(item, "action", "Action")),
            createCell(auditValue(item, "objectName", "ObjectName")),
            createCell(auditValue(item, "recordCode", "RecordCode")),
            createCell(new Date(auditValue(item, "createdAt", "CreatedAt")).toLocaleString("vi-VN")),
            createCell("", { node: (() => { const button = document.createElement("button"); button.className = "audit-detail-button"; button.type = "button"; button.textContent = "Xem chi tiết"; button.addEventListener("click", () => showAuditDetail(item)); return button; })() })
        );
        return row;
    });
    fillTable(document.querySelector("#auditTable"), ["ID", "Người thao tác", "Hành động", "Đối tượng", "Mã bản ghi", "Thời gian"], rows);
}

document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Nhật ký hệ thống (Audit log)", "audit");
    try { auditLogs = await requestApi("/audit-logs"); } catch { auditLogs = auditDemo; }
    document.querySelector("#auditSearch").addEventListener("input", renderAudit);
    document.querySelector("#auditAction").addEventListener("change", renderAudit);
    document.querySelector("#auditDetailDialog .dialog-close").addEventListener("click", () => document.querySelector("#auditDetailDialog").close());
    renderAudit();
});
