let encounters = [];
const value = (item, ...keys) => keys.map((key) => item[key]).find((item) => item !== undefined && item !== null) ?? "";
function renderEncounters() {
    const keyword = document.querySelector("#encounterSearch").value.trim().toLowerCase();
    const status = document.querySelector("#encounterStatus").value;
    const rows = encounters.filter((item) => [value(item,"patientCode","PatientCode"),value(item,"patientName","PatientName"),value(item,"doctor","Doctor"),value(item,"diagnosis","Diagnosis"),value(item,"symptoms","Symptoms")].join(" ").toLowerCase().includes(keyword) && (!status || value(item,"status","Status") === status)).map((item) => {
        const row = document.createElement("tr"); row.append(createCell(businessCode("LK",value(item,"id","Id"),value(item,"code","Code"))),createCell(value(item,"patientCode","PatientCode")),createCell(value(item,"patientName","PatientName"),{bold:true}),createCell(new Date(value(item,"examinedAt","ExaminedAt")).toLocaleString("vi-VN")),createCell(value(item,"doctor","Doctor")),createCell(value(item,"diagnosis","Diagnosis")),createCell("",{node:statusBadge(value(item,"status","Status"))}));
        const action = document.createElement("button"); action.className="button button-light button-small"; action.type="button"; action.textContent="Xem chi tiết"; action.addEventListener("click",()=>showEncounter(item)); const cell=document.createElement("td"); cell.append(action); row.append(cell); return row;
    });
    fillTable(document.querySelector("#encountersTable"),["Mã lần khám","Mã bệnh nhân","Bệnh nhân","Thời gian","Bác sĩ","Chẩn đoán","Trạng thái",""],rows);
}
async function showEncounter(item) { try { const data=await requestApi(`/encounters/${encodeURIComponent(value(item,"id","Id"))}`); const details={"Bệnh nhân":value(data,"patientName","PatientName"),"Mã bệnh nhân":value(data,"patientCode","PatientCode"),"Bác sĩ":value(data,"doctor","Doctor"),"Triệu chứng":value(data,"symptoms","Symptoms"),"Chẩn đoán":value(data,"diagnosis","Diagnosis"),"Huyết áp":value(data,"bloodPressure","BloodPressure"),"Lời dặn":value(data,"advice","Advice"),"Trạng thái":value(data,"status","Status")}; details["Tiền sử"] = value(data,"history","History"); details["Dị ứng"] = value(data,"allergy","Allergy"); details["Mạch"] = value(data,"pulse","Pulse"); details["Nhiệt độ"] = value(data,"temperature","Temperature"); const box=document.querySelector("#encounterDetails"); box.replaceChildren(); Object.entries(details).forEach(([label,text])=>{const node=document.createElement("div");const b=document.createElement("b");b.textContent=label;const span=document.createElement("span");span.textContent=text||"Chưa cập nhật";node.append(b,span);box.append(node);});const completeButton = document.createElement("button"); completeButton.type = "button"; completeButton.className = "button button-primary"; const isComplete = ["Hoàn thành", "Đã hoàn thành"].includes(value(data,"status","Status")); completeButton.textContent = isComplete ? "Đã hoàn tất" : "Xác nhận hồ sơ & hoàn tất khám"; completeButton.disabled = isComplete;
        completeButton.addEventListener("click", async () => {
            if (!window.confirm(`Xác nhận đã đối chiếu đúng bệnh nhân ${value(data,"patientName","PatientName")} (${value(data,"patientCode","PatientCode")})?`)) return;
            const history = window.prompt("Tiền sử bệnh (để trống nếu không có):", value(data,"history","History")); if (history === null) return;
            const allergy = window.prompt("Dị ứng (để trống nếu không có):", value(data,"allergy","Allergy")); if (allergy === null) return;
            const symptoms = window.prompt("Triệu chứng:", value(data,"symptoms","Symptoms")); if (symptoms === null) return;
            const diagnosis = window.prompt("Chẩn đoán:", value(data,"diagnosis","Diagnosis")); if (diagnosis === null) return;
            const pulseText = window.prompt("Mạch (lần/phút):", value(data,"pulse","Pulse")); if (pulseText === null) return;
            const bloodPressure = window.prompt("Huyết áp:", value(data,"bloodPressure","BloodPressure")); if (bloodPressure === null) return;
            const temperatureText = window.prompt("Nhiệt độ (°C):", value(data,"temperature","Temperature")); if (temperatureText === null) return;
            const advice = window.prompt("Lời dặn:", value(data,"advice","Advice")); if (advice === null) return;
            const payload = { patientId: value(data,"patientCode","PatientCode"), appointmentId: value(data,"appointmentId","AppointmentId") || null, symptoms, diagnosis, pulse: pulseText ? Number(pulseText) : null, bloodPressure, temperature: temperatureText ? Number(temperatureText) : null, advice, status: "Hoàn thành", updatePatientProfile: true, history, allergy };
            try { await requestApi(`/encounters/${encodeURIComponent(value(data,"id","Id"))}`, { method: "PUT", body: JSON.stringify(payload) }); showToast("Đã lưu kết quả khám và cập nhật hồ sơ bệnh nhân."); document.querySelector("#encounterDialog").close(); encounters = await requestApi("/encounters"); renderEncounters(); }
            catch (error) { showToast(error.message); }
        }); const prescribeButton = document.createElement("button"); prescribeButton.type = "button"; prescribeButton.className = "button button-light"; prescribeButton.textContent = "Kê đơn thuốc"; prescribeButton.addEventListener("click", () => { window.location.href = `don-thuoc.html?encounterId=${encodeURIComponent(value(data,"id","Id"))}`; }); box.append(prescribeButton, completeButton); document.querySelector("#encounterDialog").showModal(); } catch(error){showToast(error.message);} }
