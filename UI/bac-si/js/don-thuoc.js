document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Đơn thuốc điện tử", "prescriptions");
    try {
        await loadPrescriptionPage();
        const encounterId = new URLSearchParams(location.search).get("encounterId");
        if (encounterId) await openPrescriptionForm(encounterId);
    } catch (error) {
        showApiError(error);
    }
});

async function loadPrescriptionPage() {
    const canManage = ["Bác sĩ", "Admin"].includes(getCurrentRole());
    const prescriptions = await requestApi("/prescriptions");
    const rows = prescriptions.map((item) => {
        const action = document.createElement("button");
        action.className = "btn light";
        action.dataset.detailId = item.id;
        action.textContent = "Xem chi tiết";
        const row = document.createElement("tr");
        row.append(
            createCell(businessCode("DT", item.id, item.code ?? item.maDonThuocCode, 6), { bold: true }),
            createCell(item.patientName),
            createCell(new Date(item.prescribedAt).toLocaleDateString("vi-VN")),
            createCell(item.doctor),
            createCell(item.diagnosis ?? "-"),
            createCell(null, { node: statusBadge(item.status) }),
            createCell(null, { node: action })
        );
        action.addEventListener("click", () => openPrescriptionDetail(item.id));
        return row;
    });
    fillTable(document.querySelector("#prescriptionsTable"), ["Mã đơn", "Bệnh nhân", "Ngày kê", "Bác sĩ", "Chẩn đoán", "Trạng thái", "Thao tác"], rows);
    setupSearch();
    const createButton = document.querySelector("#newPrescription");
    createButton.hidden = !canManage;
    createButton.onclick = () => openPrescriptionForm();
}

function getCurrentRole() {
    try { return JSON.parse(localStorage.getItem("currentUser") || "null")?.role ?? ""; }
    catch { return ""; }
}

async function openPrescriptionForm(selectedEncounterId = "", existingPrescription = null) {
    if (!["Bác sĩ", "Admin"].includes(getCurrentRole())) {
        showToast("Chỉ bác sĩ mới được kê hoặc sửa đơn thuốc.");
        return;
    }
    const [encounters, drugs] = await Promise.all([
        requestApi("/encounters"),
        requestApi("/drugs")
    ]);
    const usableEncounters = encounters.filter((item) => !["Đã hủy", "Đã huỷ", "Đã hủy bỏ"].includes(item.status ?? item.Status));
    if (usableEncounters.length === 0) {
        showToast("Chưa có lượt khám để kê đơn. Hãy mở lượt khám trước.");
        return;
    }

    const modal = document.querySelector("#prescriptionModalTemplate").content.firstElementChild.cloneNode(true);
    modal.querySelector(".panel-head h2").textContent = existingPrescription ? "Sửa đơn thuốc" : "Kê đơn thuốc mới";
    const encounterSelect = modal.querySelector("[name=encounterId]");
    const patientIdInput = modal.querySelector("[name=patientId]");
    const patientDisplay = modal.querySelector("[name=patientDisplay]");
    const diagnosisInput = modal.querySelector("[name=diagnosis]");
    const doctorInput = modal.querySelector("[name=doctor]");
    let currentUser = null;
    try { currentUser = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { currentUser = null; }
    doctorInput.value = currentUser?.displayName || currentUser?.username || "";

    usableEncounters.forEach((encounter) => {
        const id = encounter.id ?? encounter.Id;
        const option = document.createElement("option");
        option.value = id;
        option.textContent = `${new Date(encounter.examinedAt ?? encounter.ExaminedAt).toLocaleString("vi-VN")} — ${encounter.patientName ?? encounter.PatientName} (${encounter.patientCode ?? encounter.PatientCode}) — ${encounter.status ?? encounter.Status}`;
        option.dataset.patientId = encounter.patientCode ?? encounter.PatientCode;
        option.dataset.patientName = encounter.patientName ?? encounter.PatientName;
        option.dataset.diagnosis = encounter.diagnosis ?? encounter.Diagnosis ?? "";
        encounterSelect.append(option);
    });
    const selectEncounter = () => {
        const option = encounterSelect.selectedOptions[0];
        patientIdInput.value = option?.dataset.patientId ?? "";
        patientDisplay.value = option ? `${option.dataset.patientName} (${option.dataset.patientId})` : "";
        diagnosisInput.value = option?.dataset.diagnosis ?? "";
    };
    encounterSelect.addEventListener("change", selectEncounter);
    selectedEncounterId = existingPrescription?.encounterId ?? selectedEncounterId;
    if (selectedEncounterId && usableEncounters.some((item) => (item.id ?? item.Id) === selectedEncounterId))
        encounterSelect.value = selectedEncounterId;
    selectEncounter();
    if (existingPrescription) {
        encounterSelect.disabled = true;
        diagnosisInput.value = existingPrescription.diagnosis ?? "";
        modal.querySelector("[name=instructions]").value = existingPrescription.instructions ?? "";
    }

    document.body.append(modal);
    if (existingPrescription?.items?.length) existingPrescription.items.forEach((item) => addPrescriptionRow(modal, drugs, item));
    else addPrescriptionRow(modal, drugs);
    modal.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => modal.remove()));
    modal.querySelector("#addDrug").addEventListener("click", () => addPrescriptionRow(modal, drugs));
    modal.addEventListener("click", (event) => {
        if (event.target.classList.contains("remove-drug")) event.target.closest(".prescription-row").remove();
    });
    modal.querySelector("#prescriptionForm").addEventListener("submit", (event) => savePrescription(event, modal, existingPrescription));
}

