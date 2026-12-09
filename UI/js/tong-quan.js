document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Tổng quan hôm nay", "dashboard");
    try {
        const appointments = await requestApi("/appointments");
        document.querySelector("#appointmentCount").textContent = appointments.length;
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
});
