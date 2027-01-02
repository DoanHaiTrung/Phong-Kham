const dashboardRoles = {
    "Admin": ["appointments", "patients", "prescriptions", "pharmacy", "encounters", "invoices"],
    "Lễ tân": ["appointments", "patients", "invoices"],
    "Bác sĩ": ["appointments", "patients", "prescriptions", "encounters"],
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
    let user = null;
    try {
        user = typeof loadCurrentSession === "function"
            ? await loadCurrentSession()
            : JSON.parse(localStorage.getItem("currentUser") || "null");
    } catch { /* Use cached session to render the dashboard during a brief API outage. */
        try { user = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { user = null; }
    }
    const dashboardTitles = {
        "Admin": "Tổng quan hôm nay",
        "Lễ tân": "Tổng quan lễ tân",
        "Bác sĩ": "Tổng quan khám bệnh",
        "Dược sĩ": "Tổng quan nhà thuốc"
    };
    mountPage(dashboardTitles[user?.role] || "Tổng quan hôm nay", "dashboard");
    const features = new Set(dashboardRoles[user?.role] || []);
    const isDoctor = user?.role === "Bác sĩ";
    const isReceptionist = user?.role === "Lễ tân";
    const isPharmacist = user?.role === "Dược sĩ";
    if (!features.has("appointments")) document.querySelector("#appointmentCount")?.closest(".card")?.remove();
    if (!features.has("patients")) document.querySelector("#patientCount")?.closest(".card")?.remove();
    if (!features.has("prescriptions")) document.querySelector("#prescriptionCount")?.closest(".card")?.remove();
    if (!features.has("pharmacy")) {
        const drugCard = document.querySelector("#drugCount")?.closest(".card");
        if (drugCard) drugCard.style.display = "none";
    }
    if (!features.has("encounters")) document.querySelector("#encounterMetric")?.remove();
    if (!features.has("invoices")) document.querySelector("#invoiceMetric")?.remove();
    const todayKey = localDateKey(new Date());
    const [year, month, day] = todayKey.split("-").map(Number);
    const dayStart = new Date(year, month - 1, day);
    const nextDayStart = new Date(year, month - 1, day + 1);
    const countRequests = [
        ...(!isDoctor ? [["patients", "/patients", "#patientCount"]] : []),
        ...(!isPharmacist ? [["prescriptions", "/prescriptions/count", "#prescriptionCount"]] : []),
        ...(features.has("encounters") ? [["encounters", isDoctor ? "/encounters" : "/encounters", "#encounterCount"]] : []),
        ...(features.has("invoices") ? [["invoices", isReceptionist ? "/invoices/ready" : "/invoices", "#invoiceCount"]] : []),
        ["pharmacy", "/drugs/count", "#drugCount"]
    ];
    if (isDoctor) {
        document.querySelector("#appointmentMetricLabel").textContent = "Lượt khám hôm nay";
        document.querySelector("#patientCountNote").textContent = "Bệnh nhân có lịch khám với bác sĩ";
    }
    if (isReceptionist) {
        document.querySelector("#appointmentMetricLabel").textContent = "Lịch chờ check-in";
        document.querySelector("#appointmentCountNote").textContent = "Yêu cầu đang chờ lễ tân tiếp nhận";
        document.querySelector("#invoiceMetricLabel").textContent = "Hóa đơn chờ thu";
        document.querySelector("#invoiceCountNote").textContent = "Hồ sơ cần thu phí";
        document.querySelector("#dashboardQueueTitle").textContent = "Lịch khám chờ check-in";
        document.querySelector("#dashboardQueueNote").textContent = "Danh sách cần được lễ tân tiếp nhận";
    } else if (isPharmacist) {
        document.querySelector("#prescriptionCount").closest(".card").querySelector(".label").textContent = "Đơn thuốc chờ xử lý";
        document.querySelector("#prescriptionCountNote").textContent = "Đơn đang chờ dược sĩ xử lý";
        document.querySelector("#dashboardQueueTitle").textContent = "Đơn thuốc chờ xử lý";
        document.querySelector("#dashboardQueueNote").textContent = "Các đơn đang chờ dược sĩ tiếp nhận";
        document.querySelector("#dashboardQueueLink").href = "../../nguoi-dung/bacsi/pages/don-thuoc.html";
        document.querySelector("#dashboardQueueLink").textContent = "Mở danh sách đơn thuốc";
    }
    let apiErrorShown = false;
    const reportApiError = (error) => {
        if (apiErrorShown) return;
        apiErrorShown = true;
        showApiError(error);
    };

    const tasks = [];
    if (features.has("appointments")) {
        const appointmentsRequest = isDoctor
            ? requestApi("/appointments")
            : requestApi("/appointments");
        tasks.push(appointmentsRequest.then((data) => {
            const appointments = dashboardItems(data);
            const now = new Date();
            const todayAppointments = appointments.filter((item) => localDateKey(dashboardValue(item, "startAt")) === todayKey);
            const pendingAppointments = appointments.filter((item) => dashboardValue(item, "status") === "Đã đặt lịch");
            document.querySelector("#appointmentCount").textContent = (isReceptionist ? pendingAppointments.length : todayAppointments.length).toLocaleString("vi-VN");

            if (isDoctor) {
                const doctorPatients = new Set(appointments
                    .map((item) => dashboardValue(item, "patientId") || dashboardValue(item, "patientCode") || dashboardValue(item, "patientName"))
                    .filter(Boolean));
                document.querySelector("#patientCount").textContent = doctorPatients.size.toLocaleString("vi-VN");
            }

            const schedule = (isReceptionist ? pendingAppointments : isDoctor ? todayAppointments : appointments)
                .map((item) => ({ item, date: new Date(dashboardValue(item, "startAt")) }))
                .filter(({ date }) => !Number.isNaN(date.getTime()) && (isDoctor || isReceptionist || date >= now))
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
                    createCell(isReceptionist ? date.toLocaleString("vi-VN") : date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })),
                    createCell(isReceptionist ? dashboardValue(item, "specialty") || "—" : dashboardValue(item, "doctor") || "—"),
                    createCell(null, { node: statusBadge(dashboardValue(item, "status")) })
                );
                if (isReceptionist) {
                    const actions = document.createElement("div");
                    actions.className = "dashboard-queue-actions";
                    const viewButton = document.createElement("button");
                    viewButton.type = "button";
                    viewButton.className = "btn btn-outline btn-sm";
                    viewButton.textContent = "Xem lịch";
                    viewButton.addEventListener("click", () => showDetailModal(`Chi tiết lịch hẹn ${dashboardValue(item, "code") || dashboardValue(item, "id")}`, [
                        ["Mã bệnh nhân", dashboardValue(item, "patientCode") || dashboardValue(item, "patientId")],
                        ["Bệnh nhân", dashboardValue(item, "patientName")],
                        ["Điện thoại", dashboardValue(item, "patientPhone")],
                        ["Email", dashboardValue(item, "patientEmail")],
                        ["Thời gian", date.toLocaleString("vi-VN")],
                        ["Chuyên khoa", dashboardValue(item, "specialty")],
                        ["Bác sĩ", dashboardValue(item, "doctor") || "Chưa phân công"],
                        ["Lý do khám", dashboardValue(item, "reason")],
                        ["Trạng thái", dashboardValue(item, "status")]
                    ]));
                    const appointmentId = dashboardValue(item, "id");
                    const confirmButton = document.createElement("button");
                    confirmButton.type = "button";
                    confirmButton.className = "btn btn-success btn-sm";
                    confirmButton.textContent = "Đã tới";
                    confirmButton.addEventListener("click", () => updateReceptionAppointment(appointmentId, "checkin", confirmButton));
                    const rejectButton = document.createElement("button");
                    rejectButton.type = "button";
                    rejectButton.className = "btn btn-danger-outline btn-sm";
                    rejectButton.textContent = "Không tới";
                    rejectButton.addEventListener("click", async () => {
                        if (await confirmBox("Đánh dấu bệnh nhân không tới? Họ sẽ phải đặt lịch mới.")) updateReceptionAppointment(appointmentId, "khongtoi", rejectButton);
                    });
                    actions.append(viewButton, confirmButton, rejectButton);
                    row.append(createCell(null, { node: actions }));
                }
                return row;
            });
            if (!rows.length) {
                const row = document.createElement("tr");
                const cell = document.createElement("td");
                cell.colSpan = isReceptionist ? 5 : 4;
                cell.className = "empty";
                cell.textContent = isReceptionist ? "Không có lịch hẹn nào đang chờ check-in." : "Không có lịch hẹn sắp tới.";
                row.append(cell);
                rows.push(row);
            }
            fillTable(document.querySelector("#dashboardAppointmentsTable"), ["Bệnh nhân", "Thời gian", isReceptionist ? "Chuyên khoa" : "Bác sĩ", "Trạng thái", ...(isReceptionist ? ["Thao tác"] : [])], rows);
        }).catch((error) => {
            document.querySelector("#appointmentCount").textContent = "—";
            reportApiError(error);
        }));
    }

    if (isPharmacist) {
        tasks.push(requestApi("/prescriptions").then((data) => {
            const pending = dashboardItems(data).filter((item) =>
                dashboardValue(item, "status") === "Chờ cấp phát"
                && dashboardValue(item, "paymentStatus") !== "Đã thanh toán");
            document.querySelector("#prescriptionCount").textContent = pending.length.toLocaleString("vi-VN");
            const rows = pending.slice().sort((a, b) => new Date(dashboardValue(a, "prescribedAt")) - new Date(dashboardValue(b, "prescribedAt")))
                .slice(0, 10).map((item) => {
                    const row = document.createElement("tr");
                    row.append(createCell(dashboardValue(item, "patientName") || "Chưa có tên", { bold: true }),
                        createCell(dashboardValue(item, "prescribedAt") ? new Date(dashboardValue(item, "prescribedAt")).toLocaleString("vi-VN") : "—"),
                        createCell(dashboardValue(item, "doctor") || "—"),
                        createCell("", { node: statusBadge(dashboardValue(item, "status")) }));
                    return row;
                });
            if (!rows.length) {
                const row = document.createElement("tr");
                const cell = document.createElement("td");
                cell.colSpan = 4;
                cell.className = "empty";
                cell.textContent = "Không có đơn thuốc nào đang chờ xử lý.";
                row.append(cell);
                rows.push(row);
            }
            fillTable(document.querySelector("#dashboardAppointmentsTable"), ["Bệnh nhân", "Ngày kê", "Bác sĩ", "Trạng thái"], rows);
        }).catch((error) => {
            document.querySelector("#prescriptionCount").textContent = "—";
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

async function updateReceptionAppointment(id, action, button) {
    if (!id || button.disabled) return;
    button.disabled = true;
    try {
        await requestApi(`/lichhen/${encodeURIComponent(id)}/${action}`, { method: "POST" });
        showToast(action === "checkin" ? "Đã chuyển hồ sơ cho bác sĩ." : "Đã ghi nhận không tới.");
        window.location.reload();
    } catch (error) {
        button.disabled = false;
        showToast(error.message || "Không cập nhật được lịch hẹn.");
    }
}