function addPrescriptionRow(modal, drugs, existingItem = null) {
    const row = document.querySelector("#prescriptionRowTemplate").content.firstElementChild.cloneNode(true);
    const drugSelect = row.querySelector("[name=drugId]");
    drugs.forEach((drug) => {
        const option = document.createElement("option");
        option.value = drug.id;
        option.textContent = `${drug.name} ${drug.strength ?? ""} (tồn: ${drug.stock})`;
        drugSelect.append(option);
    });
    if (existingItem) {
        drugSelect.value = existingItem.drugId;
        row.querySelector("[name=quantity]").value = existingItem.quantity;
        row.querySelector("[name=dosage]").value = existingItem.dosage;
        row.querySelector("[name=route]").value = existingItem.route;
        row.querySelector("[name=days]").value = existingItem.days;
    }
    modal.querySelector("#prescriptionItems").append(row);
}

async function savePrescription(event, modal, existingPrescription = null) {
    event.preventDefault();
    const form = new FormData(event.target);
    const items = [...modal.querySelectorAll(".prescription-row")].map((row) => ({
        drugId: row.querySelector("[name=drugId]").value,
        quantity: Number(row.querySelector("[name=quantity]").value),
        dosage: row.querySelector("[name=dosage]").value,
        route: row.querySelector("[name=route]").value,
        days: Number(row.querySelector("[name=days]").value)
    }));
    if (!form.get("encounterId") || !form.get("patientId") || items.length === 0) {
        showToast("Chọn lượt khám và thêm ít nhất một thuốc.");
        return;
    }
    try {
        await requestApi(existingPrescription ? `/prescriptions/${encodeURIComponent(existingPrescription.id)}` : "/prescriptions", {
            method: existingPrescription ? "PUT" : "POST",
            body: JSON.stringify({
                encounterId: existingPrescription?.encounterId ?? form.get("encounterId"),
                patientId: form.get("patientId"),
                diagnosis: form.get("diagnosis"),
                instructions: form.get("instructions"),
                items
            })
        });
        modal.remove();
        showToast("Đã lưu đơn thuốc.");
        await loadPrescriptionPage();
    } catch (error) {
        showToast(error.message);
    }
}

