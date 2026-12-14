const API_BASE = "http://localhost:5000/api";

const actionButtonIcons = {
    view: '<path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    delete: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>',
    confirm: '<path d="m5 12 4 4L19 6"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    payment: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>'
};

function setActionButtonIcon(button, iconName, label) {
    const icon = actionButtonIcons[iconName];
    if (!button || !icon) return;
    button.classList.add("btn-icon", "btn-sm");
    button.dataset.tooltip = label;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`;
}

const navigation = [
    ["dashboard", "✚", "Tổng quan", "tong-quan.html"],
    ["appointments", "◷", "Lịch hẹn", "lich-hen.html"],
    ["patients", "♙", "Bệnh nhân", "benh-nhan.html"],
    ["encounters", "✚", "Khám bệnh", "kham-benh.html"],
    ["prescriptions", "▣", "Đơn thuốc", "don-thuoc.html"],
    ["pharmacy", "♧", "Nhà thuốc & kho", "nha-thuoc.html"],
    ["invoices", "₫", "Thu phí & hóa đơn", "thu-phi.html"],
    ["reports", "▥", "Báo cáo", "bao-cao.html"],
    ["staff", "♙", "Quản lý nhân sự", "nhan-su.html"],
    ["users", "⚙", "Tài khoản & quyền", "tai-khoan.html"],
    ["audit", "◉", "Audit log", "nhat-ky.html"]
];

const roleFeatures = {
    "Admin": navigation.map(([page]) => page),
    "Lễ tân": ["dashboard", "appointments", "patients", "invoices"],
    "Bác sĩ": ["dashboard", "appointments", "patients", "encounters", "prescriptions"],
    "Dược sĩ": ["dashboard", "prescriptions", "pharmacy"],
    "Bệnh nhân": ["dashboard", "appointments"]
};

/* All staff pages live under their role folders; shared modules can still be linked across roles. */
const roleRoutes = {
    "Admin": {
        dashboard: "../../admin/pages/tong-quan.html",
        appointments: "../../le-tan/pages/lich-hen.html",
        patients: "../../le-tan/pages/benh-nhan.html",
        encounters: "../../bac-si/pages/kham-benh.html",
        prescriptions: "../../bac-si/pages/don-thuoc.html",
        pharmacy: "../../duoc-si/pages/nha-thuoc.html",
        invoices: "../../le-tan/pages/thu-phi.html",
        reports: "../../admin/pages/bao-cao.html",
        staff: "../../admin/pages/nhan-su.html",
        users: "../../admin/pages/tai-khoan.html",
        audit: "../../admin/pages/nhat-ky.html"
    },
    "Lễ tân": {
        dashboard: "../../le-tan/pages/lich-hen.html",
        appointments: "../../le-tan/pages/lich-hen.html",
        patients: "../../le-tan/pages/benh-nhan.html",
        invoices: "../../le-tan/pages/thu-phi.html"
    },
    "Bác sĩ": {
        dashboard: "../../admin/pages/tong-quan.html",
        appointments: "../../le-tan/pages/lich-hen.html",
        patients: "../../le-tan/pages/benh-nhan.html",
        encounters: "../../bac-si/pages/kham-benh.html",
        prescriptions: "../../bac-si/pages/don-thuoc.html"
    },
    "Dược sĩ": {
        dashboard: "../../duoc-si/pages/nha-thuoc.html",
        prescriptions: "../../bac-si/pages/don-thuoc.html",
        pharmacy: "../../duoc-si/pages/nha-thuoc.html"
    },
    "Bệnh nhân": {
        dashboard: "../../benh-nhan/pages/cong-benh-nhan.html",
        appointments: "../../benh-nhan/pages/cong-benh-nhan.html"
    }
};

function initializeUserShell() {
    let user;
    try { user = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { user = null; }
    const name = user?.displayName?.trim() || user?.username?.trim() || "Người dùng";
    const avatar = initials(name) || "U";
    document.querySelectorAll(".user-chip").forEach((chip) => {
        const greeting = chip.querySelector("span");
        const badge = chip.querySelector(".avatar");
        if (greeting) {
            greeting.replaceChildren(document.createTextNode("Xin chào, "));
            const strong = document.createElement("b");
            strong.textContent = name;
            greeting.append(strong);
        }
        if (badge) {
            badge.textContent = avatar;
            applyAccountAvatar(badge, user);
        }
    });

    const allowed = new Set(roleFeatures[user?.role] || []);
    document.querySelectorAll(".side-nav a[data-page]").forEach((link) => {
        const route = roleRoutes[user?.role]?.[link.dataset.page];
        if (route) link.href = route;
        link.style.display = allowed.has(link.dataset.page) ? "" : "none";
    });
}

initializeUserShell();

document.addEventListener("DOMContentLoaded", setupAccountMenu);

document.addEventListener("DOMContentLoaded", async () => {
    if (!localStorage.getItem("token")) return;
    try {
        const session = await requestApi("/auth/me");
        localStorage.setItem("currentUser", JSON.stringify(session));
        initializeUserShell();
        const avatarKey = accountAvatarStorageKey(session.accountId);
        if (!localStorage.getItem(avatarKey)) {
            try {
                const profile = await requestApi("/auth/profile");
                localStorage.setItem(avatarKey, profile.avatarDataUrl || "__none__");
                initializeUserShell();
            } catch { /* The account page shows profile errors inline. */ }
        }
        const featureByPage = {
            dashboard: "Tổng quan", appointments: "Lịch hẹn", patients: "Bệnh nhân",
            encounters: "Khám bệnh", prescriptions: "Đơn thuốc", pharmacy: "Kho thuốc",
            invoices: "Hóa đơn", reports: "Báo cáo", users: "Tài khoản & phân quyền", audit: "Nhật ký hệ thống"
        };
        const permissions = new Map((session.permissions || []).map((item) => [item.feature, item.canView]));
        if (session.role !== "Admin") {
            const allowed = new Set(roleFeatures[session.role] || []);
            document.querySelectorAll(".side-nav a[data-page]").forEach((link) => {
                const roleAllows = allowed.has(link.dataset.page);
                const feature = featureByPage[link.dataset.page];
                const permissionAllows = !permissions.has(feature) || permissions.get(feature);
                link.style.display = roleAllows && permissionAllows ? "" : "none";
            });
        }
        const page = document.querySelector(".side-nav a.active")?.dataset.page;
        const allowed = new Set(roleFeatures[session.role] || []);
        if (session.role !== "Admin" && page
            && (!allowed.has(page) || (permissions.has(featureByPage[page]) && !permissions.get(featureByPage[page]))))
            showApiError(new Error("Tài khoản của bạn không được cấp quyền xem chức năng này. Hãy đăng nhập bằng đúng vai trò hoặc nhờ quản trị viên cấp quyền."));
    } catch { /* The page request below presents API/permission errors in its own panel. */ }
});

function accountAvatarStorageKey(accountId) {
    return `accountAvatar:${accountId || "unknown"}`;
}

function applyAccountAvatar(badge, user, dataUrl = null) {
    const savedAvatar = dataUrl || (user?.accountId ? localStorage.getItem(accountAvatarStorageKey(user.accountId)) : null);
    if (!savedAvatar?.startsWith("data:image/")) return;
    const photo = document.createElement("img");
    photo.src = savedAvatar;
    photo.alt = `${user?.displayName || user?.username || "Ảnh đại diện"}`;
    badge.replaceChildren(photo);
    badge.classList.add("avatar-photo");
}

function setupAccountMenu() {
    document.querySelectorAll(".side-bottom a[href='#']").forEach((link) => {
        link.href = document.body.classList.contains("account-page") ? "account.html" : "../../index-chung/account.html";
        if (document.body.classList.contains("account-page")) link.classList.add("active");
        link.textContent = "♙ Tài khoản";
    });
}

function createAccountField(container, label, key) {
    const item = document.createElement("div");
    const title = document.createElement("dt");
    title.textContent = label;
    const value = document.createElement("dd");
    value.dataset.accountProfile = key;
    value.textContent = "Đang tải…";
    item.append(title, value);
    container.append(item);
}

function openAccountDialog() {
    document.querySelector("#accountDialog")?.remove();
    const dialog = document.createElement("dialog");
    dialog.id = "accountDialog";
    dialog.className = "account-dialog";
    const card = document.createElement("div");
    card.className = "account-dialog-card";

    const heading = document.createElement("div");
    heading.className = "account-dialog-heading";
    const titleGroup = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = "Thông tin tài khoản";
    const subtitle = document.createElement("p");
    subtitle.textContent = "Xem hồ sơ, cập nhật ảnh đại diện hoặc đổi mật khẩu.";
    titleGroup.append(title, subtitle);
    const close = document.createElement("button");
    close.type = "button";
    close.className = "btn btn-icon btn-secondary account-close";
    close.setAttribute("aria-label", "Đóng hồ sơ tài khoản");
    close.title = "Đóng hồ sơ tài khoản";
    close.textContent = "×";
    close.addEventListener("click", () => dialog.close());
    heading.append(titleGroup, close);

    const profileSection = document.createElement("section");
    profileSection.className = "account-profile-section";
    const avatarRow = document.createElement("div");
    avatarRow.className = "account-avatar-row";
    const avatar = document.createElement("span");
    avatar.className = "avatar account-avatar-preview";
    let user;
    try { user = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { user = null; }
    avatar.textContent = initials(user?.displayName || user?.username || "U");
    applyAccountAvatar(avatar, user);
    const avatarActions = document.createElement("div");
    const avatarTitle = document.createElement("strong");
    avatarTitle.textContent = "Ảnh đại diện";
    const avatarHint = document.createElement("p");
    avatarHint.textContent = "JPG, PNG hoặc WebP · tối đa 5 MB trước khi xử lý";
    const avatarInput = document.createElement("input");
    avatarInput.type = "file";
    avatarInput.accept = "image/jpeg,image/png,image/webp";
    avatarInput.hidden = true;
    const uploadButton = document.createElement("button");
    uploadButton.type = "button";
    uploadButton.className = "btn btn-edit account-upload-button";
    uploadButton.textContent = "Cập nhật ảnh đại diện";
    uploadButton.disabled = true;
    uploadButton.addEventListener("click", () => avatarInput.click());
    avatarActions.append(avatarTitle, avatarHint, uploadButton, avatarInput);
    avatarRow.append(avatar, avatarActions);

    const profileGrid = document.createElement("dl");
    profileGrid.className = "account-profile-grid";
    [["Họ và tên", "displayName"], ["Tên đăng nhập", "username"], ["Mã tài khoản", "accountId"],
        ["Vai trò", "role"], ["Email", "email"], ["Số điện thoại", "phone"]]
        .forEach(([label, key]) => createAccountField(profileGrid, label, key));
    profileSection.append(avatarRow, profileGrid);

    const passwordSection = document.createElement("section");
    passwordSection.className = "account-password-section";
    const passwordTitle = document.createElement("h3");
    passwordTitle.textContent = "Đổi mật khẩu";
    const passwordForm = document.createElement("form");
    passwordForm.className = "account-password-form";
    passwordForm.innerHTML = `
        <label class="field"><span>Mật khẩu hiện tại</span><input name="currentPassword" type="password" autocomplete="current-password" required></label>
        <label class="field"><span>Mật khẩu mới (8–16 ký tự, hoa/thường, số và ký tự đặc biệt)</span><input name="newPassword" type="password" minlength="8" maxlength="16" autocomplete="new-password" required></label>
        <label class="field"><span>Xác nhận mật khẩu mới</span><input name="confirmPassword" type="password" minlength="8" maxlength="16" autocomplete="new-password" required></label>`;
    const passwordMessage = document.createElement("p");
    passwordMessage.className = "account-message";
    passwordMessage.setAttribute("role", "status");
    const passwordActions = document.createElement("div");
    passwordActions.className = "actions";
    const changeButton = document.createElement("button");
    changeButton.type = "submit";
    changeButton.className = "btn btn-success";
    changeButton.textContent = "Lưu mật khẩu mới";
    passwordActions.append(changeButton);
    passwordForm.append(passwordMessage, passwordActions);
    passwordForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        passwordMessage.textContent = "";
        const currentPassword = passwordForm.elements.currentPassword.value;
        const newPassword = passwordForm.elements.newPassword.value;
        if (!passwordMeetsPolicy(newPassword)) {
            passwordMessage.textContent = "Mật khẩu cần 8–16 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.";
            passwordMessage.classList.add("error");
            return;
        }
        if (newPassword !== passwordForm.elements.confirmPassword.value) {
            passwordMessage.textContent = "Mật khẩu xác nhận không khớp.";
            passwordMessage.classList.add("error");
            return;
        }
        changeButton.disabled = true;
        try {
            await requestApi("/auth/change-password", {
                method: "PUT",
                body: JSON.stringify({ currentPassword, newPassword })
            });
            passwordForm.reset();
            passwordMessage.textContent = "Đổi mật khẩu thành công.";
            passwordMessage.classList.remove("error");
        } catch (error) {
            passwordMessage.textContent = error.message;
            passwordMessage.classList.add("error");
        } finally { changeButton.disabled = false; }
    });
    passwordSection.append(passwordTitle, passwordForm);

    const status = document.createElement("p");
    status.className = "account-message";
    status.setAttribute("role", "status");
    card.append(heading, profileSection, status, passwordSection);
    dialog.append(card);
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();

    let loadedAccountProfile = null;
    requestApi("/auth/profile").then((profile) => {
        loadedAccountProfile = profile;
        uploadButton.disabled = false;
        Object.entries(profile).forEach(([key, value]) => {
            const field = profileGrid.querySelector(`[data-account-profile="${key}"]`);
            if (field) field.textContent = value || "Chưa cập nhật";
        });
        if (profile.avatarDataUrl) {
            localStorage.setItem(accountAvatarStorageKey(profile.accountId), profile.avatarDataUrl);
            applyAccountAvatar(avatar, profile, profile.avatarDataUrl);
            document.querySelectorAll(".user-chip .avatar").forEach((badge) => applyAccountAvatar(badge, profile, profile.avatarDataUrl));
        }
    }).catch((error) => { status.textContent = error.message; status.classList.add("error"); });

    avatarInput.addEventListener("change", async () => {
        const file = avatarInput.files?.[0];
        avatarInput.value = "";
        if (!file) return;
        if (!loadedAccountProfile) {
            status.textContent = "Đang tải hồ sơ tài khoản, vui lòng thử lại.";
            status.classList.add("error");
            return;
        }
        if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
            status.textContent = "Chọn ảnh JPG, PNG hoặc WebP có dung lượng không quá 5 MB.";
            status.classList.add("error");
            return;
        }
        status.textContent = "Đang xử lý ảnh…";
        status.classList.remove("error");
        try {
            const bitmap = await createImageBitmap(file);
            const side = Math.min(bitmap.width, bitmap.height);
            const canvas = document.createElement("canvas");
            canvas.width = 256;
            canvas.height = 256;
            canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
            bitmap.close();
            const avatarDataUrl = canvas.toDataURL("image/jpeg", 0.82);
            await requestApi("/auth/avatar", { method: "PUT", body: JSON.stringify({ avatarDataUrl }) });
            localStorage.setItem(accountAvatarStorageKey(loadedAccountProfile.accountId), avatarDataUrl);
            const profileForAvatar = loadedAccountProfile;
            applyAccountAvatar(avatar, profileForAvatar, avatarDataUrl);
            document.querySelectorAll(".user-chip .avatar").forEach((badge) => applyAccountAvatar(badge, profileForAvatar, avatarDataUrl));
            status.textContent = "Đã cập nhật ảnh đại diện.";
            status.classList.remove("error");
        } catch (error) {
            status.textContent = error.message || "Không thể cập nhật ảnh đại diện.";
            status.classList.add("error");
        }
    });
}

async function requestApi(path, options = {}) {
    const apiKey = localStorage.getItem("apiKey");
    const token = localStorage.getItem("token");
    const authHeaders = {
        ...(apiKey ? { "X-API-Key": apiKey } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
    let response;
    try {
        const headers = { ...authHeaders, ...(options.headers ?? {}) };
        if (options.body != null && !(options.body instanceof FormData)
            && !Object.keys(headers).some((key) => key.toLowerCase() === "content-type"))
            headers["Content-Type"] = "application/json";
        response = await fetch(`${API_BASE}${path}`, {
            headers,
            ...options
        });
    } catch {
        const error = new Error("NETWORK_UNAVAILABLE");
        error.name = "NetworkUnavailableError";
        throw error;
    }
    if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("currentUser");
        window.location.href = "../../index-chung/index.html";
        throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }
    if (!response.ok) {
        const body = await response.text();
        if (response.status === 403) throw new Error("Tài khoản của bạn không được cấp quyền xem chức năng này. Hãy đăng nhập bằng đúng vai trò hoặc nhờ quản trị viên cấp quyền.");
        let message = body;
        try {
            const payload = JSON.parse(body);
            message = [payload.message, ...(Array.isArray(payload.errors) ? payload.errors : [])].filter(Boolean).join("\n") || body;
        } catch { /* response is plain text */ }
        throw new Error(`Không thể tải dữ liệu (${response.status}): ${message}`);
    }
    return response.status === 204 ? null : response.json();
}

async function downloadApiFile(path, filename) {
    const token = localStorage.getItem("token");
    const apiKey = localStorage.getItem("apiKey");
    const response = await fetch(`${API_BASE}${path}`, { headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(apiKey ? { "X-API-Key": apiKey } : {})
    } });
    if (!response.ok) throw new Error(`Không thể xuất tệp (${response.status}): ${await response.text()}`);
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener("click", (event) => {
    const logoutLink = event.target.closest('.side-bottom a[href="../../index-chung/index.html"], .side-bottom a[data-logout]');
    if (!logoutLink) return;
    localStorage.removeItem("token");
    localStorage.removeItem("currentUser");
});

function initials(name = "") {
    return name.split(" ").filter(Boolean).map((part) => part[0]).slice(-2).join("").toUpperCase();
}

function businessCode(prefix, id, code, width = 6) {
    const value = code ?? id;
    if (value === null || value === undefined || value === "") return "";
    const text = String(value);
    return /^[A-Za-z]+/.test(text) ? text : `${prefix}${text.padStart(width, "0")}`;
}

function statusBadge(status = "") {
    const badge = document.createElement("span");
    const normalized = status.toLowerCase();
    badge.className = "status";
    if (normalized.includes("chờ") || normalized.includes("chưa") || normalized.includes("sắp")) badge.classList.add("orange");
    if (normalized.includes("đang")) badge.classList.add("blue");
    if (normalized.includes("hủy")) badge.classList.add("red");
    badge.textContent = status;
    return badge;
}

function createCell(value, options = {}) {
    const cell = document.createElement(options.header ? "th" : "td");
    if (options.className) cell.className = options.className;
    if (options.bold) {
        const strong = document.createElement("b");
        strong.textContent = value ?? "";
        cell.append(strong);
    } else if (options.node) {
        cell.append(options.node);
    } else {
        cell.textContent = value ?? "";
    }
    return cell;
}

// Invoice rows are fetched page-by-page from the API; keep the generic client pager off this table.
const interactiveTableIds = new Set(["patientsTable", "appointmentsTable", "encountersTable", "drugsTable", "auditTable", "dashboardAppointmentsTable"]);
const interactiveTables = new WeakMap();

function fillTable(table, headers, rows) {
    const head = table.querySelector("thead");
    const body = table.querySelector("tbody");
    head.replaceChildren();
    body.replaceChildren();
    const headerRow = document.createElement("tr");
    headers.forEach((header, index) => {
        const cell = createCell(header, { header: true });
        if (interactiveTableIds.has(table.id)) {
            const button = document.createElement("button");
            button.type = "button"; button.className = "table-sort-button"; button.textContent = header;
            button.setAttribute("aria-label", `Sắp xếp theo ${header}`);
            button.addEventListener("click", () => {
                const state = interactiveTables.get(table);
                state.direction = state.sortColumn === index ? -state.direction : 1;
                state.sortColumn = index; state.page = 1; renderInteractiveTable(table);
            });
            cell.replaceChildren(button);
        }
        headerRow.append(cell);
    });
    head.append(headerRow);
    if (!interactiveTableIds.has(table.id)) { rows.forEach((row) => body.append(row)); return; }

    const state = interactiveTables.get(table) || { query: "", page: 1, pageSize: 25, sortColumn: -1, direction: 1 };
    state.rows = rows; state.page = 1;
    interactiveTables.set(table, state);
    if (!state.footer) {
        state.footer = document.createElement("div"); state.footer.className = "table-pagination";
        state.summary = document.createElement("span");
        state.pageSizeSelect = document.createElement("select");
        state.pageSizeSelect.setAttribute("aria-label", "Số dòng mỗi trang");
        [25, 50, 100].forEach((size) => { const option = document.createElement("option"); option.value = String(size); option.textContent = `${size} / trang`; state.pageSizeSelect.append(option); });
        state.pageSizeSelect.addEventListener("change", () => { state.pageSize = Number(state.pageSizeSelect.value); state.page = 1; renderInteractiveTable(table); });
        state.previous = document.createElement("button"); state.previous.type = "button"; state.previous.className = "btn btn-outline btn-sm"; state.previous.textContent = "‹ Trước";
        state.next = document.createElement("button"); state.next.type = "button"; state.next.className = "btn btn-outline btn-sm"; state.next.textContent = "Tiếp ›";
        state.previous.addEventListener("click", () => { state.page--; renderInteractiveTable(table); });
        state.next.addEventListener("click", () => { state.page++; renderInteractiveTable(table); });
        state.footer.append(state.summary, state.pageSizeSelect, state.previous, state.next);
        table.closest(".panel")?.append(state.footer);
    }
    renderInteractiveTable(table);
}

function renderInteractiveTable(table) {
    const state = interactiveTables.get(table);
    if (!state) return;
    let rows = state.rows.filter((row) => row.innerText.toLocaleLowerCase().includes(state.query));
    if (state.sortColumn >= 0) rows = rows.slice().sort((a, b) =>
        (a.cells[state.sortColumn]?.innerText || "").localeCompare(b.cells[state.sortColumn]?.innerText || "", "vi", { numeric: true, sensitivity: "base" }) * state.direction);
    const pageCount = Math.max(1, Math.ceil(rows.length / state.pageSize));
    state.page = Math.min(Math.max(1, state.page), pageCount);
    table.querySelectorAll("thead th").forEach((header, index) => {
        header.setAttribute("aria-sort", state.sortColumn === index ? (state.direction === 1 ? "ascending" : "descending") : "none");
    });
    table.querySelector("tbody").replaceChildren(...rows.slice((state.page - 1) * state.pageSize, state.page * state.pageSize));
    state.summary.textContent = rows.length ? `${(state.page - 1) * state.pageSize + 1}–${Math.min(state.page * state.pageSize, rows.length)} / ${rows.length}` : "0 kết quả";
    state.previous.disabled = state.page <= 1; state.next.disabled = state.page >= pageCount;
    state.footer.hidden = rows.length === 0;
}

function mountPage(title, pageName) {
    document.querySelector("#pageTitle").textContent = title;
    document.querySelector("#pageCrumb").textContent = pageName === "dashboard" ? "YUNA · CONTROL CENTER" : "YUNA · NGHIỆP VỤ";
    document.querySelectorAll(".side-nav a").forEach((link) => link.classList.toggle("active", link.dataset.page === pageName));
}

function setupSearch() {
    document.querySelector(".search")?.addEventListener("input", (event) => {
        const table = [...interactiveTableIds].map((id) => document.getElementById(id)).find(Boolean);
        const state = table && interactiveTables.get(table);
        if (state) { state.query = event.target.value.trim().toLocaleLowerCase(); state.page = 1; renderInteractiveTable(table); return; }
        const value = event.target.value.toLowerCase();
        document.querySelectorAll("tbody tr").forEach((row) => { row.hidden = !row.innerText.toLowerCase().includes(value); });
    });
}

function showApiError(error) {
    const errorPanel = document.querySelector("#apiError");
    if (!errorPanel) return;
    errorPanel.hidden = false;
    if (isNetworkUnavailable(error)) {
        const title = errorPanel.querySelector("h2");
        const description = errorPanel.querySelector("p");
        const code = errorPanel.querySelector("code");
        if (title) title.textContent = "Không kết nối được API";
        if (description) description.textContent = "Hãy chạy API trong terminal rồi tải lại trang.";
        if (code) code.textContent = "Không thể kết nối tới http://localhost:5000/api.";
        return;
    }
    errorPanel.querySelector("code").textContent = error.message;
    if (error.message.includes("không được cấp quyền")) {
        const title = errorPanel.querySelector("h2");
        const description = errorPanel.querySelector("p");
        if (title) title.textContent = "Bạn chưa được cấp quyền";
        if (description) description.textContent = "Nội dung nghiệp vụ được ẩn vì vai trò hiện tại không có quyền truy cập chức năng này.";
        const pageContent = document.querySelector("#pageContent");
        if (pageContent) pageContent.hidden = true;
    }
}

function showToast(message) {
    if (isNetworkUnavailable(message)) return;
    const toast = document.querySelector("#toastTemplate").content.firstElementChild.cloneNode(true);
    toast.querySelector(".toast-message").textContent = message;
    document.body.append(toast);
    window.setTimeout(() => toast.remove(), 2500);
}

function choosePaymentMethod(defaultMethod = "Tiền mặt") {
    return new Promise((resolve) => {
        const dialog = document.createElement("dialog");
        dialog.className = "choice-dialog";
        const heading = document.createElement("h2");
        heading.textContent = "Chọn phương thức thanh toán";
        const description = document.createElement("p");
        description.textContent = "Chọn một phương thức để tiếp tục thanh toán.";
        const label = document.createElement("label");
        label.textContent = "Phương thức";
        const select = document.createElement("select");
        select.setAttribute("aria-label", "Phương thức thanh toán");
        ["Tiền mặt", "Chuyển khoản"].forEach((method) => select.append(new Option(method, method)));
        select.value = defaultMethod;
        label.append(select);
        const actions = document.createElement("div");
        actions.className = "choice-dialog-actions";
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "btn btn-secondary";
        cancel.textContent = "Hủy";
        const confirm = document.createElement("button");
        confirm.type = "button";
        confirm.className = "btn btn-primary";
        confirm.textContent = "Tiếp tục";
        actions.append(cancel, confirm);
        dialog.append(heading, description, label, actions);
        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue || null);
            dialog.remove();
        }, { once: true });
        cancel.addEventListener("click", () => dialog.close(""));
        confirm.addEventListener("click", () => dialog.close(select.value));
        document.body.append(dialog);
        dialog.showModal();
    });
}

function isNetworkUnavailable(error) {
    return error?.name === "NetworkUnavailableError" || error?.message === "NETWORK_UNAVAILABLE" || error === "Failed to fetch";
}

function showDetailModal(title, fields) {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop detail-backdrop";
    const modal = document.createElement("section");
    modal.className = "modal detail-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    const header = document.createElement("div");
    header.className = "panel-head";
    const heading = document.createElement("h2");
    heading.textContent = title;
    const close = document.createElement("button");
    close.className = "btn btn-secondary";
    close.type = "button";
    close.textContent = "Đóng";
    header.append(heading, close);
    const grid = document.createElement("dl");
    grid.className = "detail-grid";
    fields.forEach(([label, value]) => {
        const item = document.createElement("div");
        const key = document.createElement("dt");
        key.textContent = label;
        const text = document.createElement("dd");
        text.textContent = value === null || value === undefined || value === "" ? "-" : value;
        item.append(key, text);
        grid.append(item);
    });
    modal.append(header, grid);
    backdrop.append(modal);
    const remove = () => backdrop.remove();
    close.addEventListener("click", remove);
    backdrop.addEventListener("click", (event) => { if (event.target === backdrop) remove(); });
    document.addEventListener("keydown", function escape(event) {
        if (event.key !== "Escape") return;
        document.removeEventListener("keydown", escape);
        remove();
    });
    document.body.append(backdrop);
}

function passwordMeetsPolicy(password) {
    return typeof password === "string" && password.length >= 8 && password.length <= 16
        && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password)
        && /[^A-Za-z0-9\s]/.test(password);
}
