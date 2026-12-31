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
    document.querySelector("#newStaffButton").addEventListener("click", () => openStaffForm());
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
            account.position, account.department, account.degree, account.citizenId].join(" ").toLocaleLowerCase("vi").includes(keyword);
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
            account.position, account.department, account.degree, account.citizenId].join(" ").toLocaleLowerCase("vi").includes(keyword);
    }).map((account) => [account.name, account.role, account.position, account.degree, account.department,
        account.citizenId, account.licenseNumber, account.email, account.phone, account.startDate ? new Date(account.startDate).toLocaleDateString("vi-VN") : "",
        account.isWorking ? "Đang làm việc" : "Đã nghỉ"]);
    exportExcelFile(["Họ tên", "Vai trò", "Chức danh", "Học vị", "Chuyên khoa / bộ phận", "CCCD", "Chứng chỉ hành nghề", "Email", "Điện thoại", "Ngày vào làm", "Trạng thái làm việc"],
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
        createCell(account.degree ? `${position} · ${account.degree}` : position),
        createCell(account.department || (account.role === "Bác sĩ" ? "⚠ Chưa có chuyên khoa" : "—")),
        createCell(contact),
        createCell(account.startDate ? new Date(account.startDate).toLocaleDateString("vi-VN") : "—")
    );

    const actions = document.createElement("div");
    actions.className = "staff-actions";
    const detailButton = document.createElement("button");
    detailButton.type = "button";
    detailButton.className = "btn btn-outline btn-sm";
    detailButton.textContent = "Xem chi tiết";
    detailButton.addEventListener("click", () => showDetailModal(`Hồ sơ ${account.role === "Bác sĩ" ? "bác sĩ" : "nhân viên"} ${account.name || account.id}`, [
        ["Họ tên", account.name],
        ["CCCD", account.citizenId],
        ["Ngày sinh", account.dateOfBirth ? new Date(account.dateOfBirth).toLocaleDateString("vi-VN") : ""],
        ["Giới tính", account.gender],
        ["Địa chỉ", account.address],
        ["Email", account.email],
        ["Điện thoại", account.phone],
        ["Học vị", account.degree],
        [account.role === "Bác sĩ" ? "Chuyên khoa" : "Bộ phận", account.department],
        ["Chức danh", account.position],
        ["Chứng chỉ hành nghề", account.licenseNumber],
        ["Số năm kinh nghiệm", account.experienceYears],
        ["Giới thiệu", account.biography],
        ["Ngày vào làm", account.startDate ? new Date(account.startDate).toLocaleDateString("vi-VN") : ""],
        ["Trạng thái làm việc", account.isWorking ? "Đang làm việc" : "Đã nghỉ"],
        ["Vai trò", account.role],
        ["Tài khoản liên kết", account.username],
        ["Mã tài khoản", account.accountId],
        ["Mã hồ sơ nhân sự", account.id]
    ]));
    actions.append(detailButton);
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "btn btn-edit btn-sm";
    editButton.textContent = "Sửa";
    editButton.addEventListener("click", () => openStaffForm(account));
    actions.append(editButton);
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-danger btn-sm";
    deleteButton.textContent = "Xóa";
    deleteButton.addEventListener("click", () => void deleteStaff(account, deleteButton));
    if (account.id) actions.append(deleteButton);

    row.append(createCell("", { node: actions }));
    return row;
}

// Bác sĩ chọn chuyên khoa khám; nhân viên khác chọn bộ phận.
async function loadDepartments(select, current, doctor) {
    const fill = (specialties) => {
        const group = (label, names) => {
            const node = document.createElement("optgroup");
            node.label = label;
            node.append(...names.map((name) => new Option(name, name)));
            return node;
        };
        const others = ["Tiếp đón - Thu phí", "Dược - Nhà thuốc", "Điều hành"];
        select.replaceChildren(new Option("Chưa chọn", ""), group("Chuyên khoa khám (bác sĩ)", specialties), ...(doctor ? [] : [group("Bộ phận khác", others)]));
        if (!doctor && current && ![...select.options].some((option) => option.value === current)) select.append(new Option(current, current));
        select.value = current;
    };
    fill([]); // giữ được giá trị hiện tại trong lúc chờ danh sách
    try {
        const list = await requestApi("/specialties");
        const chosen = select.value || current;
        fill(list.map((item) => item.name ?? item.Name));
        select.value = chosen;
    } catch (error) {
        showToast(error.message || "Không tải được danh sách chuyên khoa.");
    }
}

