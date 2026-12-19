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
    const roleLabel = (account) => account.role ?? account.Role ?? "";
    const getAccountId = (account) => String(account.id ?? account.Id ?? "");
    const accountIsActive = (account) => Boolean(account.isActive ?? account.IsActive);
    const roleNames = ["Admin", "Lễ tân", "Bác sĩ", "Dược sĩ", "Bệnh nhân"];

    try {
        const result = await requestApi("/permissions/accounts");
        accounts = Array.isArray(result) ? result : result?.items ?? result?.Items ?? [];
        const roles = [...new Set([...roleNames, ...accounts.map(roleLabel).filter(Boolean)])]
            .sort((left, right) => left.localeCompare(right, "vi"));
        roleSelect.replaceChildren(new Option("Tất cả vai trò", ""), ...roles.map((role) => new Option(role, role)));
        if (roles.includes(requestedRole)) roleSelect.value = requestedRole;
        renderAccountOptions(requestedAccountId);
        if (accountSelect.value) await loadPermissions(accountSelect.value);
        else showEmpty("Chưa có tài khoản trong vai trò đã chọn.");
        if (!accounts.length) showEmpty("Chưa có tài khoản để phân quyền.");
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
        return accounts.filter((account) => !roleSelect.value || roleLabel(account) === roleSelect.value);
    }

    function renderAccountOptions(preferredId = "") {
        const filtered = visibleAccounts();
        accountSelect.replaceChildren(...(filtered.length ? filtered.map((account) => {
            const role = roleLabel(account);
            const option = new Option(`${account.name ?? account.Name} · ${role} · ${accountIsActive(account) ? "Đang hoạt động" : "Đã vô hiệu hóa"}`, getAccountId(account));
            return option;
        }) : [new Option("Không có tài khoản trong vai trò này", "")]));
        if (filtered.some((account) => getAccountId(account) === preferredId)) accountSelect.value = preferredId;
    }

    async function loadPermissions(accountId) {
        const account = accounts.find((item) => getAccountId(item) === accountId);
        if (!account) return;
        const currentRequest = ++permissionRequest;
        const name = account.name ?? account.Name ?? "";
        const role = roleLabel(account);
        const isActive = accountIsActive(account);
        accountInfo.textContent = `${name} · Tên đăng nhập: ${account.username ?? account.Username ?? ""} · ${account.email ?? account.Email ?? account.phone ?? account.Phone ?? "Chưa có liên hệ"} · Vai trò: ${role}`;
        accountStatusLabel.textContent = `Trạng thái: ${isActive ? "Đang hoạt động" : "Đã vô hiệu hóa"}`;
        toggleAccountStatus.disabled = false;
        toggleAccountStatus.textContent = isActive ? "Vô hiệu hóa tài khoản" : "Kích hoạt lại tài khoản";
        toggleAccountStatus.className = isActive ? "btn btn-danger" : "btn btn-success";
        tableBody.replaceChildren(createMessageRow("Đang tải quyền…"));
        status.textContent = "Đang tải";
        const result = await requestApi(`/permissions/${encodeURIComponent(accountId)}`);
        const permissions = Array.isArray(result) ? result : result?.items ?? result?.Items ?? [];
        if (currentRequest !== permissionRequest || accountSelect.value !== accountId) return;
        tableBody.replaceChildren(...permissions.map((permission) => createPermissionRow(accountId, permission)));
        status.textContent = "Đã tải";
        status.className = "status blue";
    }

    async function updateAccountStatus() {
        const account = accounts.find((item) => getAccountId(item) === accountSelect.value);
        if (!account) return;
        const isActive = !accountIsActive(account);
        const action = isActive ? "kích hoạt lại" : "vô hiệu hóa";
        if (!window.confirm(`Bạn có chắc muốn ${action} tài khoản ${account.name ?? account.Name} (${account.username ?? account.Username})?`)) return;
        toggleAccountStatus.disabled = true;
        try {
            await requestApi(`/accounts/${encodeURIComponent(getAccountId(account))}/status`, {
                method: "PUT",
                body: JSON.stringify({ isActive })
            });
            account.isActive = isActive;
            account.IsActive = isActive;
            renderAccountOptions(getAccountId(account));
            await loadPermissions(getAccountId(account));
            showToast(isActive ? "Đã kích hoạt lại tài khoản." : "Đã vô hiệu hóa tài khoản.");
        } catch (error) {
            toggleAccountStatus.disabled = false;
            showToast(error.message);
        }
    }

    function createPermissionRow(accountId, permission) {
        const row = document.createElement("tr");
        const checks = ["CanView", "CanCreate", "CanEdit", "CanDelete"];
        const role = roleLabel(accounts.find((item) => getAccountId(item) === accountId) || {});
        const cells = [createCell(permission.feature, { bold: true })];
        checks.forEach((key) => {
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = key === "CanDelete" && role !== "Admin"
                ? false
                : permission[key[0].toLowerCase() + key.slice(1)] ?? permission[key];
            if (key === "CanDelete" && role !== "Admin") {
                checkbox.disabled = true;
                checkbox.title = "Chỉ tài khoản Admin mới được xóa dữ liệu.";
            }
            checkbox.setAttribute("aria-label", `${permission.feature} - ${key}`);
            checkbox.addEventListener("change", async () => {
                const previousValues = Object.fromEntries(checks.map((name) => {
                    const property = name[0].toLowerCase() + name.slice(1);
                    return [property, Boolean(permission[property] ?? permission[name])];
                }));
                const values = Object.fromEntries(checks.map((name) => [name[0].toLowerCase() + name.slice(1), false]));
                row.querySelectorAll("input").forEach((input, index) => { values[checks[index][0].toLowerCase() + checks[index].slice(1)] = input.checked; });
                const rowCheckboxes = [...row.querySelectorAll("input")];
                rowCheckboxes.forEach((input) => { input.disabled = true; });
                try {
                    await requestApi(`/permissions/${encodeURIComponent(accountId)}`, {
                        method: "PUT",
                        body: JSON.stringify({ feature: permission.feature, ...values })
                    });
                    Object.assign(permission, values);
                    status.textContent = "Đã lưu";
                    status.className = "status";
                } catch (error) {
                    rowCheckboxes.forEach((input, index) => { input.checked = previousValues[checks[index][0].toLowerCase() + checks[index].slice(1)]; });
                    status.textContent = "Lỗi lưu";
                    status.className = "status red";
                    showToast(error.message);
                } finally { rowCheckboxes.forEach((input) => { if (!(input.disabled && input.title)) input.disabled = false; }); }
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
