/* Nút "Xem chi tiết" / "Đặt lịch nhắc" cho từng lịch hẹn và form bệnh nhân tự sửa hồ sơ. */
(function () {
    "use strict";
    const EDIT_WINDOW_MS = 30 * 60 * 1000;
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
        return pick(appointment, "status") === "Đã đặt lịch"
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
            } else actions.append(el("small", "", "Lịch này không còn sửa được (quá 30 phút kể từ lúc đăng ký hoặc đã được tiếp nhận)."));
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

    // Danh sách dịch vụ theo khoa đang chọn, có "Chọn tất cả" và tạm tính.
    function servicePicker(services, chosen) {
        const node = el("div", "pa-field");
        const all = input("checkbox");
        const list = el("div", "service-picker");
        const total = el("div", "service-total");
        const option = (box, text, price, extra) => {
            const label = el("label", `service-option${extra || ""}`);
            label.append(box, el("span", "", text));
            if (price !== undefined) label.append(el("b", "", price));
            return label;
        };
        const money = (amount) => `${Number(amount || 0).toLocaleString("vi-VN")} đ`;
        let shown = [];
        const refresh = () => {
            all.checked = shown.length > 0 && shown.every((item) => chosen.has(pick(item, "id")));
            total.textContent = `Tạm tính dịch vụ: ${money(shown.filter((item) => chosen.has(pick(item, "id")))
                .reduce((sum, item) => sum + Number(pick(item, "price") || 0), 0))}`;
        };
        const show = (specialty) => {
            shown = [...services.filter((item) => pick(item, "specialty") === specialty),
                ...services.filter((item) => !pick(item, "specialty"))];
            const ids = new Set(shown.map((item) => pick(item, "id")));
            [...chosen].forEach((id) => { if (!ids.has(id)) chosen.delete(id); });
            list.replaceChildren(...shown.map((item) => {
                const box = input("checkbox");
                box.value = pick(item, "id");
                box.checked = chosen.has(box.value);
                box.addEventListener("change", () => {
                    if (box.checked) chosen.add(box.value); else chosen.delete(box.value);
                    refresh();
                });
                const common = pick(item, "specialty") ? "" : " (dùng chung)";
                return option(box, pick(item, "name") + common, money(pick(item, "price")));
            }));
            refresh();
        };
        all.addEventListener("change", () => {
            list.querySelectorAll("input").forEach((box) => {
                box.checked = all.checked;
                if (all.checked) chosen.add(box.value); else chosen.delete(box.value);
            });
            refresh();
        });
        node.append(el("span", "", "Dịch vụ"), option(all, "Chọn tất cả", undefined, " service-all"), list, total);
        return { node, show };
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
        const message = el("p", "pa-message", "Đang tải dịch vụ…");
        const save = el("button", "patient-action", "Lưu thay đổi");
        save.type = "submit";
        save.disabled = true;
        const chosen = new Set(String(pick(appointment, "serviceCodes")).split(",").filter(Boolean));
        const holder = el("div");
        form.append(field("Thời gian khám", time), field("Chuyên khoa", specialty), holder, field("Lý do khám", reason), message, save);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            message.className = "pa-message error";
            if (!chosen.size) { message.textContent = "Chọn ít nhất một dịch vụ."; return; }
            save.disabled = true;
            message.className = "pa-message";
            message.textContent = "Đang cập nhật…";
            try {
                await patientApi(`/portal/appointments/${encodeURIComponent(pick(appointment, "id"))}`, {
                    method: "PUT",
                    body: JSON.stringify({ specialty: specialty.value, startAt: new Date(time.value).toISOString(),
                        reason: reason.value.trim(), serviceIds: [...chosen] })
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
        const rows = (data) => Array.isArray(data) ? data : data?.items ?? [];
        try {
            const [specialties, services] = await Promise.all([patientApi("/specialties"), patientApi("/services")]);
            rows(specialties).map((item) => pick(item, "name"))
                .filter((name) => name && name !== current)
                .forEach((name) => specialty.append(new Option(name, name)));
            const picker = servicePicker(rows(services).filter((item) => pick(item, "isActive") !== false), chosen);
            specialty.addEventListener("change", () => picker.show(specialty.value));
            holder.append(picker.node);
            picker.show(specialty.value);
            message.textContent = "";
            save.disabled = false;
        } catch (error) {
            message.className = "pa-message error";
            message.textContent = error.message || "Không tải được danh sách dịch vụ.";
        }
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

})();
