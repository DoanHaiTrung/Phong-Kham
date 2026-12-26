const staffRoles = ["Admin", "Bác sĩ", "Dược sĩ", "Lễ tân"];
let staffAccounts = [];
let selectedStaffRole = "";
let staffLoadFailed = false;
let staffSearchTimer;

document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Quản lý nhân sự", "staff");
    const roleFilter = document.createElement("select");
    roleFilter.id = "staffRoleFilter";
    roleFilter.className = "select filter-select";
    roleFilter.setAttribute("aria-label", "Lọc theo chức vụ");
    roleFilter.append(new Option("Tất cả chức vụ", ""), ...staffRoles.map((role) => new Option(role, role)));
    document.querySelector("#staffStatusFilter").before(roleFilter);
    roleFilter.addEventListener("change", () => {
        selectedStaffRole = roleFilter.value;
        renderRoleCards();
        renderStaffTable();
    });
    document.querySelector("#staffSearch").addEventListener("input", () => {
        clearTimeout(staffSearchTimer);
        staffSearchTimer = setTimeout(renderStaffTable, 140);
    });
    document.querySelector("#staffStatusFilter").addEventListener("change", renderStaffTable);
    document.querySelector("#exportStaffButton").addEventListener("click", exportStaffAccounts);
    document.querySelector("#newStaffButton").addEventListener("click", () => void editStaffWithPrompt());
    try {
        staffAccounts = await requestApi("/staff");
        renderRoleCards();
        renderStaffTable();
    } catch (error) {
        staffLoadFailed = true;
        showApiError(error);
        renderRoleCards();
        renderStaffTable();
    }
});

function renderRoleCards() {
    const cards = [{ label: "Tất cả nhân sự", role: "" }, ...staffRoles.map((role) => ({ label: role, role }))];
    const counts = new Map(staffRoles.map((role) => [role, 0]));
    staffAccounts.forEach((account) => counts.set(account.role, (counts.get(account.role) || 0) + 1));
    const roleFilter = document.querySelector("#staffRoleFilter");
    if (roleFilter) roleFilter.value = selectedStaffRole;
    document.querySelector("#roleCards").replaceChildren(...cards.map(({ label, role }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `role-card${selectedStaffRole === role ? " active" : ""}`;
        const count = role ? counts.get(role) || 0 : staffAccounts.length;
        const title = document.createElement("strong");
        title.textContent = label;
        const summary = document.createElement("span");
        summary.textContent = `${count.toLocaleString("vi-VN")} nhân sự`;
        button.append(title, summary);
        button.setAttribute("aria-pressed", String(selectedStaffRole === role));
        button.addEventListener("click", () => {
            selectedStaffRole = role;
            if (roleFilter) roleFilter.value = role;
            renderRoleCards();
            renderStaffTable();
        });
        return button;
    }));
}

function renderStaffTable() {
    const keyword = document.querySelector("#staffSearch").value.trim().toLocaleLowerCase("vi");
    const statusFilter = document.querySelector("#staffStatusFilter").value;
    const rows = staffAccounts.filter((account) => {
        if (selectedStaffRole && account.role !== selectedStaffRole) return false;
        if (statusFilter === "active" && !account.isWorking) return false;
        if (statusFilter === "inactive" && account.isWorking) return false;
        return [account.name, account.username, account.email, account.phone, account.role,
            account.position, account.department, account.patientCode].join(" ").toLocaleLowerCase("vi").includes(keyword);
    });
    const title = selectedStaffRole ? `Danh sách ${selectedStaffRole.toLocaleLowerCase("vi")}` : "Tất cả nhân sự";
    document.querySelector("#staffListTitle").textContent = title;
    document.querySelector("#staffListSummary").textContent = staffLoadFailed
        ? "Không thể tải danh sách tài khoản. Hãy kiểm tra kết nối API."
        : `Hiển thị ${rows.length.toLocaleString("vi-VN")} / ${staffAccounts.length.toLocaleString("vi-VN")} nhân sự`;
    const body = document.querySelector("#staffTable tbody");
    if (!rows.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 7;
        cell.className = "empty";
        cell.textContent = staffLoadFailed ? "Không tải được dữ liệu nhân sự." : keyword || statusFilter ? "Không tìm thấy nhân sự phù hợp." : "Chưa có nhân sự thuộc vai trò này.";
        row.append(cell);
        body.replaceChildren(row);
        return;
    }
    body.replaceChildren(...rows.map(createStaffRow));
}

