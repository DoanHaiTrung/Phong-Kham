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
let patientAppointmentDirectory = { specialties: [], doctors: [] };
let patientEditingAppointmentId = null;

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
document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.patientPage;
    const definition = patientPageDefinitions[page];
    const panelHead = document.querySelector(".data-section .panel-head");
    if (!definition || !panelHead || document.querySelector(".patient-export-actions")) return;
    const actions = document.createElement("div");
    actions.className = "patient-export-actions";
    ["csv", "xlsx"].forEach((format) => {
        const button = document.createElement("button");
        button.type = "button"; button.className = "patient-export-button";
        button.textContent = format === "csv" ? "Xuất CSV" : "Xuất Excel";
        button.addEventListener("click", async () => {
            button.disabled = true;
            try {
                const items = patientPageItems(await patientApi(definition.path));
                const rows = items.map(definition.map);
                const filename = `benh-nhan-${page}-${new Date().toISOString().slice(0, 10)}`;
                if (format === "csv") exportCsvFile(definition.headers, rows, `${filename}.csv`);
                else exportExcelFile(definition.headers, rows, `${filename}.xlsx`, "Bệnh nhân");
            } catch (error) { patientPageShowError(error); }
            finally { button.disabled = false; }
        });
        actions.append(button);
    });
    panelHead.append(actions);
});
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
    [["Họ tên", "name", "Name"], ["Ngày sinh", "dateOfBirth", "DateOfBirth"], ["Giới tính", "gender", "Gender"], ["Điện thoại", "phone", "Phone"], ["Email", "email", "Email"], ["Địa chỉ", "address", "Address"], ["CCCD/CMND", "governmentId", "GovernmentId"], ["Liên hệ khẩn cấp", "emergencyContactName", "EmergencyContactName"], ["SĐT khẩn cấp", "emergencyContactPhone", "EmergencyContactPhone"], ["Tiền sử", "history", "History"], ["Dị ứng", "allergy", "Allergy"], ["Mức độ dị ứng", "allergySeverity", "AllergySeverity"]].forEach(([label, ...keys]) => { const item = document.createElement("div"); item.className = "patient-profile-item"; const title = document.createElement("b"); title.textContent = label; const content = document.createElement("span"); const value = patientPageValue(profile, ...keys); content.textContent = label === "Ngày sinh" ? patientPageDate(value) : String(value); item.append(title, content); box.append(item); });
}

