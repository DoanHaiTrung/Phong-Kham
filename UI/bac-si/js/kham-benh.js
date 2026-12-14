let encounters = [];
let confirmingEncounter = null;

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
    const orderedEncounters = encounters.slice().sort((left, right) =>
        new Date(value(right, "examinedAt", "ExaminedAt")) - new Date(value(left, "examinedAt", "ExaminedAt")));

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
            const row = document.createElement("tr");
            const examinedAt = new Date(value(item, "examinedAt", "ExaminedAt"));
            row.append(
                createCell(businessCode("LK", value(item, "id", "Id"), value(item, "code", "Code"))),
                createCell(value(item, "patientCode", "PatientCode")),
                createCell(value(item, "patientName", "PatientName"), { bold: true }),
                createCell(Number.isNaN(examinedAt.getTime()) ? "—" : examinedAt.toLocaleString("vi-VN")),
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

            const cell = document.createElement("td");
            cell.append(actions);
            row.append(cell);
            return row;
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

async function loadEncounters() {
    encounters = await requestApi("/encounters");
    fillEncounterStatuses();
    renderEncounters();
}

async function getEncounter(item) {
    return requestApi(`/encounters/${encodeURIComponent(value(item, "id", "Id"))}`);
}

function renderEncounterDetails(data) {
    const details = {
        "Bệnh nhân": value(data, "patientName", "PatientName"),
        "Mã bệnh nhân": value(data, "patientCode", "PatientCode"),
        "Bác sĩ": value(data, "doctor", "Doctor"),
        "Triệu chứng": value(data, "symptoms", "Symptoms"),
        "Chẩn đoán": value(data, "diagnosis", "Diagnosis"),
        "Huyết áp": value(data, "bloodPressure", "BloodPressure"),
        "Lời dặn": value(data, "advice", "Advice"),
        "Trạng thái": value(data, "status", "Status"),
        "Tiền sử": value(data, "history", "History"),
        "Dị ứng": value(data, "allergy", "Allergy"),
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
}

async function showEncounter(item) {
    try {
        const data = await getEncounter(item);
        renderEncounterDetails(data);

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

        if (!isEncounterCancelled(value(data, "status", "Status"))) {
            const prescribeButton = document.createElement("button");
            prescribeButton.type = "button";
            prescribeButton.className = "button button-primary";
            prescribeButton.textContent = "Kê đơn thuốc";
            prescribeButton.addEventListener("click", () => {
                window.location.href = `don-thuoc.html?encounterId=${encodeURIComponent(value(data, "id", "Id"))}`;
            });
            box.append(prescribeButton);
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
            showToast("Lượt khám không còn ở trạng thái chờ xác nhận.");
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
        form.elements.pulse.value = value(data, "pulse", "Pulse");
        form.elements.bloodPressure.value = value(data, "bloodPressure", "BloodPressure");
        form.elements.temperature.value = value(data, "temperature", "Temperature");
        form.elements.advice.value = value(data, "advice", "Advice");
        dialog.showModal();
    } catch (error) {
        showToast(error.message);
    } finally {
        if (button?.isConnected) button.disabled = false;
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
    const completing = submitButton?.value === "Hoàn thành";
    if (completing && !String(fields.get("diagnosis") || "").trim()) {
        showToast("Vui lòng nhập chẩn đoán trước khi hoàn tất lượt khám.");
        form.elements.diagnosis.focus();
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
        document.querySelector("#confirmEncounterDialog").close();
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
    mountPage("Hồ sơ khám bệnh", "encounters");
    document.querySelector("#encounterSearch").addEventListener("input", renderEncounters);
    document.querySelector("#encounterStatus").addEventListener("change", renderEncounters);
    document.querySelector(".dialog-close").addEventListener("click", () => document.querySelector("#encounterDialog").close());
    const confirmDialog = document.querySelector("#confirmEncounterDialog");
    document.querySelector("[data-close-confirm]").addEventListener("click", () => confirmDialog.close());
    document.querySelector("[data-cancel-confirm]").addEventListener("click", () => confirmDialog.close());
    document.querySelector("#confirmEncounterForm").addEventListener("submit", saveEncounterConfirmation);
    confirmDialog.addEventListener("close", () => { confirmingEncounter = null; });

    try {
        await loadEncounters();
    } catch (error) {
        showApiError(error);
        encounters = [];
        fillEncounterStatuses();
        renderEncounters();
    }

    const createButton = document.createElement("button");
    createButton.type = "button";
    createButton.className = "button button-primary";
    createButton.textContent = "Tạo lượt khám";
    document.querySelector("#encounterSearch").parentElement.append(createButton);

    const createDialog = document.querySelector("#createEncounterDialog");
    const createForm = document.querySelector("#createEncounterForm");
    const patientSummary = document.querySelector("#createEncounterPatientSummary");
    let loadedPatientId = "";

    const loadPatientPreview = async () => {
        const requestedPatientId = createForm.elements.patientId.value.trim();
        if (!requestedPatientId) {
            patientSummary.textContent = "Nhập mã bệnh nhân rồi bấm Kiểm tra để xem đúng hồ sơ.";
            patientSummary.classList.remove("error");
            return false;
        }
        try {
            const patient = await requestApi("/patients/" + encodeURIComponent(requestedPatientId));
            const patientCode = value(patient, "id", "Id", "code", "Code");
            const priorVisits = await requestApi("/encounters?patientId=" + encodeURIComponent(patientCode));
            const priorSummary = priorVisits.length
                ? priorVisits.slice(0, 5).map((visit) =>
                    new Date(value(visit, "examinedAt", "ExaminedAt")).toLocaleDateString("vi-VN") + ": "
                    + (value(visit, "diagnosis", "Diagnosis") || "Chưa có chẩn đoán"))
                    .join(" · ")
                : "Chưa có lần khám trước.";
            patientSummary.textContent = value(patient, "name", "Name") + " (" + patientCode + ") · Tiền sử: "
                + (value(patient, "history", "History") || "Chưa ghi nhận") + " · Dị ứng: "
                + (value(patient, "allergy", "Allergy") || "Chưa ghi nhận") + " · Gần đây: " + priorSummary;
            patientSummary.classList.remove("error");
            createForm.elements.patientId.value = patientCode;
            loadedPatientId = patientCode;
            return true;
        } catch (error) {
            patientSummary.textContent = error.message || "Không tìm thấy hồ sơ bệnh nhân.";
            patientSummary.classList.add("error");
            loadedPatientId = "";
            return false;
        }
    };

    createButton.addEventListener("click", () => {
        createForm.reset();
        loadedPatientId = "";
        patientSummary.textContent = "Nhập mã bệnh nhân rồi bấm Kiểm tra để xem đúng hồ sơ.";
        patientSummary.classList.remove("error");
        createDialog.showModal();
    });
    document.querySelector("[data-close-create]").addEventListener("click", () => createDialog.close());
    document.querySelector("[data-cancel-create]").addEventListener("click", () => createDialog.close());
    document.querySelector("[data-load-patient]").addEventListener("click", loadPatientPreview);
    createForm.elements.patientId.addEventListener("input", () => { loadedPatientId = ""; });
    createForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submitButton = createForm.querySelector('[type="submit"]');
        if (loadedPatientId !== createForm.elements.patientId.value.trim() && !(await loadPatientPreview())) return;
        const fields = new FormData(createForm);
        submitButton.disabled = true;
        try {
            await requestApi("/encounters", {
                method: "POST",
                body: JSON.stringify({
                    patientId: loadedPatientId,
                    appointmentId: String(fields.get("appointmentId") || "").trim() || null,
                    symptoms: String(fields.get("symptoms") || "").trim(),
                    diagnosis: String(fields.get("diagnosis") || "").trim(),
                    status: "Đang khám"
                })
            });
            createDialog.close();
            showToast("Đã mở lượt khám. Hãy chọn lượt khám để nhập kết quả và xác nhận hoàn tất.");
            await loadEncounters();
        } catch (error) {
            showToast(error.message);
        } finally {
            submitButton.disabled = false;
        }
    });
});