function exportStaffAccounts() {
    const keyword = document.querySelector("#staffSearch").value.trim().toLocaleLowerCase("vi");
    const status = document.querySelector("#staffStatusFilter").value;
    const rows = staffAccounts.filter((account) => {
        if (selectedStaffRole && account.role !== selectedStaffRole) return false;
        if (status === "active" && !account.isWorking) return false;
        if (status === "inactive" && account.isWorking) return false;
        return [account.name, account.username, account.email, account.phone, account.role,
            account.position, account.department, account.patientCode].join(" ").toLocaleLowerCase("vi").includes(keyword);
    }).map((account) => [account.name, account.role, account.position, account.department,
        account.email, account.phone, account.startDate ? new Date(account.startDate).toLocaleDateString("vi-VN") : "",
        account.isWorking ? "Đang làm việc" : "Đã nghỉ"]);
    exportExcelFile(["Họ tên", "Vai trò", "Chức danh", "Bộ phận", "Email", "Điện thoại", "Ngày vào làm", "Trạng thái làm việc"],
        rows, `nhan-su-${new Date().toISOString().slice(0, 10)}.xls`, "Nhân sự");
    showToast("Đã tạo Excel theo bộ lọc hiện tại.");
}

function createStaffRow(account) {
    const row = document.createElement("tr");
    const contact = [account.email, account.phone].filter(Boolean).join(" · ") || "Chưa cập nhật";
    const position = account.position || account.role;
    row.append(
        createCell(account.name, { bold: true }),
        createCell(account.role),
        createCell(position),
        createCell(account.department || "—"),
        createCell(contact),
        createCell(account.startDate ? new Date(account.startDate).toLocaleDateString("vi-VN") : "—")
    );

    const actions = document.createElement("div");
    actions.className = "staff-actions";
    const detailButton = document.createElement("button");
    detailButton.type = "button";
    detailButton.className = "btn btn-outline btn-sm";
    detailButton.textContent = "Xem chi tiết";
    detailButton.addEventListener("click", () => showDetailModal(`Chi tiết nhân sự ${account.name || account.id}`, [
        ["Mã hồ sơ nhân sự", account.id],
        ["Họ tên", account.name],
        ["Tài khoản liên kết", account.username],
        ["Vai trò", account.role],
        ["Chức danh", account.position],
        ["Bộ phận", account.department],
        ["Email", account.email],
        ["Điện thoại", account.phone],
        ["Ngày vào làm", account.startDate ? new Date(account.startDate).toLocaleDateString("vi-VN") : "Chưa cập nhật"],
        ["Trạng thái làm việc", account.isWorking ? "Đang làm việc" : "Đã nghỉ"]
    ]));
    actions.append(detailButton);
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "btn btn-edit btn-sm";
    editButton.textContent = "Sửa";
    editButton.addEventListener("click", () => void editStaffWithPrompt(account));
    actions.append(editButton);
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-danger btn-sm";
    deleteButton.textContent = "Xóa";
    deleteButton.addEventListener("click", () => void deleteStaff(account, deleteButton));
    actions.append(deleteButton);

    row.append(createCell("", { node: actions }));
    return row;
}

async function editStaffWithPrompt(staff = null) {
    const accountId = staff?.accountId || window.prompt("Nhập mã tài khoản đã có để gắn hồ sơ nhân sự:", "");
    if (!accountId) return;
    const name = window.prompt("Họ tên nhân sự:", staff?.name || "");
    if (name === null || !name.trim()) return;
    const position = window.prompt("Chức danh:", staff?.position || staff?.role || "");
    if (position === null || !position.trim()) return;
    const department = window.prompt("Bộ phận:", staff?.department || "") ?? "";
    const email = window.prompt("Email:", staff?.email || "") ?? "";
    const phone = window.prompt("Số điện thoại:", staff?.phone || "") ?? "";
    const startDate = window.prompt("Ngày vào làm (YYYY-MM-DD, có thể bỏ trống):", staff?.startDate?.slice?.(0, 10) || "") ?? "";
    const isWorking = window.confirm("Nhân sự còn đang làm việc?");
    const payload = { accountId, name: name.trim(), position: position.trim(), department: department.trim(), email: email.trim(), phone: phone.trim(), startDate: startDate || null, isWorking };
    try {
        await requestApi(staff ? `/staff/${encodeURIComponent(accountId)}` : "/staff", { method: staff ? "PUT" : "POST", body: JSON.stringify(payload) });
        staffAccounts = await requestApi("/staff");
        renderRoleCards(); renderStaffTable(); showToast(staff ? "Đã cập nhật nhân sự." : "Đã thêm nhân sự.");
    } catch (error) { showToast(error.message || "Không thể lưu nhân sự."); }
}

async function deleteStaff(staff, button) {
    const accountId = staff.accountId || staff.id;
    if (!window.confirm(`Bạn có chắc muốn xóa hồ sơ nhân sự ${staff.name || accountId}?`)) return;
    button.disabled = true;
    try {
        await requestApi(`/staff/${encodeURIComponent(accountId)}`, { method: "DELETE" });
        staffAccounts = await requestApi("/staff");
        renderRoleCards(); renderStaffTable(); showToast("Đã xóa hồ sơ nhân sự.");
    } catch (error) { button.disabled = false; showToast(error.message || "Không thể xóa nhân sự."); }
}

