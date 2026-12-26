document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Tài khoản & phân quyền", "users");
    const roleSelect = document.querySelector("#accountRole");
    const statusFilter = document.querySelector("#accountStatusFilter");
    const table = document.querySelector("#accountListTable");
    const pagination = document.querySelector("#accountPagination");
    const pageSize = 20;
    let page = 1;
    let accounts = [];
    let permissionAccount = null;

    const isStaffAccount = (account) => roleLabel(account) !== "Bệnh nhân";

    const roleLabel = (account) => account.role ?? account.Role ?? "";
    const accountId = (account) => String(account.id ?? account.Id ?? "");
    const isActive = (account) => Boolean(account.isActive ?? account.IsActive);
    const nameOf = (account) => account.name ?? account.Name ?? "";
    const usernameOf = (account) => account.username ?? account.Username ?? accountId(account);

    try {
        const result = await requestApi("/permissions/accounts");
        accounts = Array.isArray(result) ? result : result?.items ?? result?.Items ?? [];
        const roles = [...new Set(accounts.map(roleLabel).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
        roleSelect.replaceChildren(new Option("Tất cả loại tài khoản", ""), ...roles.map((role) => new Option(role, role)));
        render();
    } catch (error) {
        fillTable(table, [], [createMessageRow(`Không tải được danh sách tài khoản: ${error.message}`)]);
    }

    roleSelect.addEventListener("change", () => { page = 1; render(); });
    statusFilter.addEventListener("change", () => { page = 1; render(); });
    document.querySelector("#closePermissionDialog")?.addEventListener("click", () => document.querySelector("#permissionDialog")?.close());
    document.querySelector("#cancelPermissionDialog")?.addEventListener("click", () => document.querySelector("#permissionDialog")?.close());
    document.querySelector("#permissionForm")?.addEventListener("submit", savePermissions);
    document.querySelector("#newStaffFromAccounts")?.addEventListener("click", () => { window.location.href = "nhan-su.html"; });

    function visibleAccounts() {
        return accounts.filter((account) => {
            if (roleSelect.value && roleLabel(account) !== roleSelect.value) return false;
            if (statusFilter.value === "active" && !isActive(account)) return false;
            if (statusFilter.value === "inactive" && isActive(account)) return false;
            return true;
        });
    }

    function render() {
        const filtered = visibleAccounts();
        const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
        page = Math.min(page, pageCount);
        const current = filtered.slice((page - 1) * pageSize, page * pageSize);
        const rows = current.map(createAccountRow);
        if (!rows.length) rows.push(createMessageRow("Không có tài khoản phù hợp."));
        fillTable(table, ["Họ tên", "Tên đăng nhập", "Vai trò", "Liên hệ", "Trạng thái", "Thao tác"], rows);
        renderPagination(filtered.length, pageCount);
    }

    function createAccountRow(account) {
        const row = document.createElement("tr");
        const actions = document.createElement("div");
        actions.className = "account-list-actions";

        const detail = document.createElement("button");
        detail.type = "button";
        detail.className = "btn btn-outline btn-sm";
        detail.textContent = "Xem chi tiết";
        detail.addEventListener("click", () => showAccountDetails(account));

        if (isStaffAccount(account)) {
            const edit = document.createElement("button");
            edit.type = "button";
            edit.className = "btn btn-edit btn-sm";
            edit.textContent = "Sửa";
            edit.addEventListener("click", () => void editStaffAccount(account));
            actions.append(edit);

            const permission = document.createElement("button");
            permission.type = "button";
            permission.className = "btn btn-outline btn-sm";
            permission.textContent = "Phân quyền";
            permission.addEventListener("click", () => void openPermissionEditor(account));
            actions.append(permission);

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "btn btn-danger btn-sm";
            deleteButton.textContent = "Xóa";
            deleteButton.disabled = isCurrentAccount(account);
            deleteButton.title = deleteButton.disabled ? "Không thể xóa tài khoản đang đăng nhập" : "Xóa hồ sơ nhân sự";
            deleteButton.addEventListener("click", () => void deleteStaffAccount(account, deleteButton));
            actions.append(deleteButton);
        }

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = isActive(account) ? "btn btn-danger btn-sm" : "btn btn-success btn-sm";
        toggle.textContent = isActive(account) ? "Vô hiệu hóa" : "Kích hoạt";
        toggle.addEventListener("click", () => updateAccountStatus(account, toggle));
        actions.append(detail, toggle);

        row.append(
            createCell(nameOf(account), { bold: true }),
            createCell(usernameOf(account)),
            createCell(roleLabel(account)),
            createCell([account.email ?? account.Email, account.phone ?? account.Phone].filter(Boolean).join(" · ") || "Chưa cập nhật"),
            createCell("", { node: statusBadge(isActive(account) ? "Đang hoạt động" : "Đã vô hiệu hóa") }),
            createCell("", { node: actions })
        );
        return row;
    }

    function isCurrentAccount(account) {
        try {
            const current = JSON.parse(localStorage.getItem("currentUser") || "null");
            return String(current?.id ?? current?.accountId ?? current?.AccountId ?? "") === accountId(account);
        } catch { return false; }
    }

    async function editStaffAccount(account) {
        const name = window.prompt("Họ tên:", nameOf(account));
        if (name === null || !name.trim()) return;
        const position = window.prompt("Chức danh:", account.position ?? account.Position ?? roleLabel(account)) ?? "";
        const department = window.prompt("Bộ phận:", account.department ?? account.Department ?? "") ?? "";
        const email = window.prompt("Email:", account.email ?? account.Email ?? "") ?? "";
        const phone = window.prompt("Số điện thoại:", account.phone ?? account.Phone ?? "") ?? "";
        try {
            await requestApi(`/staff/${encodeURIComponent(accountId(account))}`, {
                method: "PUT",
                body: JSON.stringify({
                    accountId: accountId(account), name: name.trim(), position: position.trim(),
                    department: department.trim(), email: email.trim(), phone: phone.trim(),
                    startDate: null, isWorking: isActive(account)
                })
            });
            const result = await requestApi("/permissions/accounts");
            accounts = Array.isArray(result) ? result : result?.items ?? result?.Items ?? [];
            render();
            showToast("Đã cập nhật tài khoản.");
        } catch (error) { showToast(error.message || "Không thể cập nhật tài khoản."); }
    }

    async function deleteStaffAccount(account, button) {
        if (isCurrentAccount(account) || !window.confirm(`Xóa hồ sơ nhân sự ${nameOf(account) || usernameOf(account)}?`)) return;
        button.disabled = true;
        try {
            await requestApi(`/staff/${encodeURIComponent(accountId(account))}`, { method: "DELETE" });
            accounts = accounts.filter((item) => accountId(item) !== accountId(account));
            render();
            showToast("Đã xóa hồ sơ nhân sự.");
        } catch (error) {
            button.disabled = false;
            showToast(error.message || "Không thể xóa hồ sơ nhân sự.");
        }
    }

    async function openPermissionEditor(account) {
        try {
            const result = await requestApi(`/permissions/${encodeURIComponent(accountId(account))}`);
            const permissions = Array.isArray(result) ? result : result?.items ?? result?.Items ?? [];
            permissionAccount = account;
            document.querySelector("#permissionDialogTitle").textContent = `Phân quyền · ${nameOf(account) || usernameOf(account)}`;
            const rows = document.querySelector("#permissionRows");
            rows.replaceChildren(...permissions.map((permission) => {
                const feature = permission.feature ?? permission.Feature ?? "";
                const row = document.createElement("div");
                row.className = "permission-editor-row";
                const title = document.createElement("strong");
                title.textContent = feature;
                row.append(title);
                [["canView", "Xem"], ["canCreate", "Thêm"], ["canEdit", "Sửa"], ["canDelete", "Xóa"]].forEach(([key, label]) => {
                    const field = document.createElement("label");
                    const checkbox = document.createElement("input");
                    checkbox.type = "checkbox";
                    checkbox.dataset.permissionKey = key;
                    checkbox.checked = Boolean(permission[key] ?? permission[key[0].toUpperCase() + key.slice(1)]);
                    checkbox.disabled = key === "canDelete" && roleLabel(account) !== "Admin";
                    field.append(checkbox, document.createTextNode(label));
                    row.append(field);
                });
                row.dataset.feature = feature;
                return row;
            }));
            document.querySelector("#permissionDialog").showModal();
        } catch (error) { showToast(error.message || "Không thể tải phân quyền."); }
    }

    async function savePermissions(event) {
        event.preventDefault();
        if (!permissionAccount) return;
        const button = event.currentTarget.querySelector('[type="submit"]');
        button.disabled = true;
        try {
            const rows = [...document.querySelectorAll("#permissionRows .permission-editor-row")];
            for (const row of rows) {
                const body = { feature: row.dataset.feature };
                row.querySelectorAll("input[data-permission-key]").forEach((input) => { body[input.dataset.permissionKey] = input.checked; });
                await requestApi(`/permissions/${encodeURIComponent(accountId(permissionAccount))}`, { method: "PUT", body: JSON.stringify(body) });
            }
            document.querySelector("#permissionDialog").close();
            showToast("Đã cập nhật phân quyền.");
        } catch (error) { showToast(error.message || "Không thể cập nhật phân quyền."); }
        finally { button.disabled = false; }
    }

    function showAccountDetails(account) {
        showDetailModal(`Hồ sơ tài khoản ${nameOf(account) || usernameOf(account)}`, [
            ["Mã tài khoản", accountId(account)],
            ["Họ tên", nameOf(account)],
            ["Tên đăng nhập", usernameOf(account)],
            ["Vai trò", roleLabel(account)],
            ["Chức danh", account.position ?? account.Position],
            ["Bộ phận / mã hồ sơ", account.department ?? account.Department ?? account.patientCode ?? account.PatientCode],
            ["Email", account.email ?? account.Email],
            ["Điện thoại", account.phone ?? account.Phone],
            ["Trạng thái", isActive(account) ? "Đang hoạt động" : "Đã vô hiệu hóa"]
        ]);
    }

    async function updateAccountStatus(account, button) {
        const nextState = !isActive(account);
        const action = nextState ? "kích hoạt lại" : "vô hiệu hóa";
        if (!window.confirm(`Bạn có chắc muốn ${action} tài khoản ${nameOf(account)} (${usernameOf(account)})?`)) return;
        button.disabled = true;
        try {
            await requestApi(`/accounts/${encodeURIComponent(accountId(account))}/status`, {
                method: "PUT",
                body: JSON.stringify({ isActive: nextState })
            });
            account.isActive = nextState;
            account.IsActive = nextState;
            render();
            showToast(nextState ? "Đã kích hoạt lại tài khoản." : "Đã vô hiệu hóa tài khoản.");
        } catch (error) {
            button.disabled = false;
            showToast(error.message);
        }
    }

    function renderPagination(total, pageCount) {
        pagination.replaceChildren();
        if (total <= pageSize) return;
        const summary = document.createElement("span");
        summary.className = "account-pagination-summary";
        summary.textContent = `Trang ${page} / ${pageCount} · ${total.toLocaleString("vi-VN")} tài khoản`;
        const controls = document.createElement("div");
        controls.className = "account-pagination-controls";
        addPageButton("‹ Trước", page - 1, page === 1, controls);
        const numbers = new Set([1, pageCount, page - 1, page, page + 1]);
        let previous = 0;
        [...numbers].filter((number) => number >= 1 && number <= pageCount).sort((a, b) => a - b).forEach((number) => {
            if (number - previous > 1) {
                const dots = document.createElement("span");
                dots.className = "account-pagination-ellipsis";
                dots.textContent = "…";
                controls.append(dots);
            }
            addPageButton(String(number), number, false, controls, number === page);
            previous = number;
        });
        addPageButton("Sau ›", page + 1, page === pageCount, controls);
        pagination.append(summary, controls);
    }

    function addPageButton(label, targetPage, disabled, parent, current = false) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `btn btn-sm ${current ? "btn-primary" : "btn-outline"}`;
        button.textContent = label;
        button.disabled = disabled;
        button.addEventListener("click", () => { page = targetPage; render(); });
        parent.append(button);
    }

    function createMessageRow(message) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 6;
        cell.className = "empty";
        cell.textContent = message;
        row.append(cell);
        return row;
    }
});