async function openPrescriptionDetail(id) {
    const prescription = await requestApi(`/prescriptions/${id}`);
    const modal = document.querySelector("#detailModalTemplate").content.firstElementChild.cloneNode(true);
    modal.querySelector("[data-detail-title]").textContent = `Chi tiết đơn thuốc ${businessCode("DT", id, prescription.code ?? prescription.maDonThuocCode, 6)}`;
    modal.querySelector("[data-patient]").textContent = prescription.patientName;
    modal.querySelector("[data-birth]").textContent = prescription.patientDateOfBirth ?? "";
    modal.querySelector("[data-gender]").textContent = prescription.patientGender ?? "";
    modal.querySelector("[data-diagnosis]").textContent = prescription.diagnosis ?? "-";
    modal.querySelector("[data-doctor]").textContent = prescription.doctor;
    modal.querySelector("[data-instructions]").textContent = prescription.instructions ?? "-";
    fillTable(modal.querySelector("[data-detail-table]"), ["STT", "Tên thuốc", "ĐVT", "SL", "Liều dùng", "Đường dùng", "Số ngày"], prescription.items.map((item, index) => {
        const row = document.createElement("tr");
        row.append(
            createCell(index + 1),
            createCell(`${item.drugName} ${item.strength ?? ""}`),
            createCell(item.unit),
            createCell(item.quantity),
            createCell(item.dosage),
            createCell(item.route),
            createCell(item.days)
        );
        return row;
    }));
    document.body.append(modal);
    modal.querySelector("[data-close]").addEventListener("click", () => modal.remove());
    modal.querySelector("#printPrescription").addEventListener("click", () => printPrescription(prescription));
    const canManage = ["Bác sĩ", "Admin"].includes(getCurrentRole());
    const isPending = ["Chờ thanh toán", "Chờ cấp phát"].includes(prescription.status);
    if (canManage && isPending) {
        const actions = modal.querySelector(".actions");
        const editButton = document.createElement("button");
        editButton.type = "button"; editButton.className = "btn secondary"; editButton.textContent = "Sửa đơn";
        editButton.addEventListener("click", async () => {
            modal.remove();
            await openPrescriptionForm(prescription.encounterId, prescription);
        });
        const deleteButton = document.createElement("button");
        deleteButton.type = "button"; deleteButton.className = "btn danger"; deleteButton.textContent = "Xóa đơn";
        deleteButton.addEventListener("click", async () => {
            if (!window.confirm("Xác nhận xóa đơn thuốc này?")) return;
            try {
                await requestApi(`/prescriptions/${encodeURIComponent(prescription.id)}`, { method: "DELETE" });
                modal.remove();
                showToast("Đã xóa đơn thuốc.");
                await loadPrescriptionPage();
            } catch (error) { showToast(error.message); }
        });
        actions.prepend(editButton, deleteButton);
    }
}

function printPrescription(prescription) {
    const printWindow = window.open("", "_blank", "width=900,height=900");
    if (!printWindow) return;
    const documentElement = printWindow.document.documentElement;
    documentElement.lang = "vi";
    const meta = document.createElement("meta");
    meta.charset = "utf-8";
    const title = document.createElement("title");
    title.textContent = "Đơn thuốc BM-03";
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = new URL("../css/don-thuoc.css", window.location.href).href;
    printWindow.document.head.append(meta, title, stylesheet);

    const printDocument = document.querySelector("#printTemplate").content.cloneNode(true);
    printDocument.querySelector("[data-print-patient]").textContent = prescription.patientName;
    printDocument.querySelector("[data-print-birth]").textContent = prescription.patientDateOfBirth ?? "........";
    printDocument.querySelector("[data-print-gender]").textContent = prescription.patientGender ?? "........";
    printDocument.querySelector("[data-print-phone]").textContent = prescription.patientPhone ?? "........";
    printDocument.querySelector("[data-print-diagnosis]").textContent = prescription.diagnosis ?? "................................";
    printDocument.querySelector("[data-print-instructions]").textContent = prescription.instructions ?? "................................";
    printDocument.querySelector("[data-print-doctor]").textContent = prescription.doctor;
    fillTable(printDocument.querySelector("[data-print-table]"), ["STT", "Tên thuốc, hàm lượng", "ĐVT", "Số lượng", "Liều dùng", "Đường dùng", "Số ngày"], prescription.items.map((item, index) => {
        const row = document.createElement("tr");
        row.append(
            createCell(index + 1),
            createCell(`${item.drugName} ${item.strength ?? ""}`),
            createCell(item.unit),
            createCell(item.quantity),
            createCell(item.dosage),
            createCell(item.route),
            createCell(item.days)
        );
        return row;
    }));
    printWindow.document.body.append(printDocument);
    printWindow.addEventListener("load", () => printWindow.print());
}
