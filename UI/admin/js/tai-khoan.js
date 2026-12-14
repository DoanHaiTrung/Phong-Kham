document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Tài khoản & phân quyền", "users");
    const roleSelect = document.querySelector("#accountRole");
    const accountSelect = document.querySelector("#permissionAccount");
    const accountInfo = document.querySelector("#selectedAccountInfo");
    const accountStatusLabel = document.querySelector("#accountStatusLabel");
    const toggleAccountStatus = document.querySelector("#toggleAccountStatus");
    const tableBody = document.querySelector("#permissionsTable tbody");
    const status = document.querySelector("#permissionStatus");
    let accounts = [];
    let permissionRequest = 0;
    const query = new URLSearchParams(location.search);
    const requestedRole = query.get("role") || "";
    const requestedAccountId = query.get("accountId") || "";

    try {
        accounts = await requestApi("/permissions/accounts");
        const roles = [...new Set(accounts.map((account) => account.role).filter(Boolean))]
            .sort((left, right) => left.localeCompare(right, "vi"));
        roleSelect.replaceChildren(new Option("Tất cả vai trò", ""), ...roles.map((role) => new Option(role, role)));
        if (roles.includes(requestedRole)) roleSelect.value = requestedRole;
        renderAccountOptions(requestedAccountId);
        if (accountSelect.value) await loadPermissions(accountSelect.value);
        else showEmpty("Chưa có tài khoản để phân quyền.");
    } catch (error) {
        showEmpty(`Không tải được danh sách tài khoản: ${error.message}`);
    }

    roleSelect.addEventListener("change", () => {
        const previousId = accountSelect.value;
        renderAccountOptions(previousId);
        if (accountSelect.value) loadPermissions(accountSelect.value).catch(showAccountError);
        else {
            accountInfo.textContent = "Không có tài khoản trong nhóm vai trò này.";
            accountStatusLabel.textContent = "Trạng thái: —";
            toggleAccountStatus.disabled = true;
            showEmpty("Không có tài khoản trong nhóm vai trò này.");
        }
    });
    accountSelect.addEventListener("change", () => loadPermissions(accountSelect.value).catch(showAccountError));
    toggleAccountStatus.addEventListener("click", updateAccountStatus);

    function visibleAccounts() {
        return accounts.filter((account) => !roleSelect.value || account.role === roleSelect.value);
    }

    function renderAccountOptions(preferredId = "") {
        const filtered = visibleAccounts();
        accountSelect.replaceChildren(...filtered.map((account) => {
            const option = new Option(`${account.name} · ${account.role} · ${account.isActive ? "Đang hoạt động" : "Đã vô hiệu hóa"}`, account.id);
            return option;
        }));
        if (filtered.some((account) => account.id === preferredId)) accountSelect.value = preferredId;
    }

    async function loadPermissions(accountId) {
        const account = accounts.find((item) => item.id === accountId);
        if (!account) return;
        const currentRequest = ++permissionRequest;
        accountInfo.textContent = `${account.name} · Tên đăng nhập: ${account.username} · ${account.email || account.phone || "Chưa có liên hệ"} · Vai trò: ${account.role}`;
        accountStatusLabel.textContent = `Trạng thái: ${account.isActive ? "Đang hoạt động" : "Đã vô hiệu hóa"}`;
        toggleAccountStatus.disabled = false;
        toggleAccountStatus.textContent = account.isActive ? "Vô hiệu hóa tài khoản" : "Kích hoạt lại tài khoản";
        toggleAccountStatus.className = account.isActive ? "btn btn-danger" : "btn btn-success";
        tableBody.replaceChildren(createMessageRow("Đang tải quyền…"));
        status.textContent = "Đang tải";
        const permissions = await requestApi(`/permissions/${encodeURIComponent(accountId)}`);
        if (currentRequest !== permissionRequest || accountSelect.value !== accountId) return;
        tableBody.replaceChildren(...permissions.map((permission) => createPermissionRow(accountId, permission)));
        status.textContent = "Đã tải";
        status.className = "status blue";
    }

    async function updateAccountStatus() {
        const account = accounts.find((item) => item.id === accountSelect.value);
        if (!account) return;
        const isActive = !account.isActive;
        const action = isActive ? "kích hoạt lại" : "vô hiệu hóa";
        if (!window.confirm(`Bạn có chắc muốn ${action} tài khoản ${account.name} (${account.username})?`)) return;
        toggleAccountStatus.disabled = true;
        try {
            await requestApi(`/accounts/${encodeURIComponent(account.id)}/status`, {
                method: "PUT",
                body: JSON.stringify({ isActive })
            });
            account.isActive = isActive;
            renderAccountOptions(account.id);
            await loadPermissions(account.id);
            showToast(isActive ? "Đã kích hoạt lại tài khoản." : "Đã vô hiệu hóa tài khoản.");
        } catch (error) {
            toggleAccountStatus.disabled = false;
            showToast(error.message);
        }
    }

    function createPermissionRow(accountId, permission) {
        const row = document.createElement("tr");
        const checks = ["CanView", "CanCreate", "CanEdit", "CanDelete"];
        const role = accounts.find((item) => item.id === accountId)?.role;
        const cells = [createCell(permission.feature, { bold: true })];
        checks.forEach((key) => {
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = key === "CanDelete" && role !== "Admin"
                ? false
                : permission[key[0].toLowerCase() + key.slice(1)];
            if (key === "CanDelete" && role !== "Admin") {
                checkbox.disabled = true;
                checkbox.title = "Chỉ tài khoản Admin mới được xóa dữ liệu.";
            }
            checkbox.setAttribute("aria-label", `${permission.feature} - ${key}`);
            checkbox.addEventListener("change", async () => {
                const previous = !checkbox.checked;
                const values = Object.fromEntries(checks.map((name) => [name[0].toLowerCase() + name.slice(1), false]));
                row.querySelectorAll("input").forEach((input, index) => { values[checks[index][0].toLowerCase() + checks[index].slice(1)] = input.checked; });
                checkbox.disabled = true;
                try {
                    await requestApi(`/permissions/${encodeURIComponent(accountId)}`, {
                        method: "PUT",
                        body: JSON.stringify({ feature: permission.feature, ...values })
                    });
                    status.textContent = "Đã lưu";
                    status.className = "status";
                } catch (error) {
                    checkbox.checked = previous;
                    status.textContent = "Lỗi lưu";
                    status.className = "status red";
                    showToast(error.message);
                } finally { checkbox.disabled = false; }
            });
            const cell = document.createElement("td");
            cell.className = "permission-check";
            cell.append(checkbox);
            cells.push(cell);
        });
        const state = document.createElement("td");
        state.className = "permission-state muted";
        state.textContent = "Theo vai trò / tài khoản";
        cells.push(state);
        row.append(...cells);
        return row;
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

    function showEmpty(message) {
        tableBody.replaceChildren(createMessageRow(message));
    }

    function showAccountError(error) {
        showEmpty(`Không tải được quyền: ${error.message}`);
        status.textContent = "Lỗi tải";
        status.className = "status red";
    }
});
