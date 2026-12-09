document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Đơn thuốc điện tử", "prescriptions");
    try {
        await loadPrescriptionPage();
    } catch (error) {
        showApiError(error);
    }
});

async function loadPrescriptionPage() {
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
    document.querySelector("#newPrescription").addEventListener("click", openPrescriptionForm);
}

async function openPrescriptionForm() {
    const [patients, drugs] = await Promise.all([
        requestApi("/patients?page=1&pageSize=100"),
        requestApi("/drugs")
    ]);
    patients.items.sort((first, second) => first.id - second.id);

    const modal = document.querySelector("#prescriptionModalTemplate").content.firstElementChild.cloneNode(true);
    const patientSelect = modal.querySelector("[name=patientId]");
    patients.items.forEach((patient) => {
        const option = document.createElement("option");
        option.value = patient.id;
        option.textContent = `${patient.name} - ${patient.phone ?? ""}`;
        patientSelect.append(option);
    });
    document.body.append(modal);
    addPrescriptionRow(modal, drugs);
    modal.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => modal.remove()));
    modal.querySelector("#addDrug").addEventListener("click", () => addPrescriptionRow(modal, drugs));
    modal.addEventListener("click", (event) => {
        if (event.target.classList.contains("remove-drug")) event.target.closest(".prescription-row").remove();
    });
    modal.querySelector("#prescriptionForm").addEventListener("submit", (event) => savePrescription(event, modal));
}

function addPrescriptionRow(modal, drugs) {
    const row = document.querySelector("#prescriptionRowTemplate").content.firstElementChild.cloneNode(true);
    const drugSelect = row.querySelector("[name=drugId]");
    drugs.forEach((drug) => {
        const option = document.createElement("option");
        option.value = drug.id;
        option.textContent = `${drug.name} ${drug.strength ?? ""} (tồn: ${drug.stock})`;
        drugSelect.append(option);
    });
    modal.querySelector("#prescriptionItems").append(row);
}

async function savePrescription(event, modal) {
    event.preventDefault();
    const form = new FormData(event.target);
    const items = [...modal.querySelectorAll(".prescription-row")].map((row) => ({
        drugId: Number(row.querySelector("[name=drugId]").value),
        quantity: Number(row.querySelector("[name=quantity]").value),
        dosage: row.querySelector("[name=dosage]").value,
        route: row.querySelector("[name=route]").value,
        days: Number(row.querySelector("[name=days]").value)
    }));
    await requestApi("/prescriptions", {
        method: "POST",
        body: JSON.stringify({
            encounterId: Number(form.get("encounterId")),
            patientId: Number(form.get("patientId")),
            doctor: form.get("doctor"),
            diagnosis: form.get("diagnosis"),
            instructions: form.get("instructions"),
            items
        })
    });
    modal.remove();
    showToast("Đã lưu đơn thuốc vào SQL Server");
    await loadPrescriptionPage();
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
