document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Tài khoản & phân quyền", "users");
    const roleSelect = document.querySelector("#accountRole");
    const statusFilter = document.querySelector("#accountStatusFilter");
    const table = document.querySelector("#accountListTable");
    const pagination = document.querySelector("#accountPagination");
    const pageSize = 20;
    let page = 1;
    let accounts = [];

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

