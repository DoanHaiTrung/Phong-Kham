const staffRoles = ["Bác sĩ", "Dược sĩ", "Lễ tân", "Bệnh nhân"];
const staffWorkflows = {
    "Bác sĩ": ["../../nguoi-dung/bacsi/pages/kham-benh.html", "Nghiệp vụ"],
    "Dược sĩ": ["../../nguoi-dung/duocsi/pages/nha-thuoc.html", "Nghiệp vụ"],
    "Lễ tân": ["../../nguoi-dung/letan/pages/lich-hen.html", "Nghiệp vụ"],
    "Bệnh nhân": ["../../nguoi-dung/letan/pages/benh-nhan.html", "Hồ sơ"]
};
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
    try {
        staffAccounts = await requestApi("/permissions/accounts");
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
    const cards = [{ label: "Tất cả tài khoản", role: "" }, ...staffRoles.map((role) => ({ label: role, role }))];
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
        summary.textContent = `${count.toLocaleString("vi-VN")} tài khoản`;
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
        if (statusFilter === "active" && !account.isActive) return false;
        if (statusFilter === "inactive" && account.isActive) return false;
        return [account.name, account.username, account.email, account.phone, account.role,
            account.position, account.department, account.patientCode].join(" ").toLocaleLowerCase("vi").includes(keyword);
    });
    const title = selectedStaffRole ? `Danh sách ${selectedStaffRole.toLocaleLowerCase("vi")}` : "Tất cả tài khoản";
    document.querySelector("#staffListTitle").textContent = title;
    document.querySelector("#staffListSummary").textContent = staffLoadFailed
        ? "Không thể tải danh sách tài khoản. Hãy kiểm tra kết nối API."
        : `Hiển thị ${rows.length.toLocaleString("vi-VN")} / ${staffAccounts.length.toLocaleString("vi-VN")} tài khoản`;
    const body = document.querySelector("#staffTable tbody");
    if (!rows.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 7;
        cell.className = "empty";
        cell.textContent = staffLoadFailed ? "Không tải được dữ liệu tài khoản." : keyword || statusFilter ? "Không tìm thấy tài khoản phù hợp." : "Chưa có tài khoản thuộc vai trò này.";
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
        if (status === "active" && !account.isActive) return false;
        if (status === "inactive" && account.isActive) return false;
        return [account.name, account.username, account.email, account.phone, account.role,
            account.position, account.department, account.patientCode].join(" ").toLocaleLowerCase("vi").includes(keyword);
    }).map((account) => [account.name, account.username || account.id, account.role, account.position,
        account.department || account.patientCode, account.email, account.phone,
        account.isActive ? "Đang hoạt động" : "Đã vô hiệu hóa"]);
    exportExcelFile(["Họ tên", "Tên đăng nhập", "Vai trò", "Chức vụ", "Đơn vị / mã bệnh nhân", "Email", "Điện thoại", "Trạng thái"],
        rows, `tai-khoan-${new Date().toISOString().slice(0, 10)}.xls`, "Tài khoản");
    showToast("Đã tạo Excel theo bộ lọc hiện tại.");
}

function createStaffRow(account) {
    const row = document.createElement("tr");
    const status = document.createElement("span");
    status.className = `staff-state${account.isActive ? "" : " inactive"}`;
    status.textContent = account.isActive ? "Đang hoạt động" : "Đã vô hiệu hóa";
    const contact = [account.email, account.phone].filter(Boolean).join(" · ") || "Chưa cập nhật";
    const employeeInfo = account.department || account.patientCode || "—";
    const position = account.position || account.role;
    row.append(
        createCell(account.name, { bold: true }),
        createCell(account.username || account.id),
        createCell(`${account.role} · ${position}`),
        createCell(employeeInfo),
        createCell(contact),
        createCell("", { node: status })
    );

    const actions = document.createElement("div");
    actions.className = "staff-actions";
    const permissionLink = document.createElement("a");
    permissionLink.className = "btn btn-outline btn-sm";
    permissionLink.textContent = "Phân quyền";
    permissionLink.href = `tai-khoan.html?role=${encodeURIComponent(account.role)}&accountId=${encodeURIComponent(account.id)}`;
    actions.append(permissionLink);

    const workflow = staffWorkflows[account.role];
    if (workflow) {
        const workflowLink = document.createElement("a");
        workflowLink.className = "btn btn-secondary btn-sm";
        workflowLink.textContent = workflow[1];
        workflowLink.href = workflow[0];
        actions.append(workflowLink);
    }

    const currentUser = getCurrentUser();
    const stateButton = document.createElement("button");
    stateButton.type = "button";
    stateButton.className = account.isActive ? "btn btn-danger btn-sm" : "btn btn-success btn-sm";
    stateButton.textContent = account.isActive ? "Vô hiệu hóa" : "Kích hoạt";
    stateButton.disabled = currentUser?.accountId === account.id;
    stateButton.title = stateButton.disabled ? "Không thể tự vô hiệu hóa tài khoản đang đăng nhập." : "";
    stateButton.addEventListener("click", () => changeStaffStatus(account));
    actions.append(stateButton);
    row.append(createCell("", { node: actions }));
    return row;
}

async function changeStaffStatus(account) {
    const isActive = !account.isActive;
    const action = isActive ? "kích hoạt lại" : "vô hiệu hóa";
    if (!window.confirm(`Bạn có chắc muốn ${action} tài khoản ${account.name} (${account.username || account.id})?`)) return;
    try {
        await requestApi(`/accounts/${encodeURIComponent(account.id)}/status`, {
            method: "PUT",
            body: JSON.stringify({ isActive })
        });
        account.isActive = isActive;
        renderRoleCards();
        renderStaffTable();
        showToast(isActive ? "Đã kích hoạt tài khoản." : "Đã vô hiệu hóa tài khoản.");
    } catch (error) { showToast(error.message); }
}

function getCurrentUser() {
    try { return JSON.parse(localStorage.getItem("currentUser") || "null"); }
    catch { return null; }
}
