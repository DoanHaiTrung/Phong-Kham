let encounters = [];
let confirmingEncounter = null;
let confirmedAppointments = [];
let editingAdminEncounter = null;

function getCurrentRole() {
    try { return JSON.parse(localStorage.getItem("currentUser") || "null")?.role ?? ""; }
    catch { return ""; }
}

const value = (item, ...keys) =>
    keys.map((key) => item?.[key]).find((entry) => entry !== undefined && entry !== null) ?? "";

function isEncounterComplete(status) {
    return ["hoàn thành", "đã hoàn thành"].includes(String(status).trim().toLocaleLowerCase("vi"));
}

function isEncounterCancelled(status) {
    const normalized = String(status).trim().toLocaleLowerCase("vi");
    return normalized.includes("hủy") || normalized.includes("huỷ")
        || normalized.includes("đã xóa") || normalized.includes("đã xoá");
}

function canConfirmEncounter(item) {
    const status = value(item, "status", "Status");
    return Boolean(status) && !isEncounterComplete(status) && !isEncounterCancelled(status);
}

function isUnassignedEncounter(item) {
    const doctor = String(value(item, "doctor", "Doctor")).trim();
    return !doctor || doctor.localeCompare("Chưa phân công", "vi", { sensitivity: "base" }) === 0;
}

