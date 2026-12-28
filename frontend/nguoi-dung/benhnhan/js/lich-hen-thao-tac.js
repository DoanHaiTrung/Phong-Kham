/* Nút "Xem chi tiết" / "Đặt lịch nhắc" cho từng lịch hẹn và form bệnh nhân tự sửa hồ sơ. */
(function () {
    "use strict";
    const EDIT_WINDOW_MS = 2 * 60 * 60 * 1000;
    const pick = (item, key) => item?.[key] ?? item?.[key[0].toUpperCase() + key.slice(1)] ?? "";
    const dateText = (value) => {
        const date = new Date(value);
        return !value || Number.isNaN(date.valueOf()) ? "—"
            : date.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    };
    const toLocalInput = (value) => {
        const date = new Date(value);
        return Number.isNaN(date.valueOf()) ? "" : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    };
    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const button = (text, className, onClick) => {
        const node = el("button", className, text);
        node.type = "button";
        if (onClick) node.addEventListener("click", onClick);
        return node;
    };
    const field = (label, control) => {
        const node = el("label", "pa-field");
        node.append(el("span", "", label), control);
        return node;
    };
    const input = (type, value, required) => {
        const node = el("input");
        node.type = type;
        node.value = value ?? "";
        node.required = Boolean(required);
        return node;
    };

    function openDialog(title) {
        document.querySelector("#paDialog")?.remove();
        const dialog = el("dialog", "pa-dialog");
        dialog.id = "paDialog";
        const head = el("header");
        const heading = el("h2", "", title);
        head.append(heading, button("×", "pa-close", () => dialog.close()));
        const body = el("div", "pa-body");
        dialog.append(head, body);
        dialog.addEventListener("close", () => dialog.remove(), { once: true });
        document.body.append(dialog);
        dialog.showModal();
        return { dialog, body, heading };
    }

    function infoGrid(rows) {
        const grid = el("div", "pa-grid");
        rows.forEach(([label, value]) => {
            const item = el("div", "pa-item");
            item.append(el("b", "", label), el("span", "", value === "" || value == null ? "Chưa có dữ liệu" : String(value)));
            grid.append(item);
        });
        return grid;
    }

    const canEdit = (appointment) => {
        const booked = new Date(pick(appointment, "bookedAt")).getTime();
        return ["Chờ xác nhận", "Chờ phân công"].includes(pick(appointment, "status"))
            && Number.isFinite(booked) && Date.now() <= booked + EDIT_WINDOW_MS;
    };

    async function showDetail(id, reload) {
        const { body, heading } = openDialog("Chi tiết lịch hẹn");
        body.append(el("p", "", "Đang tải…"));
        try {
            const appointment = await patientApi(`/portal/appointments/${encodeURIComponent(id)}`);
            heading.textContent = `Lịch hẹn ${pick(appointment, "code")}`;
            body.replaceChildren(infoGrid([
                ["Thời gian khám", dateText(pick(appointment, "startAt"))],
                ["Đăng ký lúc", dateText(pick(appointment, "bookedAt"))],
                ["Chuyên khoa", pick(appointment, "specialty")],
                ["Bác sĩ", pick(appointment, "doctor")],
                ["Trạng thái", pick(appointment, "status")],
                ["Lý do khám", pick(appointment, "reason")],
                ["Dịch vụ đã chọn", pick(appointment, "serviceSummary")],
                ["Tạm tính", `${Number(pick(appointment, "serviceTotal") || 0).toLocaleString("vi-VN")} đ`]
            ]));
            const actions = el("div", "pa-actions");
            if (canEdit(appointment)) {
                const deadline = new Date(new Date(pick(appointment, "bookedAt")).getTime() + EDIT_WINDOW_MS);
                actions.append(el("small", "", `Bạn được sửa đến ${dateText(deadline)}.`),
                    button("Sửa", "patient-action pa-edit", () => void showEditForm(appointment, reload)));
            } else actions.append(el("small", "", "Lịch này không còn sửa được (quá 2 giờ kể từ lúc đăng ký hoặc đã được tiếp nhận)."));
            body.append(actions);
            // Trang lịch hẹn có sẵn hàm hiển thị kết quả khám của lịch đã khám.
            if (typeof appendEncounterDetails === "function") {
                const response = await patientApi("/portal/encounters");
                const encounters = Array.isArray(response) ? response : (response?.items ?? []);
                const encounter = encounters.find((entry) => pick(entry, "appointmentId") === pick(appointment, "id"));
                if (encounter) {
                    await appendEncounterDetails(body, encounter);
                    if (typeof appendInvoiceDetails === "function") await appendInvoiceDetails(body, pick(encounter, "id"));
                }
            }
        } catch (error) {
            body.append(el("p", "pa-message error", error.message || "Không thể tải chi tiết."));
        }
    }

    async function showEditForm(appointment, reload) {
        const { body, dialog } = openDialog(`Sửa lịch ${pick(appointment, "code")}`);
        const form = el("form", "pa-form");
        const time = input("datetime-local", toLocalInput(pick(appointment, "startAt")), true);
        time.name = "startAt";
        const specialty = el("select");
        specialty.name = "specialty";
        const current = pick(appointment, "specialty");
        specialty.append(new Option(current, current));
        const reason = el("textarea");
        reason.name = "reason";
        reason.maxLength = 500;
        reason.value = pick(appointment, "reason");
        const message = el("p", "pa-message");
        const save = el("button", "patient-action", "Lưu thay đổi");
        save.type = "submit";
        form.append(field("Thời gian khám", time), field("Chuyên khoa", specialty), field("Lý do khám", reason), message, save);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            save.disabled = true;
            message.className = "pa-message";
            message.textContent = "Đang cập nhật…";
            try {
                await patientApi(`/portal/appointments/${encodeURIComponent(pick(appointment, "id"))}`, {
                    method: "PUT",
                    body: JSON.stringify({ specialty: specialty.value, startAt: new Date(time.value).toISOString(), reason: reason.value.trim() })
                });
                dialog.close();
                await reload();
            } catch (error) {
                message.className = "pa-message error";
                message.textContent = error.message || "Không thể cập nhật lịch.";
                save.disabled = false;
            }
        });
        body.append(form);
        try {
            const list = await patientApi("/specialties");
            (Array.isArray(list) ? list : list?.items ?? []).map((item) => pick(item, "name"))
                .filter((name) => name && name !== current)
                .forEach((name) => specialty.append(new Option(name, name)));
        } catch { /* Giữ chuyên khoa hiện tại nếu không tải được danh sách. */ }
    }

    function showReminder(id) {
        const { body } = openDialog("Đặt lịch nhắc");
        const message = el("p", "pa-message", "Chọn cách nhận nhắc. Tin được gửi trước giờ khám 24 giờ (lịch gần hơn thì trước 2 giờ, sát giờ thì gửi ngay).");
        const choices = el("div", "pa-choices");
        [["SMS", "Nhắc qua SMS"], ["EMAIL", "Nhắc qua Email"]].forEach(([channel, label]) => {
            choices.append(button(label, "patient-action", async () => {
                choices.querySelectorAll("button").forEach((node) => { node.disabled = true; });
                message.className = "pa-message";
                message.textContent = "Đang đặt lịch nhắc…";
                try {
                    const result = await patientApi(`/portal/appointments/${encodeURIComponent(id)}/nhac`, {
                        method: "POST", body: JSON.stringify({ channel })
                    });
                    message.className = "pa-message success";
                    message.textContent = `Đã đặt nhắc qua ${channel === "SMS" ? "SMS tới" : "email tới"} ${pick(result, "recipient")}. Thời điểm gửi: ${dateText(pick(result, "sendAt"))}.`;
                } catch (error) {
                    message.className = "pa-message error";
                    message.textContent = error.message || "Không thể đặt lịch nhắc.";
                } finally {
                    choices.querySelectorAll("button").forEach((node) => { node.disabled = false; });
                }
            }));
        });
        body.append(message, choices);
    }

    // Thêm cột thao tác vào bảng lịch hẹn đã dựng sẵn (dùng cho cả trang Tổng quan và Lịch hẹn).
    window.addAppointmentActionColumn = function (table, items, reload) {
        if (!table) return;
        const headRow = table.querySelector("thead tr");
        if (!headRow) return;
        headRow.append(el("th", "", "THAO TÁC"));
        const rows = table.querySelectorAll("tbody tr");
        if (!items.length) {
            const empty = rows[0]?.querySelector("td");
            if (empty) empty.colSpan = headRow.children.length;
            return;
        }
        items.forEach((item, index) => {
            const cell = el("td", "pa-cell");
            const id = pick(item, "id") || pick(item, "code");
            cell.append(button("Xem chi tiết", "patient-detail-button", () => void showDetail(id, reload)));
            const open = new Date(pick(item, "startAt")).getTime() > Date.now()
                && !["Đã hủy", "Đã huỷ", "Đã từ chối", "Hoàn thành", "Đã hoàn thành"].includes(pick(item, "status"));
            if (open) cell.append(button("Đặt lịch nhắc", "patient-detail-button pa-remind", () => showReminder(id)));
            rows[index]?.append(cell);
        });
    };

    function showProfileForm(profile, onSaved) {
        const { body, dialog } = openDialog("Sửa thông tin hồ sơ");
        const form = el("form", "pa-form");
        const citizen = input("text", pick(profile, "citizenId"));
        citizen.name = "citizenId";
        citizen.readOnly = true;
        citizen.disabled = true;
        const name = input("text", pick(profile, "name"), true);
        name.name = "name"; name.maxLength = 150; name.minLength = 2;
        const birth = input("date", String(pick(profile, "dateOfBirth")).slice(0, 10));
        birth.name = "dateOfBirth"; birth.min = "1900-01-01"; birth.max = toLocalInput(new Date()).slice(0, 10);
        const phone = input("tel", pick(profile, "phone"), true);
        phone.name = "phone"; phone.pattern = "0[0-9]{9}"; phone.maxLength = 10; phone.title = "10 chữ số, bắt đầu bằng 0";
        const email = input("email", pick(profile, "email"));
        email.name = "email"; email.maxLength = 150;
        const message = el("p", "pa-message");
        const save = el("button", "patient-action", "Lưu thông tin");
        save.type = "submit";
        form.append(field("CCCD / CMND (không được sửa)", citizen), field("Họ tên", name), field("Ngày sinh", birth),
            field("Số điện thoại", phone), field("Email", email), message, save);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            save.disabled = true;
            message.className = "pa-message";
            message.textContent = "Đang lưu…";
            try {
                await patientApi("/portal/profile", {
                    method: "PUT",
                    body: JSON.stringify({ name: name.value.trim(), dateOfBirth: birth.value || null, phone: phone.value.trim(), email: email.value.trim() })
                });
                dialog.close();
                await onSaved();
            } catch (error) {
                message.className = "pa-message error";
                message.textContent = error.message || "Không thể lưu hồ sơ.";
                save.disabled = false;
            }
        });
        body.append(form);
    }

    document.addEventListener("DOMContentLoaded", () => {
        const panel = document.querySelector(".profile-details .panel-head");
        if (!panel) return;
        const edit = button("Sửa thông tin", "patient-action pa-profile-edit", async () => {
            edit.disabled = true;
            try {
                showProfileForm(await patientApi("/portal/profile"), async () => {
                    if (typeof loadPatientProfile === "function") await loadPatientProfile();
                });
            } catch (error) {
                const box = document.querySelector("#patientPortalError");
                if (box) { box.hidden = false; box.textContent = error.message || "Không thể tải hồ sơ."; }
            } finally { edit.disabled = false; }
        });
        panel.append(edit);
    });
})();