document.addEventListener("DOMContentLoaded",async()=>{mountPage("Hồ sơ khám bệnh","encounters");try{encounters=await requestApi("/encounters");}catch(error){showApiError(error);}document.querySelector("#encounterSearch").addEventListener("input",renderEncounters);document.querySelector("#encounterStatus").addEventListener("change",renderEncounters);document.querySelector(".dialog-close").addEventListener("click",()=>document.querySelector("#encounterDialog").close());renderEncounters();
const createButton = document.createElement("button"); createButton.type = "button"; createButton.className = "button button-primary"; createButton.textContent = "Tạo lượt khám"; document.querySelector("#encounterSearch").parentElement.append(createButton);
createButton.addEventListener("click", async () => {
    const patientId = window.prompt("Nhập mã hồ sơ bệnh nhân đã đăng ký (ví dụ BN000001):"); if (!patientId?.trim()) return;
    try {
        const patient = await requestApi(`/patients/${encodeURIComponent(patientId.trim())}`);
        const patientName = value(patient,"name","Name"), patientCode = value(patient,"id","Id","code","Code");
        const priorVisits = await requestApi(`/encounters?patientId=${encodeURIComponent(patientCode)}`);
        const priorSummary = priorVisits.length ? priorVisits.slice(0, 5).map((visit) => `${new Date(value(visit,"examinedAt","ExaminedAt")).toLocaleDateString("vi-VN")}: ${value(visit,"diagnosis","Diagnosis") || "Chưa có chẩn đoán"}`).join("\n") : "Chưa có lần khám trước.";
        const confirmed = window.confirm(`Xác nhận đúng bệnh nhân?\n${patientName} (${patientCode})\nTiền sử: ${value(patient,"history","History") || "Chưa ghi nhận"}\nDị ứng: ${value(patient,"allergy","Allergy") || "Chưa ghi nhận"}\n\nLịch sử khám gần đây:\n${priorSummary}`);
        if (!confirmed) return;
        const appointmentId = window.prompt("Mã lịch hẹn (bỏ trống nếu khám không theo lịch):", ""); if (appointmentId === null) return; const symptoms = window.prompt("Triệu chứng hiện tại:", ""); if (symptoms === null) return;
        await requestApi("/encounters", { method: "POST", body: JSON.stringify({ patientId: patientCode, appointmentId: appointmentId.trim() || null, symptoms, status: "Đang khám" }) });
        showToast("Đã mở lượt khám. Hãy chọn lượt khám để nhập kết quả và xác nhận hoàn tất."); encounters = await requestApi("/encounters"); renderEncounters();
    } catch (error) { showToast(error.message); }
});});
