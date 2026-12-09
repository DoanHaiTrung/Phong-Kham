const auditDemo = [
    { id: 1, actor: "Nguyễn Minh", action: "Tạo mới", objectName: "Lần khám", recordCode: "LK000001", createdAt: "2026-12-09T08:42:00" },
    { id: 2, actor: "Trần Thu Hà", action: "Cập nhật", objectName: "Lịch hẹn", recordCode: "LH000001", createdAt: "2026-12-09T08:25:00" },
    { id: 3, actor: "Phạm Thị Lan", action: "Nhập kho", objectName: "Kho thuốc", recordCode: "THUOC0001", createdAt: "2026-12-09T06:58:00" }
];

let auditLogs = [];

function auditValue(item, ...keys) { return keys.map((key) => item[key]).find((value) => value !== undefined && value !== null) ?? ""; }

function renderAudit() {
    const keyword = document.querySelector("#auditSearch").value.trim().toLowerCase();
    const action = document.querySelector("#auditAction").value;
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
            createCell(new Date(auditValue(item, "createdAt", "CreatedAt")).toLocaleString("vi-VN"))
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
    renderAudit();
});
