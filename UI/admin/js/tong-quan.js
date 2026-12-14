const dashboardRoles = {
    "Admin": ["appointments", "patients", "prescriptions", "pharmacy"],
    "Lễ tân": ["appointments", "patients"],
    "Bác sĩ": ["appointments", "patients", "prescriptions"],
    "Dược sĩ": ["prescriptions", "pharmacy"],
    "Bệnh nhân": ["appointments"]
};

const dashboardValue = (item, name) => item?.[name] ?? item?.[name[0].toUpperCase() + name.slice(1)] ?? "";
const dashboardItems = (data) => Array.isArray(data) ? data : data?.items ?? data?.Items ?? data?.data ?? data?.Data ?? [];
const dashboardCount = (data) => {
    if (typeof data === "number") return data;
    if (Array.isArray(data)) return data.length;
    return Number(data?.totalItems ?? data?.TotalItems ?? data?.totalCount ?? data?.TotalCount ?? data?.total ?? data?.Total ?? data?.items?.length ?? data?.Items?.length ?? 0);
};
const localDateKey = (value) => {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Tổng quan hôm nay", "dashboard");
    let user = null;
    try { user = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { /* use no role-specific data */ }
    const features = new Set(dashboardRoles[user?.role] || []);
    const isDoctor = user?.role === "Bác sĩ";
    if (!features.has("pharmacy")) {
        const drugCard = document.querySelector("#drugCount")?.closest(".card");
        if (drugCard) drugCard.style.display = "none";
    }
    const todayKey = localDateKey(new Date());
    const [year, month, day] = todayKey.split("-").map(Number);
    const dayStart = new Date(year, month - 1, day);
    const nextDayStart = new Date(year, month - 1, day + 1);
    const countRequests = [
        ...(!isDoctor ? [["patients", "/patients?page=1&pageSize=1", "#patientCount"]] : []),
        ["prescriptions", "/prescriptions/count", "#prescriptionCount"],
        ["pharmacy", "/drugs/count", "#drugCount"]
    ];
    if (isDoctor) {
        document.querySelector("#appointmentMetricLabel").textContent = "Lịch khám hôm nay";
        document.querySelector("#patientCountNote").textContent = "Bệnh nhân có lịch khám với bác sĩ";
    }
    let apiErrorShown = false;
    const reportApiError = (error) => {
        if (apiErrorShown) return;
        apiErrorShown = true;
        showApiError(error);
    };

    const tasks = [];
    if (features.has("appointments")) {
        const range = `from=${encodeURIComponent(dayStart.toISOString())}&to=${encodeURIComponent(nextDayStart.toISOString())}`;
        const appointmentsRequest = isDoctor
            ? requestApi(`/bac-si/lich-hen?${range}`)
            : requestApi(`/appointments?${range}`);
        tasks.push(appointmentsRequest.then((data) => {
            const appointments = dashboardItems(data);
            const now = new Date();
            const todayAppointments = appointments.filter((item) => localDateKey(dashboardValue(item, "startAt")) === todayKey);
            const todayCount = todayAppointments.length;
            document.querySelector("#appointmentCount").textContent = todayCount.toLocaleString("vi-VN");

            if (isDoctor) {
                const doctorPatients = new Set(appointments
                    .map((item) => dashboardValue(item, "patientId") || dashboardValue(item, "patientCode") || dashboardValue(item, "patientName"))
                    .filter(Boolean));
                document.querySelector("#patientCount").textContent = doctorPatients.size.toLocaleString("vi-VN");
            }

            const schedule = (isDoctor ? todayAppointments : appointments)
                .map((item) => ({ item, date: new Date(dashboardValue(item, "startAt")) }))
                .filter(({ date }) => !Number.isNaN(date.getTime()) && (isDoctor || date >= now))
                .sort((a, b) => a.date - b.date)
                .slice(0, 10);
            const rows = schedule.map(({ item, date }) => {
                const patient = document.createElement("div");
                patient.className = "patient";
                const avatar = document.createElement("span");
                avatar.className = "avatar";
                const patientName = dashboardValue(item, "patientName") || "Chưa có tên";
                avatar.textContent = initials(patientName);
                const name = document.createElement("b");
                name.textContent = patientName;
                patient.append(avatar, name);
                const row = document.createElement("tr");
                row.append(
                    createCell(null, { node: patient }),
                    createCell(date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })),
                    createCell(dashboardValue(item, "doctor") || "—"),
                    createCell(null, { node: statusBadge(dashboardValue(item, "status")) })
                );
                return row;
            });
            fillTable(document.querySelector("#dashboardAppointmentsTable"), ["Bệnh nhân", "Thời gian", "Bác sĩ", "Trạng thái"], rows);
        }).catch((error) => {
            document.querySelector("#appointmentCount").textContent = "—";
            reportApiError(error);
        }));
    }

    for (const [feature, path, selector] of countRequests) {
        if (!features.has(feature)) continue;
        tasks.push(requestApi(path).then((data) => {
            document.querySelector(selector).textContent = dashboardCount(data).toLocaleString("vi-VN");
        }).catch((error) => {
            document.querySelector(selector).textContent = "—";
            reportApiError(error);
        }));
    }
    await Promise.all(tasks);
});