async function setupBooking() {
    const open = document.querySelector("#openBooking"), panel = document.querySelector("#bookingPanel"), close = document.querySelector("#closeBooking"), form = document.querySelector("#bookingForm"); if (!open || !panel || !form) return;
    const specialty = form.elements.specialty;
    const doctorLabel = document.createElement("label"); doctorLabel.innerHTML = '<span>Bác sĩ</span><select name="doctor" required><option value="">Chọn bác sĩ</option></select>';
    const doctor = doctorLabel.querySelector("select");
    specialty.closest("label").insertAdjacentElement("afterend", doctorLabel);
    const dateInput = form.elements.startAt; dateInput.type = "date"; dateInput.name = "bookingDate"; dateInput.required = true;
    const dateLabel = dateInput.closest("label"); dateLabel.querySelector("span").textContent = "Ngày khám";
    const slotLabel = document.createElement("label"); slotLabel.innerHTML = '<span>Khung giờ trống</span><select name="slot" required disabled><option value="">Chọn chuyên khoa, bác sĩ và ngày trước</option></select>';
    const slot = slotLabel.querySelector("select"); dateLabel.insertAdjacentElement("afterend", slotLabel);
    const today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset()); dateInput.min = today.toISOString().slice(0, 10);
    const renderDoctors = () => {
        const current = doctor.value; doctor.replaceChildren(new Option("Chọn bác sĩ", ""));
        patientAppointmentDirectory.doctors.filter((item) => patientPageValue(item, "specialty", "Specialty") === specialty.value)
            .forEach((item) => doctor.add(new Option(patientPageValue(item, "doctor", "Doctor"), patientPageValue(item, "doctor", "Doctor"))));
        if ([...doctor.options].some((option) => option.value === current)) doctor.value = current;
        void loadSlots();
    };
    const loadSlots = async () => {
        slot.disabled = true; slot.replaceChildren(new Option("Đang tải khung giờ…", ""));
        if (!specialty.value || !doctor.value || !dateInput.value) { slot.replaceChildren(new Option("Chọn chuyên khoa, bác sĩ và ngày trước", "")); return; }
        try {
            const query = new URLSearchParams({ date: dateInput.value, specialty: specialty.value, doctor: doctor.value });
            const choices = patientPageItems(await patientApi(`/portal/appointment-slots?${query}`));
            slot.replaceChildren(new Option(choices.length ? "Chọn khung giờ" : "Ngày này không còn giờ trống", ""));
            choices.forEach((item) => { const value = patientPageValue(item, "startAt", "StartAt"); const label = new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }); slot.add(new Option(label, value)); });
            slot.disabled = choices.length === 0;
        } catch (error) { slot.replaceChildren(new Option(error.message || "Không tải được khung giờ", "")); }
    };
    const openEditor = async (item = null) => {
        patientEditingAppointmentId = item ? patientPageValue(item, "id", "Id") : null;
        form.reset(); slot.replaceChildren(new Option("Chọn chuyên khoa, bác sĩ và ngày trước", "")); slot.disabled = true;
        document.querySelector("#bookingPanel h2").textContent = item ? "Đổi lịch hẹn" : "Đăng ký khám";
        form.querySelector("button[type=submit]").textContent = item ? "Gửi yêu cầu đổi lịch" : "Gửi đăng ký";
        if (item) {
            specialty.value = patientPageValue(item, "specialty", "Specialty");
            dateInput.value = new Date(patientPageValue(item, "startAt", "StartAt")).toISOString().slice(0, 10);
            renderDoctors(); doctor.value = patientPageValue(item, "doctor", "Doctor");
            await loadSlots(); slot.value = patientPageValue(item, "startAt", "StartAt");
            form.elements.reason.value = patientPageValue(item, "reason", "Reason") === "—" ? "" : patientPageValue(item, "reason", "Reason");
        } else { specialty.value = ""; doctor.replaceChildren(new Option("Chọn bác sĩ", "")); }
        panel.hidden = false; open.hidden = true; specialty.focus();
    };
    window.openPatientAppointmentEditor = openEditor;
    patientAppointmentDirectory = await patientApi("/portal/appointment-directory").catch(() => patientAppointmentDirectory);
    const specialties = patientPageItems(patientAppointmentDirectory.specialties ?? patientAppointmentDirectory.Specialties);
    if (specialties.length) { specialty.replaceChildren(new Option("Chọn chuyên khoa", "")); specialties.forEach((value) => specialty.add(new Option(value, value))); }
    specialty.addEventListener("change", () => { doctor.value = ""; renderDoctors(); }); doctor.addEventListener("change", () => void loadSlots()); dateInput.addEventListener("change", () => void loadSlots());
    open.addEventListener("click", () => { void openEditor(); }); close?.addEventListener("click", () => { panel.hidden = true; open.hidden = false; });
    form.addEventListener("submit", async (event) => { event.preventDefault(); const button = form.querySelector("button[type=submit]"), message = document.querySelector("#bookingMessage"); button.disabled = true; message.textContent = patientEditingAppointmentId ? "Đang gửi yêu cầu đổi lịch…" : "Đang gửi đăng ký…"; try { const values = new FormData(form); const result = await patientApi(patientEditingAppointmentId ? `/portal/appointments/${encodeURIComponent(patientEditingAppointmentId)}` : "/portal/appointments", { method: patientEditingAppointmentId ? "PUT" : "POST", body: JSON.stringify({ specialty: String(values.get("specialty")).trim(), doctor: String(values.get("doctor")).trim(), startAt: String(values.get("slot")), reason: String(values.get("reason") || "").trim() }) }); message.textContent = result?.message || "Đã lưu lịch hẹn."; form.reset(); patientEditingAppointmentId = null; panel.hidden = true; open.hidden = false; await loadPatientPageTable("appointments"); } catch (error) { message.textContent = error.message || "Không thể lưu lịch khám."; } finally { button.disabled = false; } });
}

