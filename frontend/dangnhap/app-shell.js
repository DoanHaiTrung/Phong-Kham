const API_BASE = window.MEDCARE_API_BASE;

function exportExcelFile(headers, rows, filename, sheetName = "Báo cáo") {
    const xmlEscape = (value) => String(value ?? "")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;").replace(/'/g, "&apos;");
    const columnName = (index) => {
        let name = "";
        for (let value = index + 1; value; value = Math.floor((value - 1) / 26))
            name = String.fromCharCode(65 + ((value - 1) % 26)) + name;
        return name;
    };
    const dataRows = [headers, ...rows];
    const width = Math.max(headers.length, ...dataRows.map((row) => row.length));
    const columns = Array.from({ length: width }, (_, index) => {
        const longest = Math.max(10, ...dataRows.map((row) => String(row[index] ?? "").length));
        return `<col min="${index + 1}" max="${index + 1}" width="${Math.min(48, longest + 2)}" customWidth="1"/>`;
    }).join("");
    const worksheetRows = dataRows.map((row, rowIndex) => {
        const cells = row.map((value, columnIndex) => {
            const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
            if (typeof value === "number" && Number.isFinite(value))
                return `<c r="${reference}"${rowIndex === 0 ? ' s="1"' : ' s="2"'}><v>${value}</v></c>`;
            const text = String(value ?? "");
            return `<c r="${reference}" t="inlineStr"${rowIndex === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`;
        }).join("");
        return `<row r="${rowIndex + 1}">${cells}</row>`;
    }).join("");
    const safeSheetName = String(sheetName || "Sheet1").replace(/[\\/:?*\[\]]/g, " ").slice(0, 31) || "Sheet1";
    const files = [
        ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
        ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
        ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEscape(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
        ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
        ["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2563EB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
        ["xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${columns}</cols><sheetData>${worksheetRows}</sheetData><autoFilter ref="A1:${columnName(Math.max(0, width - 1))}${Math.max(1, dataRows.length)}"/></worksheet>`]
    ];
    const encoder = new TextEncoder();
    const crcTable = Array.from({ length: 256 }, (_, index) => {
        let value = index;
        for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
        return value >>> 0;
    });
    const crc32 = (bytes) => {
        let crc = 0xFFFFFFFF;
        for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
        return (crc ^ 0xFFFFFFFF) >>> 0;
    };
    const littleEndian = (length, values) => {
        const bytes = new Uint8Array(length);
        const view = new DataView(bytes.buffer);
        values.forEach(([offset, method, value]) => view[method](offset, value, true));
        return bytes;
    };
    const concatenate = (parts) => {
        const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
        let offset = 0;
        for (const part of parts) { result.set(part, offset); offset += part.length; }
        return result;
    };
    const localParts = [];
    const centralParts = [];
    let localOffset = 0;
    for (const [path, contents] of files) {
        const name = encoder.encode(path);
        const data = encoder.encode(contents);
        const checksum = crc32(data);
        const header = littleEndian(30, [[0, "setUint32", 0x04034B50], [4, "setUint16", 20], [6, "setUint16", 0x0800], [8, "setUint16", 0], [10, "setUint16", 0], [12, "setUint16", 0], [14, "setUint32", checksum], [18, "setUint32", data.length], [22, "setUint32", data.length], [26, "setUint16", name.length], [28, "setUint16", 0]]);
        localParts.push(header, name, data);
        const centralHeader = littleEndian(46, [[0, "setUint32", 0x02014B50], [4, "setUint16", 20], [6, "setUint16", 20], [8, "setUint16", 0x0800], [10, "setUint16", 0], [12, "setUint16", 0], [14, "setUint16", 0], [16, "setUint32", checksum], [20, "setUint32", data.length], [24, "setUint32", data.length], [28, "setUint16", name.length], [30, "setUint16", 0], [32, "setUint16", 0], [34, "setUint16", 0], [36, "setUint16", 0], [38, "setUint32", 0], [42, "setUint32", localOffset]]);
        centralParts.push(centralHeader, name);
        localOffset += header.length + name.length + data.length;
    }
    const centralDirectory = concatenate(centralParts);
    const endRecord = littleEndian(22, [[0, "setUint32", 0x06054B50], [4, "setUint16", 0], [6, "setUint16", 0], [8, "setUint16", files.length], [10, "setUint16", files.length], [12, "setUint32", centralDirectory.length], [16, "setUint32", localOffset], [20, "setUint16", 0]]);
    const blob = new Blob([concatenate([...localParts, centralDirectory, endRecord])], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = String(filename || "export.xlsx").replace(/\.xls?$/i, "") + ".xlsx";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCsvFile(headers, rows, filename) {
    const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const content = [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = String(filename || "export.csv").replace(/\.csv$/i, "") + ".csv";
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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
    "Bệnh nhân": ["dashboard", "appointments", "encounters", "clinical", "prescriptions", "invoices"]
};

function frontendPagePath(relativePath) {
    return new URL(relativePath, window.MEDCARE_FRONTEND_ROOT).href;
}

function rolePagePath(role, page) {
    return frontendPagePath(`phongkham/${role}/pages/${page}`);
}

function adminPagePath(page) {
    return frontendPagePath(`admin/pages/${page}`);
}
const roleRoutes = {
    "Admin": {
        dashboard: adminPagePath("tong-quan.html"),
        appointments: rolePagePath("letan", "lich-hen.html"),
        patients: rolePagePath("letan", "benh-nhan.html"),
        encounters: rolePagePath("bacsi", "kham-benh.html"),
        prescriptions: rolePagePath("bacsi", "don-thuoc.html"),
        pharmacy: rolePagePath("duocsi", "nha-thuoc.html"),
        invoices: rolePagePath("letan", "thu-phi.html"),
        reports: adminPagePath("bao-cao.html"),
        staff: adminPagePath("nhan-su.html"),
        users: adminPagePath("tai-khoan.html"),
        audit: adminPagePath("nhat-ky.html")
    },
    "Lễ tân": {
        dashboard: adminPagePath("tong-quan.html"),
        appointments: rolePagePath("letan", "lich-hen.html"),
        patients: rolePagePath("letan", "benh-nhan.html"),
        invoices: rolePagePath("letan", "thu-phi.html")
    },
    "Bác sĩ": {
        dashboard: adminPagePath("tong-quan.html"),
        appointments: rolePagePath("letan", "lich-hen.html"),
        patients: rolePagePath("letan", "benh-nhan.html"),
        encounters: rolePagePath("bacsi", "kham-benh.html"),
        prescriptions: rolePagePath("bacsi", "don-thuoc.html")
    },
    "Dược sĩ": {
        dashboard: adminPagePath("tong-quan.html"),
        prescriptions: rolePagePath("bacsi", "don-thuoc.html"),
        pharmacy: rolePagePath("duocsi", "nha-thuoc.html")
    },
    "Bệnh nhân": {
        dashboard: rolePagePath("benhnhan", "ho-so-suc-khoe.html"),
        appointments: rolePagePath("benhnhan", "lich-hen.html"),
        encounters: rolePagePath("benhnhan", "lich-su-kham.html"),
        clinical: rolePagePath("benhnhan", "can-lam-sang.html"),
        prescriptions: rolePagePath("benhnhan", "don-thuoc.html"),
        invoices: rolePagePath("benhnhan", "hoa-don.html")
    }
};

function canonicalRole(role) {
    const value = String(role || "")
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    if (value === "admin" || value === "quan tri vien" || value === "quantri") return "Admin";
    if (value === "le tan" || value === "letan") return "LeTan";
    if (value === "bac si" || value === "bacsi") return "BacSi";
    if (value === "duoc si" || value === "duocsi") return "DuocSi";
    if (value === "benh nhan" || value === "benhnhan") return "BenhNhan";
    return value;
}

function roleFeatureList(role) {
    const canonical = canonicalRole(role);
    if (canonical === "Admin") return navigation.map(([page]) => page);
    const entry = Object.entries(roleFeatures).find(([key]) => canonicalRole(key) === canonical);
    return entry ? entry[1] : [];
}

function roleRouteMap(role) {
    const canonical = canonicalRole(role);
    const entry = Object.entries(roleRoutes).find(([key]) => canonicalRole(key) === canonical);
    return entry ? entry[1] : {};
}

const patientPortalPages = new Set(["dashboard", "appointments", "encounters", "clinical", "prescriptions", "invoices"]);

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

    const hasRole = Boolean(user?.role);
    const patientPortal = document.body.classList.contains("patient-portal");
    const accountPage = document.body.classList.contains("account-page");
    const allowed = new Set(hasRole ? roleFeatureList(user.role) : navigation.map(([page]) => page));
    const routes = hasRole ? roleRouteMap(user.role) : {};
    document.querySelectorAll(".side-nav a[data-page]").forEach((link) => {
        const route = routes[link.dataset.page];
        // Patient portal pages already contain their own patient-only routes.
        // Do not rewrite them to the shared receptionist/staff routes.
        if (route && !patientPortal) link.href = route;
        link.style.display = (accountPage
            ? true
            : patientPortal
            ? patientPortalPages.has(link.dataset.page)
            : allowed.has(link.dataset.page)) ? "" : "none";
    });
}

initializeUserShell();

/** Tải hồ sơ phiên hiện tại và đồng bộ cache trước khi giao diện áp dụng quyền theo vai trò. */
async function loadCurrentSession() {
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { cached = null; }
    if (!localStorage.getItem("token")) return cached;
    try {
        const session = await requestApi("/account/me");
        localStorage.setItem("currentUser", JSON.stringify(session));
        return session;
    } catch {
        return cached;
    }
}

document.addEventListener("DOMContentLoaded", setupAccountMenu);

document.addEventListener("DOMContentLoaded", async () => {
    if (!localStorage.getItem("token")) return;
    try {
        const session = await requestApi("/account/me");
        localStorage.setItem("currentUser", JSON.stringify(session));
        initializeUserShell();
        const avatarKey = accountAvatarStorageKey(session.accountId);
        if (!localStorage.getItem(avatarKey)) {
            try {
                const profile = await requestApi("/account/profile");
                localStorage.setItem(avatarKey, profile.avatarDataUrl || "__none__");
                initializeUserShell();
            } catch { /* The account page shows profile errors inline. */ }
        }
        const featureByPage = {
            dashboard: "Tổng quan", appointments: "Lịch hẹn", patients: "Bệnh nhân",
            encounters: "Khám bệnh", prescriptions: "Đơn thuốc", pharmacy: "Kho thuốc",
            invoices: "Hóa đơn", reports: "Báo cáo", users: "Tài khoản & phân quyền", audit: "Nhật ký hệ thống"
        };
        const rolePermissions = window.MedCareAngular
            ? await window.MedCareAngular.service("HomeApi").permissions()
            : session.permissions || [];
        const permissions = new Map(rolePermissions.map((item) => [item.feature, item.canView]));
        const adminRole = canonicalRole(session.role) === "Admin";
        const patientPortal = document.body.classList.contains("patient-portal");
        const accountPage = document.body.classList.contains("account-page");
        const patientPortalRole = patientPortal;
        if (adminRole) {
            document.querySelectorAll(".side-nav a[data-page]").forEach((link) => {
                const route = roleRouteMap(session.role)[link.dataset.page];
                if (route && !patientPortal) link.href = route;
                link.style.display = "";
                link.style.pointerEvents = "";
                link.removeAttribute("aria-disabled");
            });
        } else {
            const allowed = new Set(roleFeatureList(session.role));
            document.querySelectorAll(".side-nav a[data-page]").forEach((link) => {
                const roleAllows = accountPage
                    ? true
                    : patientPortalRole
                    ? patientPortalPages.has(link.dataset.page)
                    : allowed.has(link.dataset.page);
                const feature = featureByPage[link.dataset.page];
                const permissionAllows = patientPortalRole || !permissions.has(feature) || permissions.get(feature);
                link.style.display = roleAllows && permissionAllows ? "" : "none";
            });
        }
        const page = document.querySelector(".side-nav a.active")?.dataset.page;
        const allowed = new Set(roleFeatureList(session.role));
        if (!adminRole && page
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

function commonPagePath(fileName) {
    return frontendPagePath(`dangnhap/${fileName}`);
}
function setupAccountMenu() {
    document.querySelectorAll(".side-bottom a[href='#']").forEach((link) => {
        link.href = document.body.classList.contains("account-page") ? "account.html" : commonPagePath("account.html");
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
            await requestApi("/account/password", {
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
    requestApi("/account/profile").then((profile) => {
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
            await requestApi("/account/avatar", { method: "PUT", body: JSON.stringify({ avatarDataUrl }) });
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

const inFlightApiGetRequests = new Map();

function translateApiPath(path, method = "GET") {
    const value = String(path || "");
    const [pathname, query = ""] = value.split("?", 2);
    const httpMethod = String(method || "GET").toUpperCase();
    const aliases = [
        [/^\/drugs$/, "/thuoc/getall"],
        [/^\/drugs\/count$/, "/thuoc/count"],
        [/^\/drugs\/(.+)$/, (match) => httpMethod === "GET" ? `/thuoc/${match[1]}` : `/duocsi/thuoc/${match[1]}`],
        [/^\/patients$/, "/benhnhan/getall"],
        [/^\/patients\/(.+)$/, (match) => `/benhnhan/${match[1]}`],
        [/^\/appointments$/, () => httpMethod === "GET" ? "/lichhen/getall" : "/letan/lichhen"],
        [/^\/appointments\/(.+)$/, (match) => httpMethod === "DELETE"
            ? `/quantri/lichhen/${match[1]}`
            : httpMethod === "GET"
                ? `/lichhen/${match[1]}`
                : `/letan/lichhen/${match[1]}`],
        [/^\/encounters$/, () => httpMethod === "GET" ? "/lankham/getall" : "/lankham"],
        [/^\/encounters\/(.+)$/, "/lankham/$1"],
        [/^\/prescriptions$/, () => httpMethod === "GET" ? "/donthuoc/getall" : "/donthuoc"],
        [/^\/prescriptions\/count$/, "/donthuoc/count"],
        [/^\/prescriptions\/(.+)\/dispense$/, "/donthuoc/$1/capphat"],
        [/^\/prescriptions\/(.+)\/payment$/, "/donthuoc/$1/thanhtoan"],
        [/^\/prescriptions\/(.+)$/, "/donthuoc/$1"],
        [/^\/invoices$/, () => httpMethod === "GET" ? "/hoadon/getall" : "/hoadon"],
        [/^\/invoices\/page$/, "/hoadon/paged"],
        [/^\/billing\/encounters$/, "/hoadon/luot-kham-chua-thu"],
        [/^\/billing\/examination-fees$/, "/hoadon/bang-gia-kham"],
        [/^\/invoices\/(.+)\/discount\/approve$/, "/hoadon/$1/giam-gia/duyet"],
        [/^\/invoices\/(.+)\/refund$/, "/hoadon/$1/hoan-tien"],
        [/^\/invoices\/(.+)\/sandbox\/checkout$/, "/hoadon/$1/sandbox/checkout"],
        [/^\/invoices\/sandbox\/webhook$/, "/hoadon/sandbox/webhook"],
        [/^\/invoices\/(.+)\/payment$/, "/hoadon/$1/thanhtoan"],
        [/^\/invoices\/(.+)$/, "/hoadon/$1"],
        [/^\/inventory\/batches$/, "/duocsi/kho/lo"],
        [/^\/inventory\/alerts$/, "/duocsi/kho/canh-bao"],
        [/^\/inventory\/movements$/, "/duocsi/kho/giaodich"],
        [/^\/account\/me$/, "/taikhoan/toi"],
        [/^\/account\/profile$/, "/taikhoan/hoso"],
        [/^\/account\/avatar$/, "/taikhoan/avatar"],
        [/^\/account\/password$/, "/taikhoan/matkhau"],
        [/^\/reports\/daily-summary$/, "/baocao/tongquanngay"],
        [/^\/reports\/paid-invoices$/, "/baocao/hoadondathanhtoan"],
        [/^\/reports\/revenue-by-doctor$/, "/baocao/doanhthutheobacsi"],
        [/^\/reports\/analysis\/(.+)$/, "/baocao/phantich/$1"],
        [/^\/permissions\/accounts$/, "/quyen/taikhoan/getall"],
        [/^\/staff$/, () => httpMethod === "GET" ? "/nhansu/getall" : "/nhansu"],
        [/^\/staff\/(.+)$/, "/nhansu/$1"],
        [/^\/permissions\/(.+)$/, "/quyen/$1"],
        [/^\/accounts\/(.+)\/status$/, "/taikhoan/$1/trangthai"],
        [/^\/audit-logs$/, "/nhatky/getall"],
        [/^\/portal\/profile$/, "/benhnhan/hoso"],
        [/^\/portal\/appointments$/, () => httpMethod === "GET" ? "/benhnhan/lichhen/getall" : "/benhnhan/lichhen"],
        [/^\/portal\/appointments\/(.+)$/, "/benhnhan/lichhen/$1"],
        [/^\/portal\/encounters$/, "/benhnhan/lankham/getall"],
        [/^\/portal\/encounters\/(.+)$/, "/benhnhan/lankham/$1"],
        [/^\/portal\/clinical-tests$/, "/benhnhan/canlamsang/getall"],
        [/^\/portal\/prescriptions$/, "/benhnhan/donthuoc/getall"],
        [/^\/portal\/prescriptions\/(.+)$/, "/benhnhan/donthuoc/$1"],
        [/^\/portal\/invoices$/, "/benhnhan/hoadon/getall"],
        [/^\/portal\/invoices\/(.+)$/, "/benhnhan/hoadon/$1"],
        [/^\/bac-si\/lich-hen$/, "/bacsi/lichhen/getall"],
        [/^\/bac-si\/lan-kham$/, () => httpMethod === "GET" ? "/bacsi/lankham/getall" : "/bacsi/lankham"],
        [/^\/bac-si\/thuoc$/, "/bacsi/thuoc/getall"],
        [/^\/bac-si\/don-thuoc$/, () => httpMethod === "GET" ? "/bacsi/donthuoc/getall" : "/bacsi/donthuoc"],
        [/^\/bac-si\/(.+)$/, (match) => "/bacsi/" + match[1].replaceAll("-", "")],
        [/^\/le-tan\/(.+)$/, (match) => "/letan/" + match[1].replaceAll("-", "")],
        [/^\/quan-tri\/(.+)$/, (match) => "/quantri/" + match[1].replaceAll("-", "")],
        [/^\/duoc-si\/(.+)$/, (match) => "/duocsi/" + match[1].replaceAll("-", "")]
    ];
    const rule = aliases.find(([pattern]) => pattern.test(pathname));
    const translated = !rule
        ? pathname
        : typeof rule[1] === "function"
            ? rule[1](rule[0].exec(pathname))
            : pathname.replace(rule[0], rule[1]);
    return translated + (query ? `?${query}` : "");
}

async function requestApi(path, options = {}) {
    const method = String(options.method ?? "GET").toUpperCase();
    const angularApiName = document.body?.dataset.angularApi;
    if (angularApiName) {
        if (!window.MedCareAngular)
            throw new Error(`Angular API module '${angularApiName}' chưa được khởi tạo.`);
        const homeApi = window.MedCareAngular.service("HomeApi");
        if (String(path) === "/account/me") return homeApi.currentSession();
        if (String(path) === "/account/profile") return homeApi.profile();
        const angularApi = window.MedCareAngular.service(angularApiName);
        if (angularApi && typeof angularApi.request === "function")
            return angularApi.request(path, { ...options, method });
        throw new Error(`Angular API service '${angularApiName}' không có hàm request.`);
    }
    path = translateApiPath(path, method);
    const canDeduplicate = method === "GET"
        && options.signal == null
        && options.body == null
        && Object.keys(options).every((key) => key === "method" || key === "headers");

    if (!canDeduplicate) return performApiRequest(path, options);

    const headers = Array.from(new Headers(options.headers ?? {}).entries())
        .sort(([left], [right]) => left.localeCompare(right));
    const requestKey = JSON.stringify([
        path,
        localStorage.getItem("apiKey"),
        localStorage.getItem("token"),
        headers
    ]);
    const pendingRequest = inFlightApiGetRequests.get(requestKey);
    if (pendingRequest) {
        pendingRequest.waiters++;
        const result = await pendingRequest.promise;
        return pendingRequest.waiters > 1 ? structuredClone(result) : result;
    }

    const request = { waiters: 1, promise: performApiRequest(path, options) };
    inFlightApiGetRequests.set(requestKey, request);
    try {
        const result = await request.promise;
        return request.waiters > 1 ? structuredClone(result) : result;
    } finally {
        if (inFlightApiGetRequests.get(requestKey) === request)
            inFlightApiGetRequests.delete(requestKey);
    }
}

async function performApiRequest(path, options = {}) {
    const apiKey = localStorage.getItem("apiKey");
    const token = localStorage.getItem("token");
    const authHeaders = {
        ...(apiKey ? { "X-API-Key": apiKey } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
    const headers = new Headers(authHeaders);
    new Headers(options.headers ?? {}).forEach((value, name) => headers.set(name, value));
    if (options.body != null && !(options.body instanceof FormData) && !headers.has("content-type"))
        headers.set("Content-Type", "application/json");
    let response;
    try {
        response = await fetch(`${API_BASE}${path}`, {
            ...options,
            headers
        });
    } catch (cause) {
        if (cause?.name === "AbortError") throw cause;
        const error = new Error("Không thể kết nối máy chủ. Vui lòng kiểm tra API rồi thử lại.");
        error.name = "NetworkUnavailableError";
        throw error;
    }
    if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("currentUser");
        window.location.href = commonPagePath("index.html");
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

document.addEventListener("click", (event) => {
    const logoutLink = event.target.closest(".side-bottom a[href$='/index.html'], .side-bottom a[href='index.html'], .side-bottom a[data-logout]");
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
        if (code) code.textContent = `Không thể kết nối tới ${API_BASE}.`;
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

let lastToastMessage = "";
let lastToastAt = 0;

window.addEventListener("medcare:api-success", (event) => {
    const message = event.detail?.message;
    if (message) showToast(message);
});

function showToast(message) {
    if (isNetworkUnavailable(message)) return;
    const now = Date.now();
    if (message === lastToastMessage && now - lastToastAt < 600) return;
    lastToastMessage = message;
    lastToastAt = now;
    const toast = document.querySelector("#toastTemplate").content.firstElementChild.cloneNode(true);
    toast.querySelector(".toast-message").textContent = message;
    document.body.append(toast);
    window.setTimeout(() => toast.remove(), 2500);
}

function choosePaymentMethod(defaultMethod = "Tiền mặt", onConfirm = null) {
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
        ["Tiền mặt", "Chuyển khoản", "Sandbox online"].forEach((method) => select.append(new Option(method, method)));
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
        confirm.addEventListener("click", () => {
            onConfirm?.(select.value);
            dialog.close(select.value);
        });
        document.body.append(dialog);
        dialog.showModal();
    });
}

function printTableAsPdf(title, subtitle, headers, rows, filename, summary = [], printWindow = null) {
    const target = printWindow || window.open("", "_blank");
    if (!target) {
        showToast("Trình duyệt đang chặn cửa sổ in. Cho phép cửa sổ bật lên để lưu PDF.");
        return false;
    }
    const escapeHtml = (value) => String(value ?? "").replace(/[&<>\"]/g, (character) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"
    })[character]);
    const details = summary.map(([label, value]) => `<div><b>${escapeHtml(label)}</b><span>${escapeHtml(value)}</span></div>`).join("");
    const head = headers.map((value) => `<th>${escapeHtml(value)}</th>`).join("");
    const body = rows.length
        ? rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("")
        : `<tr><td colspan="${headers.length}">Không có dữ liệu.</td></tr>`;
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(filename)}</title><style>
        @page{size:A4 portrait;margin:15mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#17243b;margin:0}
        header{border-bottom:2px solid #2563eb;padding-bottom:12px;margin-bottom:16px}h1{font-size:21px;margin:0 0 6px;color:#10234a}
        p{margin:0;color:#52627c}.meta{font-size:10px;color:#6b7280;margin-top:7px}.summary{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0}
        .summary div{padding:8px;border:1px solid #d6deea;border-radius:5px}.summary b,.summary span{display:block}.summary b{color:#52627c;font-size:10px;margin-bottom:4px}
        table{width:100%;border-collapse:collapse}th{background:#eaf1ff;color:#193566;text-align:left}th,td{padding:7px;border:1px solid #d6deea;vertical-align:top;overflow-wrap:anywhere}
        tbody tr:nth-child(even){background:#f7f9fc}button{padding:8px 12px;margin-bottom:12px}@media print{button{display:none}}
        @media screen{body{max-width:850px;margin:24px auto;padding:22px;box-shadow:0 6px 28px #17243b22}}
        </style></head><body><button onclick="window.print()">In / Lưu PDF</button><header><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p><div class="meta">Xuất lúc ${escapeHtml(new Date().toLocaleString("vi-VN"))}</div></header>${details ? `<section class="summary">${details}</section>` : ""}<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><script>window.addEventListener("load",()=>setTimeout(()=>window.print(),250));window.addEventListener("afterprint",()=>window.close());<\/script></body></html>`;
    target.opener = null;
    target.document.open();
    target.document.write(html);
    target.document.close();
    return true;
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

/* Export preview: opens a normal document tab and lets the user choose print/PDF or Word. */
function printTableAsPdf(title, subtitle, headers, rows, filename, summary = [], printWindow = null) {
    const target = printWindow || window.open("", "_blank");
    if (!target) { showToast("Vui lòng cho phép mở tab mới để xem bản xuất."); return false; }
    const escapeHtml = (value) => String(value ?? "").replace(/[&<>\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[character]);
    const details = summary.map(([label, value]) => `<div><b>${escapeHtml(label)}</b><span>${escapeHtml(value)}</span></div>`).join("");
    const head = headers.map((value) => `<th>${escapeHtml(value)}</th>`).join("");
    const body = rows.length ? rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${headers.length}">Không có dữ liệu.</td></tr>`;
    const safeFilename = escapeHtml(String(filename || "export").replace(/\.pdf$/i, ""));
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${safeFilename}</title><style>@page{size:A4 portrait;margin:15mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#17243b;margin:0}header{border-bottom:2px solid #d45f3a;padding-bottom:12px;margin-bottom:16px}h1{font-size:21px;margin:0 0 6px;color:#49332e}p{margin:0;color:#6f584f}.meta{font-size:10px;color:#8a746d;margin-top:7px}.summary{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0}.summary div{padding:8px;border:1px solid #ecd8cf;border-radius:5px}.summary b,.summary span{display:block}.summary b{color:#8a746d;font-size:10px;margin-bottom:4px}table{width:100%;border-collapse:collapse}th{background:#fff0e9;color:#7a3e2d;text-align:left}th,td{padding:7px;border:1px solid #ecd8cf;vertical-align:top;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#fffaf7}.document-actions{display:flex;gap:8px;margin-bottom:14px}.document-actions button{padding:8px 12px;border:1px solid #d45f3a;border-radius:6px;background:#fff0e9;color:#b94d2d;cursor:pointer}@media print{.document-actions{display:none}}@media screen{body{max-width:850px;margin:24px auto;padding:22px;box-shadow:0 6px 28px #49332e22}}</style></head><body><div class="document-actions"><button onclick="window.print()">In / Lưu PDF</button><button onclick="downloadWord()">Tải Word</button></div><header><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p><div class="meta">Xuất lúc ${escapeHtml(new Date().toLocaleString("vi-VN"))}</div></header>${details ? `<section class="summary">${details}</section>` : ""}<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><script>function downloadWord(){const blob=new Blob([document.documentElement.outerHTML],{type:"application/msword"});const link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download="${safeFilename}.doc";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}<\/script></body></html>`;
    target.opener = null; target.document.open(); target.document.write(html); target.document.close(); return true;
}
