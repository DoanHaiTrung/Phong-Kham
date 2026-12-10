const encounterDemo = [
    { id: 1, patientCode: "BN000001", patientName: "Nguyễn Văn An", examinedAt: "2026-09-12T08:45:00", doctor: "BS. Nguyễn Minh", symptoms: "Đau họng, sốt nhẹ", diagnosis: "Viêm họng cấp", bloodPressure: "120/80", status: "Đã hoàn thành" },
    { id: 2, patientCode: "BN000002", patientName: "Trần Thị Bích", examinedAt: "2026-09-11T09:10:00", doctor: "BS. Trần Thu", symptoms: "Đau đầu, mệt mỏi", diagnosis: "Theo dõi huyết áp", bloodPressure: "130/85", status: "Đang khám" }
];

let encounters = [];

function encounterValue(item, ...keys) {
    return keys.map((key) => item[key]).find((value) => value !== undefined && value !== null) ?? "";
}

function renderEncounters() {
    const keyword = document.querySelector("#encounterSearch").value.trim().toLowerCase();
    const status = document.querySelector("#encounterStatus").value;
    const rows = encounters.filter((item) => {
        const searchable = [item.patientCode, item.patientName, item.doctor, item.diagnosis, item.symptoms].join(" ").toLowerCase();
        return searchable.includes(keyword) && (!status || encounterValue(item, "status", "Status") === status);
    }).map((item) => {
        const row = document.createElement("tr");
        row.append(
            createCell(businessCode("LK", encounterValue(item, "id", "Id"), encounterValue(item, "code", "Code") || null)),
            createCell(encounterValue(item, "patientCode", "PatientCode")),
            createCell(encounterValue(item, "patientName", "PatientName"), { bold: true }),
            createCell(new Date(encounterValue(item, "examinedAt", "ExaminedAt")).toLocaleString("vi-VN")),
            createCell(encounterValue(item, "doctor", "Doctor")),
            createCell(encounterValue(item, "diagnosis", "Diagnosis")),
            createCell("", { node: statusBadge(encounterValue(item, "status", "Status")) })
        );
        const actionCell = document.createElement("td");
        const button = document.createElement("button");
        button.className = "button button-light button-small";
        button.type = "button";
        button.textContent = "Xem chi tiết";
        button.addEventListener("click", () => showEncounter(item));
        actionCell.append(button);
        row.append(actionCell);
        return row;
    });
    fillTable(document.querySelector("#encountersTable"), ["Mã lần khám", "Mã bệnh nhân", "Bệnh nhân", "Thời gian", "Bác sĩ", "Chẩn đoán", "Trạng thái", ""], rows);
}

async function showEncounter(item) {
    try {
        item = await requestApi(`/encounters/${encodeURIComponent(encounterValue(item, "id", "Id"))}`);
    } catch (error) {
        showToast(error.message);
        return;
    }
    const details = document.querySelector("#encounterDetails");
    details.replaceChildren();
    [["Bệnh nhân", encounterValue(item, "patientName", "PatientName")], ["Mã bệnh nhân", encounterValue(item, "patientCode", "PatientCode")], ["Bác sĩ", encounterValue(item, "doctor", "Doctor")], ["Triệu chứng", encounterValue(item, "symptoms", "Symptoms")], ["Chẩn đoán", encounterValue(item, "diagnosis", "Diagnosis")], ["Huyết áp", encounterValue(item, "bloodPressure", "BloodPressure")], ["Lời dặn", encounterValue(item, "advice", "LoiDan")], ["Trạng thái", encounterValue(item, "status", "Status")]].forEach(([label, value]) => {
        const wrapper = document.createElement("div");
        const title = document.createElement("b");
        title.textContent = label;
        const text = document.createElement("span");
        text.textContent = value || "Chưa cập nhật";
        wrapper.append(title, text);
        details.append(wrapper);
    });
    document.querySelector("#encounterDialog").showModal();
}

document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Hồ sơ khám bệnh", "encounters");
    try { encounters = await requestApi("/encounters"); } catch { encounters = encounterDemo; }
    document.querySelector("#encounterSearch").addEventListener("input", renderEncounters);
    document.querySelector("#encounterStatus").addEventListener("change", renderEncounters);
    document.querySelector(".dialog-close").addEventListener("click", () => document.querySelector("#encounterDialog").close());
    renderEncounters();
});