// Một hộp biểu mẫu cho cả thêm và sửa nhân sự.
function openStaffForm(staff = null) {
    const dialog = document.createElement("dialog");
    dialog.className = "account-dialog";
    dialog.innerHTML = `
        <form class="account-dialog-card">
            <div class="account-dialog-heading"><div><h2></h2><p>Ô có dấu * là bắt buộc.</p></div></div>
            <div class="form-grid">
                <label class="field"><span>Mã tài khoản *</span><input class="select" name="accountId" required></label>
                <label class="field"><span>Họ tên *</span><input class="select" name="name" required></label>
                <label class="field"><span>CCCD</span><input class="select" name="citizenId" inputmode="numeric" pattern="[0-9]{9}|[0-9]{12}" title="9 hoặc 12 chữ số" maxlength="12"></label>
                <label class="field"><span>Chức danh *</span><input class="select" name="position" required></label>
                <label class="field"><span data-department-label>Khoa / bộ phận</span><select class="select" name="department"></select></label>
                <label class="field"><span>Học vị</span><input class="select" name="degree" list="degreeList" maxlength="100" placeholder="Chọn hoặc tự nhập">
                    <datalist id="degreeList"><option value="Bác sĩ đa khoa"><option value="Bác sĩ chuyên khoa I"><option value="Bác sĩ chuyên khoa II"><option value="Thạc sĩ, Bác sĩ"><option value="Tiến sĩ, Bác sĩ"><option value="Phó Giáo sư, Tiến sĩ"><option value="Dược sĩ đại học"><option value="Cử nhân"><option value="Cao đẳng"></datalist></label>
                <label class="field"><span>Ngày sinh</span><input class="select" name="dateOfBirth" type="date" min="1900-01-01"></label>
                <label class="field"><span>Giới tính</span><select class="select" name="gender"><option value="">Chưa chọn</option><option>Nam</option><option>Nữ</option><option>Khác</option></select></label>
                <label class="field"><span>Địa chỉ</span><input class="select" name="address" maxlength="250"></label>
                <label class="field"><span>Chứng chỉ hành nghề</span><input class="select" name="licenseNumber" maxlength="50"></label>
                <label class="field"><span>Số năm kinh nghiệm</span><input class="select" name="experienceYears" type="number" min="0" max="80"></label>
                <label class="field"><span>Giới thiệu</span><textarea class="select" name="biography" rows="3" maxlength="1000"></textarea></label>
                <label class="field"><span>Email</span><input class="select" name="email" type="email"></label>
                <label class="field"><span>Số điện thoại</span><input class="select" name="phone" type="tel"></label>
                <label class="field"><span>Ngày vào làm</span><input class="select" name="startDate" type="date"></label>
                <label class="field"><span>Trạng thái làm việc</span><select class="select" name="isWorking"><option value="true">Đang làm việc</option><option value="false">Đã nghỉ</option></select></label>
            </div>
            <p class="staff-form-error" role="alert" style="color:#b42318;margin:0"></p>
            <div class="actions"><button type="button" class="btn btn-secondary" data-close>Hủy</button><button type="submit" class="btn btn-primary">Lưu</button></div>
        </form>`;
    const form = dialog.querySelector("form");
    dialog.querySelector("h2").textContent = staff ? "Sửa thông tin nhân sự" : "Thêm nhân sự";
    const fields = form.elements;
    const doctor = staff?.role === "Bác sĩ";
    if (doctor) {
        dialog.querySelector("[data-department-label]").textContent = "Chuyên khoa khám *";
        fields.department.required = true;
    }
    loadDepartments(fields.department, staff?.department || "", doctor);
    if (staff) {
        ["accountId", "name", "citizenId", "email", "phone", "degree", "gender", "address", "licenseNumber", "biography"].forEach((key) => { fields[key].value = staff[key] || ""; });
        fields.dateOfBirth.value = staff.dateOfBirth?.slice?.(0, 10) || "";
        fields.experienceYears.value = staff.experienceYears ?? "";
        fields.accountId.readOnly = true;
        fields.position.value = staff.position || staff.role || "";
        fields.startDate.value = staff.startDate?.slice?.(0, 10) || "";
        fields.isWorking.value = String(!!staff.isWorking);
    }
    dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => dialog.remove());
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const error = dialog.querySelector(".staff-form-error");
        const save = form.querySelector("[type=submit]");
        const payload = {};
        ["accountId", "name", "citizenId", "position", "department", "email", "phone", "degree", "gender", "address", "licenseNumber", "biography"].forEach((key) => { payload[key] = fields[key].value.trim(); });
        payload.startDate = fields.startDate.value || null;
        payload.dateOfBirth = fields.dateOfBirth.value || null;
        payload.experienceYears = fields.experienceYears.value === "" ? null : Number(fields.experienceYears.value);
        payload.isWorking = fields.isWorking.value === "true";
        if (!payload.accountId || !payload.name || !payload.position) {
            error.textContent = "Vui lòng nhập đủ mã tài khoản, họ tên và chức danh.";
            return;
        }
        error.textContent = "";
        save.disabled = true;
        try {
            await requestApi(staff ? `/staff/${encodeURIComponent(payload.accountId)}` : "/staff", { method: staff ? "PUT" : "POST", body: JSON.stringify(payload) });
            dialog.close();
            showToast(staff ? "Đã cập nhật nhân sự." : "Đã thêm nhân sự.");
            staffAccounts = await requestApi("/staff");
            renderRoleCards(); renderStaffTable();
        } catch (failure) {
            error.textContent = failure.message || "Không thể lưu nhân sự.";
            save.disabled = false;
        }
    });
    document.body.append(dialog);
    dialog.showModal();
}

async function deleteStaff(staff, button) {
    const accountId = staff.accountId || staff.id;
    if (!await confirmBox(`Bạn có chắc muốn xóa hồ sơ nhân sự ${staff.name || accountId}?`, "Xóa")) return;
    button.disabled = true;
    try {
        await requestApi(`/staff/${encodeURIComponent(accountId)}`, { method: "DELETE" });
        staffAccounts = await requestApi("/staff");
        renderRoleCards(); renderStaffTable(); showToast("Đã xóa hồ sơ nhân sự.");
    } catch (error) { button.disabled = false; showToast(error.message || "Không thể xóa nhân sự."); }
}

