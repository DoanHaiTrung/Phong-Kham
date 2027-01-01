// Lễ tân đặt lịch khám hộ: chọn "đã có tài khoản" (tra CCCD) hoặc "chưa có tài khoản" (tạo mới).
(function () {
    "use strict";

    const TEMPLATE = `
<div class="bk-head"><h2>Tạo lịch khám</h2><button type="button" class="btn btn-secondary" data-close>Đóng</button></div>
<div class="bk-choices">
    <button type="button" data-mode="existing"><b>Đã có tài khoản</b>Nhập CCCD để lấy thông tin</button>
    <button type="button" data-mode="new"><b>Chưa có tài khoản</b>Tạo tài khoản và lịch khám</button>
</div>
<form novalidate>
    <div data-part="search" class="bk-search">
        <label>CCCD / CMND<input name="lookupId" inputmode="numeric" maxlength="12" autocomplete="off"></label>
        <button type="button" class="btn btn-primary" data-lookup>Tra cứu</button>
    </div>
    <div data-part="patient" class="bk-grid">
        <label>Họ và tên *<input name="name" maxlength="150"></label>
        <label>CCCD / CMND *<input name="citizenId" inputmode="numeric" maxlength="12" autocomplete="off"></label>
        <label>Ngày sinh *<input name="dateOfBirth" type="date"></label>
        <label>Giới tính *<select name="gender"><option value="">Chọn giới tính</option><option>Nam</option><option>Nữ</option><option>Khác</option></select></label>
        <label>Số điện thoại<input name="phone" type="tel" maxlength="20"></label>
        <label>Email<input name="email" type="email" maxlength="150"></label>
        <label>Địa chỉ<input name="address" maxlength="300"></label>
        <label>Dị ứng<input name="allergy" maxlength="1000"></label>
    </div>
    <div data-part="info" class="bk-info"></div>
    <div data-part="booking">
        <div class="bk-grid">
            <label>Chuyên khoa *<select name="specialty"></select></label>
            <label>Thời gian khám *<input name="startAt" type="datetime-local"></label>
        </div>
        <label>Lý do khám<textarea name="reason" maxlength="500" rows="2"></textarea></label>
        <div class="bk-doctors"></div>
        <label>Dịch vụ của khoa *<input type="search" name="serviceSearch" placeholder="Nhập tên dịch vụ để tìm..."></label>
        <label class="bk-all"><input type="checkbox" name="selectAll">Chọn tất cả</label>
        <div class="bk-services"></div>
        <div>Tạm tính dịch vụ: <strong data-total>0 đ</strong></div>
    </div>
    <p class="bk-message" role="status"></p>
    <div class="bk-actions">
        <button type="button" class="btn btn-secondary" data-print hidden>In phiếu cho bệnh nhân</button>
        <button type="submit" class="btn btn-success"></button>
    </div>
</form>`;

    let dialog, form, mode, patient, account, done, onCreated, busy, services = [], specialties = [], shown = [];
    const selected = new Set();

    const $ = (selector) => dialog.querySelector(selector);
    const value = (item, name) => item?.[name] ?? item?.[name[0].toUpperCase() + name.slice(1)];
    const money = (amount) => `${Number(amount || 0).toLocaleString("vi-VN")} đ`;
    const localInput = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const field = (name) => form.elements[name].value.trim();
    const validId = (id) => /^(\d{9}|\d{12})$/.test(id);

    function say(text, ok = false) {
        const message = $(".bk-message");
        message.textContent = text;
        message.classList.toggle("ok", ok);
    }

    function infoLines(rows) {
        $('[data-part="info"]').replaceChildren(...rows.map(([label, text]) => {
            const row = document.createElement("div");
            const strong = document.createElement("b");
            strong.textContent = text;
            row.append(`${label}: `, strong);
            return row;
        }));
    }

    function render() {
        dialog.querySelectorAll("[data-mode]").forEach((button) =>
            button.classList.toggle("active", button.dataset.mode === mode));
        form.hidden = !mode;
        const known = Boolean(patient || account);
        $('[data-part="search"]').hidden = mode !== "existing";
        $('[data-part="patient"]').hidden = mode !== "new" || known;
        $('[data-part="info"]').hidden = !known;
        $('[data-part="booking"]').hidden = mode === "existing" && !known;
        $("[data-print]").hidden = !account?.temporaryPassword;
        const submit = $('[type="submit"]');
        submit.hidden = mode === "existing" && !known;
        submit.disabled = done || busy;
        submit.textContent = mode === "new" && !known ? "Tạo tài khoản và lịch khám" : "Tạo lịch khám";
    }

    function chooseMode(next) {
        mode = next;
        patient = account = null;
        done = false;
        say("");
        render();
    }

    function showPatient() {
        const birth = value(patient, "dateOfBirth");
        infoLines([
            ["Mã bệnh nhân", value(patient, "id")],
            ["Họ tên", value(patient, "name")],
            ["CCCD", value(patient, "citizenId")],
            ["Ngày sinh", birth ? String(birth).slice(0, 10).split("-").reverse().join("/") : "—"],
            ["Giới tính", value(patient, "gender") || "—"],
            ["Điện thoại", value(patient, "phone") || "—"],
            ["Email", value(patient, "email") || "—"],
            ["Địa chỉ", value(patient, "address") || "—"],
            ["Dị ứng", value(patient, "allergy") || "—"],
            ["Tiền sử", value(patient, "history") || "—"],
            ["Tài khoản", value(patient, "username") || "Chưa có (sẽ tạo khi đặt lịch)"]
        ]);
    }

    function showAccount(name) {
        const rows = [["Bệnh nhân", name]];
        if (account.accountCreated) {
            rows.push(["Tên đăng nhập", account.username], ["Mật khẩu tạm", account.temporaryPassword],
                ["Lưu ý", "Mật khẩu chỉ hiện một lần, hãy in hoặc ghi lại cho bệnh nhân"]);
        } else rows.push(["Tài khoản", account.username || "Đã có từ trước"]);
        infoLines(rows);
    }

    const post = (path, body) => requestApi(path, { method: "POST", body: JSON.stringify(body) });

    async function findByCitizenId(citizenId) {
        const result = await post("/benhnhan/tracuu", { citizenId });
        return result.found ? result.patient : null;
    }

    async function lookup() {
        const citizenId = field("lookupId");
        patient = account = null;
        done = false;
        if (!validId(citizenId)) { say("CCCD phải gồm 9 hoặc 12 chữ số."); render(); return; }
        say("Đang tra cứu...", true);
        try {
            patient = await findByCitizenId(citizenId);
            if (patient) { showPatient(); say(""); }
            else say("Không tìm thấy CCCD này. Hãy chọn \"Chưa có tài khoản\" để tạo mới.");
        } catch (error) {
            say(error.message || "Không tra cứu được.");
        }
        render();
    }

    // Chỉ hiện dịch vụ của khoa đang chọn và dịch vụ dùng chung; đổi khoa thì bỏ dịch vụ khoa cũ.
    function renderServices() {
        const chosen = field("specialty");
        const own = (item) => value(item, "specialty") || "";
        const list = chosen ? [...services.filter((item) => own(item) === chosen), ...services.filter((item) => !own(item))] : [];
        const allowed = new Set(list.map((item) => String(value(item, "id"))));
        if (services.length) [...selected].forEach((id) => { if (!allowed.has(id)) selected.delete(id); });
        const doctors = value(specialties.find((item) => value(item, "name") === chosen), "doctors");
        $(".bk-doctors").textContent = !chosen ? "Chọn chuyên khoa để xem dịch vụ."
            : doctors ? `Bác sĩ của khoa: ${doctors}` : "Khoa này hiện chưa có bác sĩ.";
        const keyword = field("serviceSearch").toLocaleLowerCase("vi");
        shown = list.filter((item) => String(value(item, "name")).toLocaleLowerCase("vi").includes(keyword));
        $(".bk-services").replaceChildren(...shown.map((item) => {
            const id = String(value(item, "id"));
            const box = document.createElement("input");
            box.type = "checkbox";
            box.value = id;
            box.checked = selected.has(id);
            box.addEventListener("change", () => {
                if (box.checked) selected.add(id); else selected.delete(id);
                renderTotal();
            });
            const name = document.createElement("span");
            name.textContent = value(item, "name") + (own(item) ? "" : " (dùng chung)");
            const price = document.createElement("b");
            price.textContent = money(value(item, "price"));
            const label = document.createElement("label");
            label.append(box, name, price);
            return label;
        }));
        renderTotal();
    }

    function selectAll() {
        const on = form.elements.selectAll.checked;
        shown.forEach((item) => {
            const id = String(value(item, "id"));
            if (on) selected.add(id); else selected.delete(id);
        });
        renderServices();
    }

    function renderTotal() {
        form.elements.selectAll.checked = shown.length > 0 && shown.every((item) => selected.has(String(value(item, "id"))));
        $("[data-total]").textContent = money(services
            .filter((item) => selected.has(String(value(item, "id"))))
            .reduce((sum, item) => sum + Number(value(item, "price") || 0), 0));
    }

    async function loadCatalogs() {
        try {
            const [departments, list] = await Promise.all([requestApi("/specialties"), requestApi("/services")]);
            specialties = departments;
            const chosen = form.elements.specialty.value;
            form.elements.specialty.replaceChildren(new Option("Chọn chuyên khoa", ""),
                ...specialties.map((item) => new Option(value(item, "name"), value(item, "name"))));
            form.elements.specialty.value = chosen;
            services = list.filter((item) => value(item, "isActive") !== false);
            renderServices();
        } catch (error) {
            say(error.message || "Không tải được chuyên khoa hoặc dịch vụ.");
        }
    }

    // Kiểm tra hết trước khi tạo tài khoản để không tạo dở dang.
    function invalidReason() {
        if (mode === "new" && !patient && !account) {
            if (!field("name")) return "Nhập họ và tên.";
            if (!validId(field("citizenId"))) return "CCCD phải gồm 9 hoặc 12 chữ số.";
            if (!field("dateOfBirth")) return "Chọn ngày sinh.";
            if (!field("gender")) return "Chọn giới tính.";
            if (field("email") && !form.elements.email.checkValidity()) return "Email không hợp lệ.";
        }
        if (!field("specialty")) return "Chọn chuyên khoa.";
        const startAt = new Date(field("startAt"));
        // Khách đang ở quầy được đặt ngay giờ hiện tại (lệch tối đa 15 phút).
        if (Number.isNaN(startAt.getTime()) || startAt < Date.now() - 15 * 60 * 1000) return "Thời gian khám không được ở quá khứ.";
        if (!selected.size) return "Chọn ít nhất một dịch vụ.";
        return "";
    }

    async function createAccount(details, name) {
        account = await post("/benhnhan", details);
        patient = null;
        showAccount(name);
    }

    async function submit(event) {
        event.preventDefault();
        if (busy || done) return;
        const reason = invalidReason();
        if (reason) { say(reason); return; }
        busy = true;
        say("Đang xử lý...", true);
        render();
        try {
            if (mode === "new" && !account) {
                if (await findByCitizenId(field("citizenId")))
                    throw new Error("CCCD này đã có hồ sơ. Hãy chọn \"Đã có tài khoản\" rồi tra cứu.");
                await createAccount(Object.fromEntries(
                    ["name", "citizenId", "dateOfBirth", "gender", "phone", "email", "address", "allergy"]
                        .map((name) => [name, field(name)])), field("name"));
            } else if (patient && !value(patient, "username")) {
                // Hồ sơ cũ chưa có tài khoản: gửi lại đúng thông tin đang lưu để không mất dữ liệu.
                const details = Object.fromEntries(["name", "citizenId", "gender", "phone", "emergencyContactName",
                    "emergencyContactPhone", "email", "address", "history", "allergy"]
                    .map((name) => [name, value(patient, name) || ""]));
                details.dateOfBirth = value(patient, "dateOfBirth") || null;
                await createAccount(details, details.name);
            }
            const startAt = new Date(field("startAt"));
            await post("/lichhen", {
                patientId: account?.patientId ?? value(patient, "id"),
                specialty: field("specialty"),
                startAt: startAt.toISOString(),
                reason: field("reason"),
                serviceIds: [...selected],
                status: "Đã đặt lịch"
            });
            done = true;
            say(`Đã tạo lịch khám ${field("specialty")} lúc ${startAt.toLocaleString("vi-VN")}. Vào Lịch hẹn để check-in.`, true);
            await onCreated?.();
        } catch (error) {
            const note = account?.accountCreated && !done ? " Tài khoản đã tạo, sửa rồi bấm tạo lịch lại." : "";
            say((error.message || "Không thể tạo lịch khám.") + note);
        } finally {
            busy = false;
            render();
        }
    }

    function printSlip() {
        const slip = window.open("", "_blank", "width=420,height=520");
        if (!slip) return;
        const heading = slip.document.createElement("h2");
        heading.textContent = "Yuna Clinic";
        const info = slip.document.importNode($('[data-part="info"]'), true);
        const note = slip.document.createElement("p");
        note.textContent = done ? $(".bk-message").textContent : "";
        slip.document.body.append(heading, info, note);
        slip.print();
    }

    function build() {
        dialog = document.createElement("dialog");
        dialog.className = "booking-dialog";
        dialog.innerHTML = TEMPLATE;
        document.body.append(dialog);
        form = $("form");
        $("[data-close]").addEventListener("click", () => dialog.close());
        dialog.querySelectorAll("[data-mode]").forEach((button) =>
            button.addEventListener("click", () => chooseMode(button.dataset.mode)));
        $("[data-lookup]").addEventListener("click", lookup);
        $("[data-print]").addEventListener("click", printSlip);
        form.elements.serviceSearch.addEventListener("input", renderServices);
        form.elements.specialty.addEventListener("change", renderServices);
        form.elements.selectAll.addEventListener("change", selectAll);
        form.elements.lookupId.addEventListener("keydown", (event) => {
            if (event.key === "Enter") { event.preventDefault(); lookup(); }
        });
        // Đổi CCCD thì bỏ thông tin người vừa tra để không đặt nhầm lịch.
        form.elements.lookupId.addEventListener("input", () => {
            if (!patient && !account) return;
            patient = account = null;
            done = false;
            say("");
            render();
        });
        // Đang sửa biểu mẫu thì xóa thông báo lỗi cũ.
        form.addEventListener("input", () => { if (!done && !busy && !account) say(""); });
        form.addEventListener("submit", submit);
    }

    // options.onCreated: tải lại danh sách lịch sau khi tạo xong.
    window.openBookingDialog = function (options = {}) {
        if (!dialog) build();
        form.reset();
        selected.clear();
        busy = false;
        onCreated = options.onCreated;
        chooseMode(null);
        form.elements.startAt.value = localInput(new Date());
        renderServices();
        dialog.showModal();
        loadCatalogs();
    };
})();
