document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Tài khoản & phân quyền", "users");
    const accountSelect = document.querySelector("#permissionAccount");
    const accountInfo = document.querySelector("#selectedAccountInfo");
    const tableBody = document.querySelector("#permissionsTable tbody");
    const status = document.querySelector("#permissionStatus");
    let accounts = [];

    try {
        accounts = await requestApi("/permissions/accounts");
        accountSelect.replaceChildren(...accounts.map((account) => {
            const option = document.createElement("option");
            option.value = account.id;
            option.textContent = `${account.name} · ${account.role}`;
            return option;
        }));
        if (accounts.length) await loadPermissions(accounts[0].id);
    } catch (error) {
        if (isNetworkUnavailable(error)) {
            tableBody.replaceChildren();
            return;
        }
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 6;
        cell.className = "empty";
        cell.textContent = `Không tải được danh sách quyền: ${error.message}`;
        row.append(cell);
        tableBody.replaceChildren(row);
    }

    accountSelect.addEventListener("change", () => loadPermissions(accountSelect.value));

    async function loadPermissions(accountId) {
        const account = accounts.find((item) => item.id === accountId);
        if (!account) return;
        accountInfo.textContent = `${account.name} · Tên đăng nhập: ${account.username} · ${account.email || account.phone} · Vai trò: ${account.role}`;
        const permissions = await requestApi(`/permissions/${accountId}`);
        tableBody.replaceChildren(...permissions.map((permission) => createPermissionRow(accountId, permission)));
        status.textContent = "Đã tải";
    }

    function createPermissionRow(accountId, permission) {
        const row = document.createElement("tr");
        const checks = ["CanView", "CanCreate", "CanEdit", "CanDelete"];
        const cells = [createCell(permission.feature, { bold: true })];
        checks.forEach((key) => {
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = permission[key[0].toLowerCase() + key.slice(1)];
            checkbox.setAttribute("aria-label", `${permission.feature} - ${key}`);
            checkbox.addEventListener("change", async () => {
                const values = Object.fromEntries(checks.map((name) => [name[0].toLowerCase() + name.slice(1), false]));
                row.querySelectorAll("input").forEach((input, index) => { values[checks[index][0].toLowerCase() + checks[index].slice(1)] = input.checked; });
                try {
                    await requestApi(`/permissions/${accountId}`, { method: "PUT", body: JSON.stringify({ feature: permission.feature, ...values }) });
                    status.textContent = "Đã lưu";
                    status.className = "status";
                } catch (error) {
                    checkbox.checked = !checkbox.checked;
                    status.textContent = "Lỗi lưu";
                    status.className = "status red";
                    showToast(error.message);
                }
            });
            const cell = document.createElement("td");
            cell.className = "permission-check";
            cell.append(checkbox);
            cells.push(cell);
        });
        const state = document.createElement("td");
        state.className = "permission-state muted";
        state.textContent = "Có quyền";
        cells.push(state);
        row.append(...cells);
        return row;
    }
});