function isOwnedEncounter(item) {
    if (getCurrentRole() !== "Bác sĩ") return true;
    let currentUser = null;
    try { currentUser = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { /* Use empty identity. */ }
    const normalize = (name) => String(name || "").trim().replace(/^BS\.\s*/i, "");
    return normalize(value(item, "doctor", "Doctor")) === normalize(currentUser?.displayName || currentUser?.username);
}

function fillEncounterStatuses() {
    const select = document.querySelector("#encounterStatus");
    const previous = select.value;
    const statuses = [...new Set(encounters.map((item) => value(item, "status", "Status")).filter(Boolean))]
        .sort((left, right) => left.localeCompare(right, "vi"));
    select.replaceChildren(new Option("Tất cả trạng thái", ""), ...statuses.map((status) => new Option(status, status)));
    if (statuses.includes(previous)) select.value = previous;
}

function renderEncounters() {
    const keyword = document.querySelector("#encounterSearch").value.trim().toLocaleLowerCase("vi");
    const status = document.querySelector("#encounterStatus").value;
    const orderedEncounters = encounters.filter(isOwnedEncounter).slice().sort((left, right) => {
        if (getCurrentRole() === "Admin") {
            const unassignedDifference = Number(isUnassignedEncounter(right)) - Number(isUnassignedEncounter(left));
            if (unassignedDifference) return unassignedDifference;
        }
        return new Date(value(right, "examinedAt", "ExaminedAt")) - new Date(value(left, "examinedAt", "ExaminedAt"));
    });

    const rows = orderedEncounters
        .filter((item) => {
            const searchable = [
                value(item, "patientCode", "PatientCode"),
                value(item, "patientName", "PatientName"),
                value(item, "doctor", "Doctor"),
                value(item, "diagnosis", "Diagnosis"),
                value(item, "symptoms", "Symptoms")
            ].join(" ").toLocaleLowerCase("vi");
            return searchable.includes(keyword) && (!status || value(item, "status", "Status") === status);
        })
        .map((item) => {
            const examinedAt = new Date(value(item, "examinedAt", "ExaminedAt"));
            const timeText = Number.isNaN(examinedAt.getTime()) ? "—" : examinedAt.toLocaleString("vi-VN");
            return lazyRow([businessCode("LK", value(item, "id", "Id"), value(item, "code", "Code")),
                value(item, "patientCode", "PatientCode"), value(item, "patientName", "PatientName"), timeText,
                value(item, "doctor", "Doctor"), value(item, "diagnosis", "Diagnosis"), value(item, "status", "Status"), ""], () => {
            const row = document.createElement("tr");
            row.append(
                createCell(businessCode("LK", value(item, "id", "Id"), value(item, "code", "Code"))),
                createCell(value(item, "patientCode", "PatientCode")),
                createCell(value(item, "patientName", "PatientName"), { bold: true }),
                createCell(timeText),
                createCell(value(item, "doctor", "Doctor")),
                createCell(value(item, "diagnosis", "Diagnosis")),
                createCell("", { node: statusBadge(value(item, "status", "Status")) })
            );

            const actions = document.createElement("div");
            actions.className = "encounter-actions";
            if (canConfirmEncounter(item)) {
                const confirmButton = document.createElement("button");
                confirmButton.type = "button";
                confirmButton.className = "button button-success button-small";
                confirmButton.textContent = "Ghi triệu chứng";
                setActionButtonIcon(confirmButton, "confirm", "Xác nhận lượt khám");
                confirmButton.addEventListener("click", () => confirmEncounter(item, confirmButton));
                actions.append(confirmButton);
            }

            const detailsButton = document.createElement("button");
            detailsButton.type = "button";
            detailsButton.className = "button button-light button-small";
            detailsButton.textContent = "Xem chi tiết";
            setActionButtonIcon(detailsButton, "view", "Xem chi tiết lượt khám");
            detailsButton.addEventListener("click", () => showEncounter(item));
            actions.append(detailsButton);

            if (["Admin", "Bác sĩ"].includes(getCurrentRole())) {
                const editButton = document.createElement("button");
                editButton.type = "button";
                editButton.className = "button button-light button-small";
                editButton.textContent = "Sửa";
                editButton.addEventListener("click", () => void openAdminEncounterForm(item).catch((error) => showToast(error.message)));

                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.className = "button button-danger button-small";
                deleteButton.textContent = "Xóa";
                deleteButton.addEventListener("click", () => deleteEncounter(item, deleteButton));
                actions.append(editButton, deleteButton);
            }

            const cell = document.createElement("td");
            cell.append(actions);
            row.append(cell);
            return row;
            });
        });

    if (!rows.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 8;
        cell.className = "empty";
        cell.textContent = "Chưa có lượt khám khớp điều kiện tìm kiếm.";
        row.append(cell);
        rows.push(row);
    }

    fillTable(document.querySelector("#encountersTable"),
        ["Mã lần khám", "Mã bệnh nhân", "Bệnh nhân", "Thời gian", "Bác sĩ", "Chẩn đoán", "Trạng thái", ""], rows);
}

function renderConfirmedAppointments() {
    const opened = new Set(encounters.filter((item) => !isUnassignedEncounter(item))
        .map((item) => String(value(item, "appointmentId", "AppointmentId"))));
    // Chỉ lịch đã check-in (đang chờ khám) mới cần mở hồ sơ.
    const rows = confirmedAppointments
        .filter((appointment) => ["Đã check-in", "Đang khám"].includes(value(appointment, "status", "Status"))
            && !opened.has(String(value(appointment, "id", "Id"))))
        .map((appointment) => {
            const startAt = new Date(value(appointment, "startAt", "StartAt"));
            const texts = [
                value(appointment, "code", "Code") || value(appointment, "id", "Id"),
                value(appointment, "patientId", "PatientId"),
                value(appointment, "doctor", "Doctor") || "Chưa phân công",
                Number.isNaN(startAt.getTime()) ? "—" : startAt.toLocaleString("vi-VN"),
                value(appointment, "specialty", "Specialty") || "Khám tổng quát"
            ];
            return lazyRow([...texts, ""], () => {
                const row = document.createElement("tr");
                row.append(...texts.map((text) => createCell(text)), createCell(""));
                const action = document.createElement("button");
                action.type = "button";
                action.className = "button button-primary button-small";
                action.textContent = "Mở hồ sơ khám";
                action.addEventListener("click", () => openConfirmedAppointment(appointment, action));
                row.lastElementChild.append(action);
                return row;
            });
        });
    fillTable(document.querySelector("#pendingAppointmentsTable"),
        ["Mã lịch", "Mã bệnh nhân", "Bác sĩ", "Thời gian", "Chuyên khoa", "Thao tác"],
        rows.length ? rows : [Object.assign(document.createElement("tr"), { innerHTML: '<td class="empty" colspan="6">Không còn bệnh nhân chờ mở hồ sơ.</td>' })]);
}

async function openConfirmedAppointment(appointment, button) {
    button.disabled = true;
    try {
        const appointmentId = String(value(appointment, "id", "Id"));
        // GET chi tiết là thao tác nhận khám: backend khóa hồ sơ và gán bác sĩ đầu tiên mở.
        await requestApi(`/appointments/${encodeURIComponent(appointmentId)}`);
        await loadEncounters();
        renderConfirmedAppointments();
        const encounter = encounters.find((item) => String(value(item, "appointmentId", "AppointmentId")) === appointmentId);
        if (!encounter) throw new Error("Lễ tân chưa tạo lượt khám cho lịch này. Vui lòng liên hệ lễ tân check-in.");
        await showEncounter(encounter);
    } catch (error) {
        showToast(error.message || "Không thể mở hồ sơ khám.");
    } finally { button.disabled = false; }
}

async function loadConfirmedAppointments() {
    confirmedAppointments = await requestApi("/appointments") || [];
    renderConfirmedAppointments();
}

async function loadEncounters() {
    encounters = await requestApi("/encounters");
    fillEncounterStatuses();
    renderEncounters();
    if (confirmedAppointments.length) renderConfirmedAppointments();
}

async function getEncounter(item) {
    return requestApi(`/encounters/${encodeURIComponent(value(item, "id", "Id"))}`);
}

async function openAdminEncounterForm(item = null) {
    if (!["Admin", "Bác sĩ"].includes(getCurrentRole()) || (!item && getCurrentRole() !== "Admin")) return;
    const form = document.querySelector("#adminEncounterForm");
    const dialog = document.querySelector("#adminEncounterDialog");
    editingAdminEncounter = item ? await getEncounter(item) : null;
    form.reset();
    const data = editingAdminEncounter;
    document.querySelector("#adminEncounterTitle").textContent = data ? "Sửa lượt khám" : "Thêm lượt khám";
    form.elements.patientId.value = value(data, "patientCode", "PatientCode");
    form.elements.patientId.disabled = Boolean(data);
    form.elements.doctor.value = value(data, "doctor", "Doctor");
    form.elements.symptoms.value = value(data, "symptoms", "Symptoms");
    form.elements.diagnosis.value = value(data, "diagnosis", "Diagnosis");
    form.elements.pulse.value = value(data, "pulse", "Pulse");
    form.elements.bloodPressure.value = value(data, "bloodPressure", "BloodPressure");
    form.elements.temperature.value = value(data, "temperature", "Temperature");
    const status = value(data, "status", "Status") || "Đang khám";
    if (![...form.elements.status.options].some((option) => option.value === status))
        form.elements.status.add(new Option(status, status));
    form.elements.status.value = status;
    form.elements.advice.value = value(data, "advice", "Advice");
    if (!data) {
        try {
            const user = JSON.parse(localStorage.getItem("currentUser") || "null");
            form.elements.doctor.value = user?.displayName || user?.username || "";
        } catch { form.elements.doctor.value = ""; }
    }
    dialog.showModal();
}

async function saveAdminEncounter(event) {
    event.preventDefault();
    if (!["Admin", "Bác sĩ"].includes(getCurrentRole())) return;
    const form = event.currentTarget;
    const button = form.querySelector('[type="submit"]');
    const fields = new FormData(form);
    const pulse = fields.get("pulse");
    const temperature = fields.get("temperature");
    const request = {
        patientId: fields.get("patientId"),
        doctor: fields.get("doctor"),
        symptoms: fields.get("symptoms"),
        diagnosis: fields.get("diagnosis"),
        pulse: pulse === "" ? null : Number(pulse),
        bloodPressure: fields.get("bloodPressure"),
        temperature: temperature === "" ? null : Number(temperature),
        advice: fields.get("advice"),
        status: fields.get("status")
    };
    button.disabled = true;
    try {
        if (editingAdminEncounter) {
            await requestApi(`/encounters/${encodeURIComponent(value(editingAdminEncounter, "id", "Id"))}`, {
                method: "PUT", body: JSON.stringify(request)
            });
        } else {
            await requestApi("/encounters", { method: "POST", body: JSON.stringify(request) });
        }
        document.querySelector("#adminEncounterDialog").close();
        editingAdminEncounter = null;
        showToast("Đã lưu lượt khám.");
        await loadEncounters();
    } catch (error) {
        showToast(error.message);
    } finally {
        button.disabled = false;
    }
}

async function deleteEncounter(item, button) {
    if (getCurrentRole() !== "Admin") return;
    const id = value(item, "id", "Id");
    if (!await confirmBox(`Chuyển lượt khám ${businessCode("LK", id, value(item, "code", "Code"))} vào thùng rác? Có thể khôi phục trong 30 ngày.`)) return;
    button.disabled = true;
    try {
        await requestApi(`/encounters/${encodeURIComponent(id)}`, { method: "DELETE" });
        showToast("Đã chuyển lượt khám vào thùng rác.");
        await loadEncounters();
    } catch (error) {
        showToast(error.message);
    } finally {
        if (button.isConnected) button.disabled = false;
    }
}

async function renderEncounterDetails(data) {
    const patientId = value(data, "patientCode", "PatientCode");
    let patient = {};
    let clinicalTests = [];
    if (patientId) {
        const path = encodeURIComponent(patientId);
        // Tải song song; lỗi phần nào thì vẫn hiện phần còn lại.
        const [profile, tests] = await Promise.allSettled([
            requestApi(`/patients/${path}`), requestApi(`/benhnhan/${path}/canlamsang`)
        ]);
        if (profile.status === "fulfilled") patient = profile.value || {};
        if (tests.status === "fulfilled") clinicalTests = tests.value || [];
    }
    const details = {
        "Họ tên": value(patient, "name", "Name") || value(data, "patientName", "PatientName"),
        "Mã bệnh nhân": value(patient, "code", "Code") || patientId,
        "Ngày sinh": value(patient, "dateOfBirth", "DateOfBirth") ? new Date(value(patient, "dateOfBirth", "DateOfBirth")).toLocaleDateString("vi-VN") : "—",
        "Giới tính": value(patient, "gender", "Gender"),
        "Điện thoại": value(patient, "phone", "Phone"),
        "Email": value(patient, "email", "Email"),
        "Địa chỉ": value(patient, "address", "Address"),
        "Bác sĩ": value(data, "doctor", "Doctor"),
        "Triệu chứng": value(data, "symptoms", "Symptoms"),
        "Chẩn đoán": value(data, "diagnosis", "Diagnosis"),
        "Huyết áp": value(data, "bloodPressure", "BloodPressure"),
        "Lời dặn": value(data, "advice", "Advice"),
        "Trạng thái": value(data, "status", "Status"),
        "Tiền sử": value(patient, "history", "History") || value(data, "history", "History"),
        "Dị ứng": value(patient, "allergy", "Allergy") || value(data, "allergy", "Allergy"),
        "Mạch": value(data, "pulse", "Pulse"),
        "Nhiệt độ": value(data, "temperature", "Temperature")
    };
    const box = document.querySelector("#encounterDetails");
    box.replaceChildren();
    Object.entries(details).forEach(([label, text]) => {
        const node = document.createElement("div");
        const heading = document.createElement("b");
        heading.textContent = label;
        const content = document.createElement("span");
        content.textContent = text || "Chưa cập nhật";
        node.append(heading, content);
        box.append(node);
    });
    renderClinicalTests(clinicalTests);
}

function renderClinicalTests(tests) {
    const container = document.querySelector("#clinicalTestsDetails");
    if (!container) return;
    container.replaceChildren();
    if (!tests.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "Chưa có chỉ định cận lâm sàng.";
        container.append(empty);
        return;
    }
    tests.forEach((test) => {
        const item = document.createElement("article");
        item.className = "clinical-test-card";
        const title = document.createElement("b");
        title.textContent = value(test, "type", "Type") || "Cận lâm sàng";
        const order = document.createElement("span");
        order.textContent = `Chỉ định: ${value(test, "order", "Order") || "Chưa ghi nhận"}`;
        const result = document.createElement("span");
        result.textContent = `Kết quả: ${value(test, "result", "Result") || "Chưa có kết quả"}`;
        const status = document.createElement("small");
        status.textContent = `Trạng thái: ${value(test, "status", "Status") || "Chưa cập nhật"}`;
        item.append(title, order, result, status);
        container.append(item);
    });
}

async function showEncounter(item) {
    try {
        const data = await getEncounter(item);
        await renderEncounterDetails(data);

        const box = document.querySelector("#encounterDetails");
        if (canConfirmEncounter(data)) {
            const confirmButton = document.createElement("button");
            confirmButton.type = "button";
            confirmButton.className = "button button-success";
            confirmButton.textContent = "Ghi triệu chứng / kết quả khám";
            confirmButton.addEventListener("click", () => confirmEncounter(data, confirmButton));
            box.append(confirmButton);
        } else if (isEncounterComplete(value(data, "status", "Status"))) {
            const completedLabel = document.createElement("span");
            completedLabel.className = "encounter-completed-label";
            completedLabel.textContent = "Đã hoàn tất";
            box.append(completedLabel);
        }

        document.querySelector("#encounterDialog").showModal();
    } catch (error) {
        showToast(error.message);
    }
}

async function confirmEncounter(item, button) {
    if (button) button.disabled = true;
    try {
        const data = await getEncounter(item);
        if (!canConfirmEncounter(data)) {
            showToast("Lịch chưa được check-in hoặc đã có bác sĩ khác nhận.");
            await loadEncounters();
            return;
        }
        document.querySelector("#encounterDialog").close();
        const dialog = document.querySelector("#confirmEncounterDialog");
        const form = document.querySelector("#confirmEncounterForm");
        form.reset();
        confirmingEncounter = data;
        document.querySelector("#confirmEncounterSummary").textContent =
            `${value(data, "patientName", "PatientName")} · ${value(data, "patientCode", "PatientCode")} · ${value(data, "status", "Status")}`;
        form.elements.symptoms.value = value(data, "symptoms", "Symptoms");
        form.elements.diagnosis.value = value(data, "diagnosis", "Diagnosis");
        form.elements.history.value = value(data, "history", "History");
        form.elements.allergy.value = value(data, "allergy", "Allergy");
        form.elements.clinicalTestType.value = "";
        form.elements.clinicalTestOrder.value = "";
        form.elements.clinicalTestPrice.value = "0";
        form.elements.pulse.value = value(data, "pulse", "Pulse");
        form.elements.bloodPressure.value = value(data, "bloodPressure", "BloodPressure");
        form.elements.temperature.value = value(data, "temperature", "Temperature");
        form.elements.advice.value = value(data, "advice", "Advice");
        await renderExamPatientDetails(data);
        dialog.showModal();
    } catch (error) {
        showToast(error.message);
    } finally {
        if (button?.isConnected) button.disabled = false;
    }
}

async function renderExamPatientDetails(encounter) {
    const container = document.querySelector("#confirmEncounterPatientDetails");
    const patientId = value(encounter, "patientCode", "PatientCode");
    let patient = {};
    try { if (patientId) patient = await requestApi(`/patients/${encodeURIComponent(patientId)}`); }
    catch { /* Use the patient data already returned with the encounter. */ }
    const fields = [
        ["Họ và tên", value(patient, "name", "Name") || value(encounter, "patientName", "PatientName")],
        ["Mã bệnh nhân", value(patient, "code", "Code") || patientId],
        ["Ngày sinh", value(patient, "dateOfBirth", "DateOfBirth") ? new Date(value(patient, "dateOfBirth", "DateOfBirth")).toLocaleDateString("vi-VN") : "—"],
        ["Giới tính", value(patient, "gender", "Gender") || "—"],
        ["Điện thoại", value(patient, "phone", "Phone") || "—"],
        ["Email", value(patient, "email", "Email") || "—"],
        ["Địa chỉ", value(patient, "address", "Address") || "—"],
        ["Tiền sử", value(patient, "history", "History") || value(encounter, "history", "History") || "Chưa ghi nhận"],
        ["Dị ứng", value(patient, "allergy", "Allergy") || value(encounter, "allergy", "Allergy") || "Chưa ghi nhận"]
    ];
    container.replaceChildren();
    for (const [label, text] of fields) {
        const item = document.createElement("div");
        const heading = document.createElement("b");
        heading.textContent = label;
        const content = document.createElement("span");
        content.textContent = text || "—";
        item.append(heading, content);
        container.append(item);
    }
}

async function saveEncounterConfirmation(event) {
    event.preventDefault();
    if (!confirmingEncounter) return;
    const form = event.currentTarget;
    const submitButton = event.submitter || form.querySelector('[type="submit"]');
    const fields = new FormData(form);
    const pulse = fields.get("pulse");
    const temperature = fields.get("temperature");
    const prescribing = submitButton?.value === "Kê đơn";
    const completing = submitButton?.value === "Hoàn thành";
    if ((prescribing || completing) && !String(fields.get("diagnosis") || "").trim()) {
        showToast("Vui lòng ghi rõ kết luận/chẩn đoán trước khi kê đơn hoặc hoàn tất lượt khám.");
        form.elements.diagnosis.focus();
        return;
    }
    const clinicalTestType = String(fields.get("clinicalTestType") || "").trim();
    const clinicalTestOrder = String(fields.get("clinicalTestOrder") || "").trim();
    const clinicalTestPrice = Number(fields.get("clinicalTestPrice") || 0);
    if ((clinicalTestType || clinicalTestOrder) && (!clinicalTestType || !clinicalTestOrder || clinicalTestPrice < 0)) {
        showToast("Vui lòng nhập đủ loại, nội dung và chi phí cận lâm sàng.");
        return;
    }
    submitButton.disabled = true;
    try {
        await requestApi(`/encounters/${encodeURIComponent(value(confirmingEncounter, "id", "Id"))}`, {
            method: "PUT",
            body: JSON.stringify({
                patientId: value(confirmingEncounter, "patientCode", "PatientCode"),
                appointmentId: value(confirmingEncounter, "appointmentId", "AppointmentId") || null,
                symptoms: fields.get("symptoms"),
                diagnosis: fields.get("diagnosis"),
                pulse: pulse === "" ? null : Number(pulse),
                bloodPressure: fields.get("bloodPressure"),
                temperature: temperature === "" ? null : Number(temperature),
                advice: fields.get("advice"),
                status: completing ? "Hoàn thành" : "Đang khám",
                updatePatientProfile: fields.get("updatePatientProfile") === "on",
                history: fields.get("history"),
                allergy: fields.get("allergy")
            })
        });
        if (clinicalTestType || clinicalTestOrder) {
            await requestApi("/canlamsang", {
                method: "POST",
                body: JSON.stringify({
                    encounterId: value(confirmingEncounter, "id", "Id"),
                    patientId: value(confirmingEncounter, "patientCode", "PatientCode"),
                    type: clinicalTestType,
                    order: clinicalTestOrder,
                    price: clinicalTestPrice
                })
            });
        }
        const savedEncounter = confirmingEncounter;
        document.querySelector("#confirmEncounterDialog").close();
        if (prescribing) {
            const query = new URLSearchParams({
                encounterId: value(savedEncounter, "id", "Id"),
                patientId: value(savedEncounter, "patientCode", "PatientCode")
            });
            const appointmentId = value(savedEncounter, "appointmentId", "AppointmentId");
            if (appointmentId) query.set("appointmentId", appointmentId);
            confirmingEncounter = null;
            window.location.href = `don-thuoc.html?${query}`;
            return;
        }
        showToast(completing
            ? "Đã lưu kết quả khám và hoàn tất lượt khám."
            : "Đã lưu triệu chứng và thông tin khám. Lượt khám vẫn đang được xử lý.");
        confirmingEncounter = null;
        await loadEncounters();
    } catch (error) {
        showToast(error.message);
    } finally {
        submitButton.disabled = false;
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    try { await loadCurrentSession(); } catch { /* Keep the cached session when the API is unavailable. */ }
    mountPage("Hồ sơ khám bệnh", "encounters");
    document.querySelector("#encounterSearch").addEventListener("input", debounce(renderEncounters));
    document.querySelector("#encounterStatus").addEventListener("change", renderEncounters);
    document.querySelector(".dialog-close").addEventListener("click", () => document.querySelector("#encounterDialog").close());
    const adminEncounterDialog = document.querySelector("#adminEncounterDialog");
    const newEncounterButton = document.querySelector("#newEncounterButton");
    const pendingAppointmentsPanel = document.querySelector("#pendingAppointmentsPanel");
    const encounterListTitle = document.querySelector("#encounterListTitle");
    if (getCurrentRole() === "Admin") {
        pendingAppointmentsPanel.hidden = true;
        encounterListTitle.textContent = "Tất cả hồ sơ khám";
    }
    newEncounterButton.hidden = getCurrentRole() !== "Admin";
    newEncounterButton.addEventListener("click", () => void openAdminEncounterForm());
    document.querySelector("#adminEncounterForm").addEventListener("submit", saveAdminEncounter);
    document.querySelector("[data-close-admin-encounter]").addEventListener("click", () => adminEncounterDialog.close());
    document.querySelector("[data-cancel-admin-encounter]").addEventListener("click", () => adminEncounterDialog.close());
    adminEncounterDialog.addEventListener("close", () => { editingAdminEncounter = null; });
    const confirmDialog = document.querySelector("#confirmEncounterDialog");
    document.querySelector("[data-close-confirm]").addEventListener("click", () => confirmDialog.close());
    document.querySelector("[data-cancel-confirm]").addEventListener("click", () => confirmDialog.close());
    document.querySelector("#confirmEncounterForm").addEventListener("submit", saveEncounterConfirmation);
    confirmDialog.addEventListener("close", () => { confirmingEncounter = null; });

    try {
        await loadEncounters();
        await loadConfirmedAppointments();
    } catch (error) {
        showApiError(error);
        encounters = [];
        fillEncounterStatuses();
        renderEncounters();
    }

    const query = new URLSearchParams(location.search);
    const appointmentId = query.get("appointmentId");
    const patientId = query.get("patientId");
    if (appointmentId || patientId) {
        const patientVisits = encounters.filter((item) =>
            String(value(item, "patientCode", "PatientCode")) === String(patientId || ""));
        const linkedEncounter = (appointmentId
            ? encounters.find((item) => String(value(item, "appointmentId", "AppointmentId")) === String(appointmentId))
            : null) || patientVisits.find(canConfirmEncounter) || patientVisits[0];
        if (linkedEncounter) {
            if (canConfirmEncounter(linkedEncounter)) await confirmEncounter(linkedEncounter);
            else await showEncounter(linkedEncounter);
        } else {
            showToast("Chưa có lượt khám đang hoạt động cho bệnh nhân này. Lễ tân cần xác nhận lịch đăng ký trước.");
        }
    }
});
