const patientPageDefinitions = {
    appointments: { path: "/portal/appointments", tableId: "appointmentsTable", countId: "appointmentsCount", headers: ["Mã lịch", "Thời gian", "Chuyên khoa", "Bác sĩ", "Trạng thái"], map: (item) => [patientPageValue(item, "code", "Code", "id", "Id"), patientPageDate(patientPageValue(item, "startAt", "StartAt")), patientPageValue(item, "specialty", "Specialty"), patientPageValue(item, "doctor", "Doctor"), patientPageValue(item, "status", "Status")] },
    encounters: { path: "/portal/encounters", tableId: "encountersTable", headers: ["Ngày khám", "Bác sĩ", "Triệu chứng", "Chẩn đoán", "Trạng thái"], map: (item) => [patientPageDate(patientPageValue(item, "examinedAt", "ExaminedAt")), patientPageValue(item, "doctor", "Doctor"), patientPageValue(item, "symptoms", "Symptoms"), patientPageValue(item, "diagnosis", "Diagnosis"), patientPageValue(item, "status", "Status")] },
    clinicalTests: { path: "/portal/clinical-tests", tableId: "clinicalTestsTable", headers: ["Loại", "Chỉ định", "Kết quả", "Trạng thái"], map: (item) => [patientPageValue(item, "type", "Type"), patientPageValue(item, "order", "Order"), patientPageValue(item, "result", "Result"), patientPageValue(item, "status", "Status")] },
    prescriptions: { path: "/portal/prescriptions", tableId: "prescriptionsTable", headers: ["Ngày kê", "Bác sĩ", "Chẩn đoán", "Trạng thái"], map: (item) => [patientPageDate(patientPageValue(item, "prescribedAt", "PrescribedAt")), patientPageValue(item, "doctor", "Doctor"), patientPageValue(item, "diagnosis", "Diagnosis"), patientPageValue(item, "status", "Status")] },
    invoices: { path: "/portal/invoices", tableId: "invoicesTable", headers: ["Ngày lập", "Mã hóa đơn", "Tổng tiền", "Trạng thái"], map: (item) => [patientPageDate(patientPageValue(item, "createdAt", "CreatedAt")), patientPageValue(item, "code", "Code"), patientPageMoney(patientPageValue(item, "total", "Total")), patientPageValue(item, "status", "Status")] }
};

