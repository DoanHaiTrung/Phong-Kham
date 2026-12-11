document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Tổng quan hôm nay", "dashboard");
    const user = JSON.parse(localStorage.getItem("currentUser") || "null");
    const features = new Set(({ 
        "Admin": ["appointments", "patients", "prescriptions", "pharmacy"],
        "Lễ tân": ["appointments", "patients"],
        "Bác sĩ": ["appointments", "patients", "prescriptions"],
        "Dược sĩ": ["prescriptions", "pharmacy"],
        "Bệnh nhân": ["appointments"]
    })[user?.role] || []);
    const loadCount = async (feature, path, selector, countOf = (data) => data.length) => {
        if (!features.has(feature)) return;
        try {
            const data = await requestApi(path);
            document.querySelector(selector).textContent = countOf(data).toLocaleString("vi-VN");
        } catch (error) {
            if (error.message.includes("không được cấp quyền")) showApiError(error);
            document.querySelector(selector).textContent = "—";
        }
    };
    try {
        const appointments = features.has("appointments") ? await requestApi("/appointments") : [];
        const today = new Date().toDateString();
        document.querySelector("#appointmentCount").textContent = appointments.filter((item) => new Date(item.startAt).toDateString() === today).length.toLocaleString("vi-VN");
        const rows = appointments.map((item) => {
            const patient = document.createElement("div");
            patient.className = "patient";
            const avatar = document.createElement("span");
            avatar.className = "avatar";
            avatar.textContent = initials(item.patientName);
            const name = document.createElement("b");
            name.textContent = item.patientName;
            patient.append(avatar, name);
            const row = document.createElement("tr");
            row.append(
                createCell(null, { node: patient }),
                createCell(new Date(item.startAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })),
                createCell(item.doctor),
                createCell(null, { node: statusBadge(item.status) })
            );
            return row;
        });
        fillTable(document.querySelector("#dashboardAppointmentsTable"), ["Bệnh nhân", "Thời gian", "Bác sĩ", "Trạng thái"], rows);
    } catch (error) {
        showApiError(error);
    }
    await Promise.all([
        loadCount("patients", "/patients?page=1&pageSize=1", "#patientCount", (data) => data.totalItems ?? data.items?.length ?? 0),
        loadCount("prescriptions", "/prescriptions", "#prescriptionCount"),
        loadCount("pharmacy", "/drugs", "#drugCount")
    ]);
});