document.addEventListener("DOMContentLoaded", async () => {
    document.querySelector(`.side-nav a[data-page="${document.body.dataset.patientPage}"]`)?.classList.add("active");
    try { await loadPatientProfilePage(); } catch (error) { patientPageShowError(error); }
    const page = document.body.dataset.patientPage;
    if (page === "dashboard") { await Promise.all(["appointments", "encounters", "prescriptions", "invoices"].map((key) => loadPatientPageTable(key))); }
    else await loadPatientPageTable(page);
    setupBooking();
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
    const detailEnabled = ["appointments", "encounters", "clinicalTests", "prescriptions", "invoices"].includes(page);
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
            if (page === "clinicalTests" && patientPageValue(item, "resultFile", "ResultFile") !== "—") {
                const downloadButton = document.createElement("button");
                downloadButton.type = "button"; downloadButton.className = "patient-detail-button"; downloadButton.textContent = "Tải tệp kết quả";
                downloadButton.addEventListener("click", async (event) => {
                    event.stopPropagation();
                    try {
                        const blob = await window.requestApiBlob(`/portal/clinical-tests/${encodeURIComponent(patientPageValue(item, "id", "Id"))}/result-file`);
                        const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `${patientPageValue(item, "id", "Id")}-ket-qua`; link.click(); URL.revokeObjectURL(link.href);
                    } catch (error) { patientPageShowError(error); }
                });
                cell.append(downloadButton);
            }
            if (page === "appointments") {
                const status = patientPageValue(item, "status", "Status");
                const canChange = ["Chờ xác nhận", "Đã xác nhận"].includes(status)
                    && new Date(patientPageValue(item, "startAt", "StartAt")) > new Date();
                if (canChange) {
                    const reschedule = document.createElement("button");
                    reschedule.type = "button"; reschedule.className = "patient-detail-button"; reschedule.textContent = "Đổi lịch";
                    reschedule.addEventListener("click", (event) => { event.stopPropagation(); void window.openPatientAppointmentEditor?.(item); });
                    const cancel = document.createElement("button");
                    cancel.type = "button"; cancel.className = "patient-detail-button"; cancel.textContent = "Hủy lịch";
                    cancel.addEventListener("click", async (event) => {
                        event.stopPropagation();
                        if (!window.confirm("Bạn muốn hủy lịch hẹn này?")) return;
                        try {
                            await patientApi(`/portal/appointments/${encodeURIComponent(patientPageValue(item, "id", "Id"))}`, { method: "DELETE" });
                            await loadPatientPageTable("appointments");
                        } catch (error) { patientPageShowError(error); }
                    });
                    cell.append(reschedule, cancel);
                }
            }
            if (patientPageCanViewDetail(page, item)) {
                const button = document.createElement("button");
                button.type = "button"; button.className = "patient-detail-button"; button.textContent = "Xem chi tiết";
                button.addEventListener("click", (event) => { event.stopPropagation(); void openPatientDetail(page, item); });
                cell.append(button);
            } else if (page === "clinicalTests") {
                if (!cell.childElementCount) cell.textContent = "Chưa có tệp";
            } else if (!cell.childElementCount) cell.textContent = "—";
            row.append(cell);
        }
        body.append(row);
    });
    table.append(head, body);
}