const patientPageValue = (item, ...keys) => keys.map((key) => item?.[key]).find((value) => value !== undefined && value !== null && value !== "") ?? "—";
const patientPageDate = (value) => { if (!value || value === "—") return "—"; const date = new Date(value); return Number.isNaN(date.valueOf()) ? String(value) : date.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
const patientPageMoney = (value) => { const number = Number(value); return Number.isFinite(number) ? `${number.toLocaleString("vi-VN")} đ` : String(value); };

function patientPageItems(response) { if (Array.isArray(response)) return response; const items = response?.items ?? response?.Items ?? response?.data ?? response?.Data ?? []; return Array.isArray(items) ? items : []; }
function patientPageEnsureDetailModal() {
    let modal = document.querySelector("#patientDetailModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "patientDetailModal";
    modal.className = "patient-detail-modal";
    modal.hidden = true;
    modal.innerHTML = '<div class="patient-detail-backdrop" data-detail-close></div><section class="patient-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="patientDetailTitle"><header><h2 id="patientDetailTitle"></h2><button type="button" class="patient-close" data-detail-close aria-label="Đóng">×</button></header><div id="patientDetailBody" class="patient-detail-body"></div></section>';
    document.body.append(modal);
    modal.querySelectorAll("[data-detail-close]").forEach((button) => button.addEventListener("click", () => { modal.hidden = true; }));
    return modal;
}
function patientDetailText(value) { return value === undefined || value === null || value === "" ? "Chưa có dữ liệu" : String(value); }
function patientDetailField(label, value) {
    const item = document.createElement("div"); item.className = "patient-detail-field";
    const title = document.createElement("b"); title.textContent = label;
    const content = document.createElement("span"); content.textContent = patientDetailText(value);
    item.append(title, content); return item;
}
function patientDetailSection(title, fields) {
    const section = document.createElement("section"); section.className = "patient-detail-section";
    const heading = document.createElement("h3"); heading.textContent = title; section.append(heading);
    const grid = document.createElement("div"); grid.className = "patient-detail-grid";
    fields.forEach(([label, value]) => grid.append(patientDetailField(label, value)));
    section.append(grid); return section;
}
function patientDetailDate(value) { return value ? patientPageDate(value) : "Chưa có dữ liệu"; }
async function openPatientDetail(key, item) {
    const modal = patientPageEnsureDetailModal();
    const title = modal.querySelector("#patientDetailTitle");
    const body = modal.querySelector("#patientDetailBody");
    title.textContent = "Chi tiết"; body.replaceChildren();
    const loading = document.createElement("p"); loading.className = "patient-empty"; loading.textContent = "Đang tải chi tiết…"; body.append(loading); modal.hidden = false;
    try {
        if (key === "appointments") {
            const appointment = await patientApi(`/portal/appointments/${encodeURIComponent(patientPageValue(item, "id", "Id", "code", "Code"))}`);
            title.textContent = `Lịch hẹn ${patientDetailText(patientPageValue(appointment, "code", "Code"))}`;
            body.replaceChildren(patientDetailSection("Thông tin lịch hẹn", [
                ["Thời gian", patientDetailDate(patientPageValue(appointment, "startAt", "StartAt"))],
                ["Chuyên khoa", patientPageValue(appointment, "specialty", "Specialty")],
                ["Bác sĩ", patientPageValue(appointment, "doctor", "Doctor")],
                ["Trạng thái", patientPageValue(appointment, "status", "Status")],
                ["Lý do khám", patientPageValue(appointment, "reason", "Reason")],
                ["Dịch vụ đã chọn", patientPageValue(appointment, "serviceSummary", "ServiceSummary")],
                ["Tạm tính theo bảng giá", patientPageMoney(patientPageValue(appointment, "serviceTotal", "ServiceTotal"))]
            ]));
            const bookedAt = new Date(patientPageValue(appointment, "bookedAt", "BookedAt"));
            const canReschedule = ["Chờ xác nhận", "Chờ phân công"].includes(patientPageValue(appointment, "status", "Status"))
                && Number.isFinite(bookedAt.getTime()) && Date.now() <= bookedAt.getTime() + 2 * 60 * 60 * 1000;
            if (canReschedule) {
                const edit = document.createElement("section"); edit.className = "patient-detail-section";
                const heading = document.createElement("h3"); heading.textContent = "Chỉnh sửa lịch (trong 2 giờ đầu)";
                const form = document.createElement("form"); form.className = "patient-booking-edit";
                const timeLabel = document.createElement("label"); timeLabel.textContent = "Thời gian khám";
                const time = document.createElement("input"); time.type = "datetime-local"; time.required = true;
                const start = new Date(patientPageValue(appointment, "startAt", "StartAt"));
                time.value = new Date(start.getTime() - start.getTimezoneOffset() * 60000).toISOString().slice(0,16);
                const specialtyLabel = document.createElement("label"); specialtyLabel.textContent = "Chuyên khoa";
                const specialty = document.createElement("input"); specialty.required = true;
                specialty.value = patientPageValue(appointment, "specialty", "Specialty");
                const reasonLabel = document.createElement("label"); reasonLabel.textContent = "Mô tả";
                const reason = document.createElement("textarea"); reason.maxLength = 500; reason.value = patientPageValue(appointment, "reason", "Reason");
                const feedback = document.createElement("p"); feedback.setAttribute("role","status");
                const save = document.createElement("button"); save.type = "submit"; save.className = "patient-action"; save.textContent = "Lưu thay đổi";
                [time,specialty,reason].forEach((input, i) => [timeLabel,specialtyLabel,reasonLabel][i].append(input));
                form.append(timeLabel,specialtyLabel,reasonLabel,feedback,save);
                form.addEventListener("submit", async event => {
                    event.preventDefault(); save.disabled = true; feedback.textContent = "Đang cập nhật…";
                    try {
                        await patientApi(`/portal/appointments/${encodeURIComponent(patientPageValue(appointment,"id","Id"))}`, {
                            method: "PUT",
                            body: JSON.stringify({ specialty: specialty.value.trim(), startAt: new Date(time.value).toISOString(), reason: reason.value.trim() })
                        });
                        feedback.textContent = "Đã cập nhật phiếu lịch hẹn.";
                        await loadPatientPageTable("appointments");
                    } catch (error) { feedback.textContent = error.message || "Không thể cập nhật lịch."; }
                    finally { save.disabled = false; }
                });
                edit.append(heading,form); body.append(edit);
            }
            const encounters = patientPageItems(await patientApi("/portal/encounters"));
            const encounter = encounters.find((entry) => patientPageValue(entry, "appointmentId", "AppointmentId") === patientPageValue(appointment, "id", "Id"));
            if (encounter) await appendEncounterDetails(body, encounter);
        } else if (key === "encounters") {
            const encounter = await patientApi(`/portal/encounters/${encodeURIComponent(patientPageValue(item, "id", "Id", "code", "Code"))}`);
            title.textContent = `Lần khám ${patientDetailText(patientPageValue(encounter, "code", "Code"))}`;
            body.replaceChildren(); await appendEncounterDetails(body, encounter);
        } else if (key === "prescriptions") {
            const prescription = await patientApi(`/portal/prescriptions/${encodeURIComponent(patientPageValue(item, "id", "Id", "code", "Code"))}`);
            title.textContent = `Đơn thuốc ${patientDetailText(patientPageValue(prescription, "code", "Code"))}`;
            body.replaceChildren(patientDetailSection("Thông tin đơn thuốc", [
                ["Ngày kê", patientDetailDate(patientPageValue(prescription, "prescribedAt", "PrescribedAt"))],
                ["Bác sĩ", patientPageValue(prescription, "doctor", "Doctor")],
                ["Chẩn đoán", patientPageValue(prescription, "diagnosis", "Diagnosis")],
                ["Hướng dẫn", patientPageValue(prescription, "instructions", "Instructions")],
                ["Trạng thái", patientPageValue(prescription, "status", "Status")]
            ]));
            const items = Array.isArray(prescription.items ?? prescription.Items) ? (prescription.items ?? prescription.Items) : [];
            if (items.length) body.append(patientDetailSection("Thuốc được kê", items.map((medicine) => [patientPageValue(medicine, "drugName", "DrugName"), `${patientPageValue(medicine, "dosage", "Dosage")} · ${patientPageValue(medicine, "route", "Route")} · ${patientPageValue(medicine, "days", "Days")} ngày`])));
        }
    } catch (error) {
        body.replaceChildren(); const message = document.createElement("p"); message.className = "patient-empty"; message.textContent = error.message || "Không thể tải chi tiết."; body.append(message);
    }
}
async function appendEncounterDetails(body, encounter) {
    body.append(patientDetailSection("Bác sĩ ghi nhận", [
        ["Ngày khám", patientDetailDate(patientPageValue(encounter, "examinedAt", "ExaminedAt"))],
        ["Bác sĩ", patientPageValue(encounter, "doctor", "Doctor")],
        ["Triệu chứng", patientPageValue(encounter, "symptoms", "Symptoms")],
        ["Chẩn đoán", patientPageValue(encounter, "diagnosis", "Diagnosis")],
        ["Mạch", patientPageValue(encounter, "pulse", "Pulse")],
        ["Huyết áp", patientPageValue(encounter, "bloodPressure", "BloodPressure")],
        ["Nhiệt độ", patientPageValue(encounter, "temperature", "Temperature")],
        ["Lời dặn", patientPageValue(encounter, "advice", "Advice")]
    ]));
    const tests = patientPageItems(await patientApi(`/portal/clinical-tests?encounterId=${encodeURIComponent(patientPageValue(encounter, "id", "Id"))}`));
    if (tests.length) body.append(patientDetailSection("Cận lâm sàng", tests.map((test) => [patientPageValue(test, "type", "Type"), `${patientPageValue(test, "order", "Order")} → ${patientPageValue(test, "result", "Result")} ${patientPageValue(test, "unit", "Unit")}`])));
}
function patientPageRenderTable(definition, items) {
    const count = document.querySelector(`[data-count-for="${document.body.dataset.patientPage}"]`); if (count) count.textContent = `${items.length} mục`;
    if (definition.countId) { const card = document.querySelector(`#${definition.countId}`); if (card) card.textContent = String(items.length); }
    const table = document.querySelector(`#${definition.tableId}`); if (!table) return; table.replaceChildren();
    const head = document.createElement("thead"); const headRow = document.createElement("tr"); definition.headers.forEach((header) => { const cell = document.createElement("th"); cell.textContent = header; headRow.append(cell); }); head.append(headRow);
    const body = document.createElement("tbody");
    if (!items.length) { const row = document.createElement("tr"); const cell = document.createElement("td"); cell.colSpan = definition.headers.length; cell.className = "patient-empty"; cell.textContent = "Chưa có dữ liệu."; row.append(cell); body.append(row); }
    else items.forEach((item) => { const row = document.createElement("tr"); if (["appointments", "encounters", "prescriptions"].includes(document.body.dataset.patientPage)) { row.className = "patient-table-clickable"; row.title = "Bấm để xem chi tiết"; row.addEventListener("click", () => void openPatientDetail(document.body.dataset.patientPage, item)); } definition.map(item).forEach((value) => { const cell = document.createElement("td"); cell.textContent = String(value); row.append(cell); }); body.append(row); });
    table.append(head, body);
}
function patientPageShowError(error) { const box = document.querySelector("#patientPortalError"); if (box) { box.hidden = false; box.textContent = error.message || "Không thể tải dữ liệu."; } }

async function loadPatientPageTable(key) {
    const definition = patientPageDefinitions[key]; if (!definition) return;
    const table = document.querySelector(`#${definition.tableId}`); if (table) { const cell = document.createElement("td"); cell.className = "patient-empty"; cell.colSpan = definition.headers.length; cell.textContent = "Đang tải dữ liệu…"; table.replaceChildren(cell); }
    try { patientPageRenderTable(definition, patientPageItems(await patientApi(definition.path))); } catch (error) { patientPageShowError(error); }
}

async function loadPatientProfilePage() {
    const profile = await patientApi("/portal/profile");
    const name = patientPageValue(profile, "name", "Name");
    const set = (id, value) => { const node = document.querySelector(`#${id}`); if (node) node.textContent = String(value); };
    set("patientName", name); set("patientAvatar", String(name).split(/\s+/).map((part) => part[0]).join("").slice(-2).toUpperCase() || "BN"); set("patientCode", patientPageValue(profile, "code", "Code")); set("patientGender", patientPageValue(profile, "gender", "Gender")); set("patientBirthDate", patientPageDate(patientPageValue(profile, "dateOfBirth", "DateOfBirth")));
    set("patientContact", [patientPageValue(profile, "phone", "Phone"), patientPageValue(profile, "email", "Email")].filter((value) => value !== "—").join("  ·  ") || "Chưa có thông tin liên hệ");
    const box = document.querySelector("#patientProfile"); if (!box) return;
    [["Họ tên", "name", "Name"], ["Ngày sinh", "dateOfBirth", "DateOfBirth"], ["Giới tính", "gender", "Gender"], ["Điện thoại", "phone", "Phone"], ["Email", "email", "Email"], ["Địa chỉ", "address", "Address"], ["Tiền sử", "history", "History"], ["Dị ứng", "allergy", "Allergy"]].forEach(([label, ...keys]) => { const item = document.createElement("div"); item.className = "patient-profile-item"; const title = document.createElement("b"); title.textContent = label; const content = document.createElement("span"); const value = patientPageValue(profile, ...keys); content.textContent = label === "Ngày sinh" ? patientPageDate(value) : String(value); item.append(title, content); box.append(item); });
}


document.addEventListener("DOMContentLoaded", async () => {
    document.querySelector(`.side-nav a[data-page="${document.body.dataset.patientPage}"]`)?.classList.add("active");
    try { await loadPatientProfilePage(); } catch (error) { patientPageShowError(error); }
    const page = document.body.dataset.patientPage;
    if (page === "dashboard") { await Promise.all(["appointments", "encounters", "prescriptions", "invoices"].map((key) => loadPatientPageTable(key))); }
    else await loadPatientPageTable(page);
});

/* Detail actions are defined last so older cached page logic cannot override them. */
function patientPageCanViewDetail(key, item) {
    if (!["appointments", "encounters", "prescriptions", "invoices"].includes(key)) return false;
    const status = patientPageValue(item, "status", "Status").toLowerCase();
    return status.includes("hoàn thành") || status.includes("thanh toán") || status.includes("cấp phát") || status.includes("đã phát");
}

async function appendInvoiceDetails(body, encounterId) {
    if (!encounterId || encounterId === "—") return;
    const invoices = patientPageItems(await patientApi("/portal/invoices"));
    const invoice = invoices.find((item) => patientPageValue(item, "encounterId", "EncounterId") === encounterId);
    if (!invoice) return;
    const detail = await patientApi(`/portal/invoices/${encodeURIComponent(patientPageValue(invoice, "id", "Id", "code", "Code"))}`);
    body.append(patientDetailSection("Hóa đơn thanh toán", [
        ["Mã hóa đơn", patientPageValue(detail, "code", "Code")],
        ["Ngày lập", patientDetailDate(patientPageValue(detail, "createdAt", "CreatedAt"))],
        ["Tổng tiền", patientPageMoney(patientPageValue(detail, "total", "Total"))],
        ["Trạng thái", patientPageValue(detail, "status", "Status")],
        ["Phương thức", patientPageValue(detail, "paymentMethod", "PaymentMethod")],
        ["Phí khám", patientPageMoney(patientPageValue(detail, "examinationFee", "ExaminationFee"))],
        ["Phí thuốc", patientPageMoney(patientPageValue(detail, "medicineFee", "MedicineFee"))],
        ["Phí dịch vụ", patientPageMoney(patientPageValue(detail, "serviceFee", "ServiceFee"))]
    ]));
}

async function openPatientDetail(key, item) {
    const modal = patientPageEnsureDetailModal();
    const title = modal.querySelector("#patientDetailTitle");
    const body = modal.querySelector("#patientDetailBody");
    title.textContent = "Chi tiết";
    body.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "patient-empty";
    loading.textContent = "Đang tải chi tiết…";
    body.append(loading);
    modal.hidden = false;
    try {
        const id = encodeURIComponent(patientPageValue(item, "id", "Id", "code", "Code"));
        if (key === "appointments") {
            const appointment = await patientApi(`/portal/appointments/${id}`);
            title.textContent = `Lịch hẹn ${patientDetailText(patientPageValue(appointment, "code", "Code"))}`;
            body.replaceChildren(patientDetailSection("Thông tin lịch hẹn", [
                ["Thời gian", patientDetailDate(patientPageValue(appointment, "startAt", "StartAt"))],
                ["Chuyên khoa", patientPageValue(appointment, "specialty", "Specialty")],
                ["Bác sĩ", patientPageValue(appointment, "doctor", "Doctor")],
                ["Trạng thái", patientPageValue(appointment, "status", "Status")],
                ["Lý do khám", patientPageValue(appointment, "reason", "Reason")]
            ]));
            const encounters = patientPageItems(await patientApi("/portal/encounters"));
            const encounter = encounters.find((entry) => patientPageValue(entry, "appointmentId", "AppointmentId") === patientPageValue(appointment, "id", "Id"));
            if (encounter) {
                await appendEncounterDetails(body, encounter);
                await appendInvoiceDetails(body, patientPageValue(encounter, "id", "Id"));
            }
        } else if (key === "encounters") {
            const encounter = await patientApi(`/portal/encounters/${id}`);
            title.textContent = `Lần khám ${patientDetailText(patientPageValue(encounter, "code", "Code"))}`;
            body.replaceChildren();
            await appendEncounterDetails(body, encounter);
            await appendInvoiceDetails(body, patientPageValue(encounter, "id", "Id"));
        } else if (key === "prescriptions") {
            const prescription = await patientApi(`/portal/prescriptions/${id}`);
            title.textContent = `Đơn thuốc ${patientDetailText(patientPageValue(prescription, "code", "Code"))}`;
            body.replaceChildren(patientDetailSection("Thông tin đơn thuốc", [
                ["Ngày kê", patientDetailDate(patientPageValue(prescription, "prescribedAt", "PrescribedAt"))],
                ["Bác sĩ", patientPageValue(prescription, "doctor", "Doctor")],
                ["Chẩn đoán", patientPageValue(prescription, "diagnosis", "Diagnosis")],
                ["Hướng dẫn", patientPageValue(prescription, "instructions", "Instructions")],
                ["Trạng thái", patientPageValue(prescription, "status", "Status")]
            ]));
            const medicineItems = Array.isArray(prescription.items ?? prescription.Items) ? (prescription.items ?? prescription.Items) : [];
            if (medicineItems.length) body.append(patientDetailSection("Thuốc được kê", medicineItems.map((medicine) => [patientPageValue(medicine, "drugName", "DrugName"), `${patientPageValue(medicine, "dosage", "Dosage")} · ${patientPageValue(medicine, "route", "Route")} · ${patientPageValue(medicine, "days", "Days")} ngày`])));
            await appendInvoiceDetails(body, patientPageValue(prescription, "encounterId", "EncounterId"));
        } else if (key === "invoices") {
            const invoice = await patientApi(`/portal/invoices/${id}`);
            title.textContent = `Hóa đơn ${patientDetailText(patientPageValue(invoice, "code", "Code"))}`;
            body.replaceChildren(patientDetailSection("Chi tiết thanh toán", [
                ["Mã hóa đơn", patientPageValue(invoice, "code", "Code")],
                ["Ngày lập", patientDetailDate(patientPageValue(invoice, "createdAt", "CreatedAt"))],
                ["Mã lần khám", patientPageValue(invoice, "encounterCode", "EncounterCode")],
                ["Chẩn đoán", patientPageValue(invoice, "diagnosis", "Diagnosis")],
                ["Phí khám", patientPageMoney(patientPageValue(invoice, "examinationFee", "ExaminationFee"))],
                ["Phí thuốc", patientPageMoney(patientPageValue(invoice, "medicineFee", "MedicineFee"))],
                ["Phí dịch vụ", patientPageMoney(patientPageValue(invoice, "serviceFee", "ServiceFee"))],
                ["Tổng tiền", patientPageMoney(patientPageValue(invoice, "total", "Total"))],
                ["Phương thức", patientPageValue(invoice, "paymentMethod", "PaymentMethod")],
                ["Trạng thái", patientPageValue(invoice, "status", "Status")]
            ]));
        }
    } catch (error) {
        body.replaceChildren();
        const message = document.createElement("p");
        message.className = "patient-empty";
        message.textContent = error.message || "Không thể tải chi tiết.";
        body.append(message);
    }
}

async function appendEncounterDetails(body, encounter) {
    body.append(patientDetailSection("Bác sĩ ghi nhận", [
        ["Ngày khám", patientDetailDate(patientPageValue(encounter, "examinedAt", "ExaminedAt"))],
        ["Bác sĩ", patientPageValue(encounter, "doctor", "Doctor")],
        ["Triệu chứng", patientPageValue(encounter, "symptoms", "Symptoms")],
        ["Chẩn đoán", patientPageValue(encounter, "diagnosis", "Diagnosis")],
        ["Mạch", patientPageValue(encounter, "pulse", "Pulse")],
        ["Huyết áp", patientPageValue(encounter, "bloodPressure", "BloodPressure")],
        ["Nhiệt độ", patientPageValue(encounter, "temperature", "Temperature")],
        ["Lời dặn", patientPageValue(encounter, "advice", "Advice")]
    ]));
    const tests = patientPageItems(await patientApi(`/portal/clinical-tests?encounterId=${encodeURIComponent(patientPageValue(encounter, "id", "Id"))}`));
    if (tests.length) body.append(patientDetailSection("Cận lâm sàng", tests.map((test) => [patientPageValue(test, "type", "Type"), `${patientPageValue(test, "order", "Order")} → ${patientPageValue(test, "result", "Result")} ${patientPageValue(test, "unit", "Unit")}`])));
}

function patientPageRenderTable(definition, items) {
    const page = document.body.dataset.patientPage;
    const detailEnabled = ["appointments", "encounters", "prescriptions", "invoices"].includes(page);
    const headers = detailEnabled ? [...definition.headers, "THAO TÁC"] : definition.headers;
    const count = document.querySelector(`[data-count-for="${page}"]`);
    if (count) count.textContent = `${items.length} mục`;
    const table = document.querySelector(`#${definition.tableId}`);
    if (!table) return;
    table.replaceChildren();
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    headers.forEach((header) => { const cell = document.createElement("th"); cell.textContent = header; headRow.append(cell); });
    head.append(headRow);
    const body = document.createElement("tbody");
    if (!items.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = headers.length; cell.className = "patient-empty"; cell.textContent = "Chưa có dữ liệu.";
        row.append(cell); body.append(row);
    } else items.forEach((item) => {
        const row = document.createElement("tr");
        definition.map(item).forEach((value) => { const cell = document.createElement("td"); cell.textContent = String(value); row.append(cell); });
        if (detailEnabled) {
            const cell = document.createElement("td");
            if (patientPageCanViewDetail(page, item)) {
                const button = document.createElement("button");
                button.type = "button"; button.className = "patient-detail-button"; button.textContent = "Xem chi tiết";
                button.addEventListener("click", (event) => { event.stopPropagation(); void openPatientDetail(page, item); });
                cell.append(button);
            } else cell.textContent = "—";
            row.append(cell);
        }
        body.append(row);
    });
    table.append(head, body);
}
