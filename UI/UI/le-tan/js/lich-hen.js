let appointmentItems = [];
let doctorView = false;
let appointmentListPath = "/appointments";
const appointmentValue = (item, lower, upper) => item[lower] ?? item[upper] ?? "";

function renderAppointments() {
    const query = document.querySelector("#appointmentSearch").value.trim().toLocaleLowerCase("vi");
    const selectedStatus = document.querySelector("#appointmentStatusFilter").value;
    const filtered = appointmentItems.filter((item) => {
        const status = appointmentValue(item, "status", "Status");
        const text = [appointmentValue(item, "patientCode", "PatientCode"), appointmentValue(item, "patientName", "PatientName"),
            appointmentValue(item, "doctor", "Doctor"), appointmentValue(item, "specialty", "Specialty")].join(" ").toLocaleLowerCase("vi");
        return (!selectedStatus || status === selectedStatus) && text.includes(query);
    });
    const rows = filtered.map((item) => {
        const actions = document.createElement("div");
        actions.className = "appointment-actions";
        if (doctorView && appointmentValue(item, "status", "Status") === "Chờ xác nhận") {
            const confirmButton = document.createElement("button");
            confirmButton.type = "button";
            confirmButton.className = "btn btn-success btn-sm";
            confirmButton.textContent = "Xác nhận lịch";
            setActionButtonIcon(confirmButton, "confirm", "Xác nhận lịch");
            confirmButton.addEventListener("click", () => handleDoctorDecision(item, "xac-nhan", confirmButton));

            const rejectButton = document.createElement("button");
            rejectButton.type = "button";
            rejectButton.className = "btn btn-danger-outline btn-sm";
            rejectButton.textContent = "Từ chối & phân lại";
            setActionButtonIcon(rejectButton, "close", "Từ chối và phân lại lịch");
            rejectButton.addEventListener("click", () => handleDoctorDecision(item, "tu-choi", rejectButton));
            actions.append(confirmButton, rejectButton);
        }

        const detailsButton = document.createElement("button");
        detailsButton.type = "button";
        detailsButton.className = "btn btn-outline btn-sm";
        detailsButton.textContent = "Xem chi tiết";
        setActionButtonIcon(detailsButton, "view", "Xem chi tiết");
        detailsButton.addEventListener("click", async () => {
            try { showAppointmentDetail(await requestApi(`/appointments/${encodeURIComponent(appointmentValue(item, "id", "Id"))}`)); }
            catch (error) { showToast(error.message); }
        });
        actions.append(detailsButton);
        const row = document.createElement("tr");
        row.append(
            createCell(businessCode("LH", appointmentValue(item, "id", "Id"), appointmentValue(item, "code", "Code")), { bold: true }),
            createCell(appointmentValue(item, "patientName", "PatientName")),
            createCell(new Date(appointmentValue(item, "startAt", "StartAt")).toLocaleString("vi-VN")),
            createCell(appointmentValue(item, "specialty", "Specialty")),
            createCell(appointmentValue(item, "doctor", "Doctor")),
            createCell("", { node: statusBadge(appointmentValue(item, "status", "Status")) }),
            createCell("", { node: actions })
        );
        return row;
    });
    fillTable(document.querySelector("#appointmentsTable"), ["Mã lịch", "Bệnh nhân", "Thời gian", "Chuyên khoa", "Bác sĩ", "Trạng thái", "Thao tác"], rows);
}

async function handleDoctorDecision(item, decision, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!id) return;
    let reason = "";
    if (decision === "tu-choi") {
        const confirmed = window.confirm("Từ chối lịch này? Hệ thống sẽ tự phân sang bác sĩ còn lịch phù hợp.");
        if (!confirmed) return;
        const enteredReason = window.prompt("Lý do từ chối (không bắt buộc):", "");
        if (enteredReason === null) return;
        reason = enteredReason.trim().slice(0, 500);
    }

    button.disabled = true;
    try {
        const query = reason ? `?reason=${encodeURIComponent(reason)}` : "";
        const response = await requestApi(`/bac-si/lich-hen/${encodeURIComponent(id)}/${decision}${query}`, { method: "POST" });
        showToast(decision === "xac-nhan" ? "Đã xác nhận lịch hẹn." : response?.message || "Đã phân công lại lịch hẹn.");
        appointmentItems = await requestApi(appointmentListPath);
        fillAppointmentStatuses();
        renderAppointments();
    } catch (error) {
        showToast(error.message || "Không thể cập nhật lịch hẹn.");
    } finally {
        if (button.isConnected) button.disabled = false;
    }
}

function fillAppointmentStatuses() {
    const select = document.querySelector("#appointmentStatusFilter");
    const options = [...new Set(appointmentItems.map((item) => appointmentValue(item, "status", "Status")).filter(Boolean))]
        .sort((left, right) => left.localeCompare(right, "vi"));
    select.replaceChildren(new Option("Tất cả trạng thái", ""), ...options.map((status) => new Option(status, status)));
}

function showAppointmentDetail(item) {
    const value = (lower, upper) => appointmentValue(item, lower, upper);
    showDetailModal(`Chi tiết lịch hẹn ${businessCode("LH", value("id", "Id"), value("code", "Code"))}`, [
        ["Mã bệnh nhân", value("patientCode", "PatientCode") || value("patientId", "PatientId")],
        ["Bệnh nhân", value("patientName", "PatientName")], ["Số điện thoại", value("patientPhone", "PatientPhone")],
        ["Email", value("patientEmail", "PatientEmail")], ["Thời gian hẹn", new Date(value("startAt", "StartAt")).toLocaleString("vi-VN")],
        ["Chuyên khoa", value("specialty", "Specialty")], ["Bác sĩ", value("doctor", "Doctor")],
        ["Lý do khám", value("reason", "Reason")], ["Trạng thái", value("status", "Status")]
    ]);
}

document.addEventListener("DOMContentLoaded", async () => {
    const query = new URLSearchParams(location.search);
    const mine = query.get("view") === "mine";
    const patientId = query.get("patientId");
    let currentUser = null;
    try { currentUser = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { currentUser = null; }
    try {
        const session = await requestApi("/auth/me");
        currentUser = session;
        localStorage.setItem("currentUser", JSON.stringify(session));
    } catch { /* Keep the cached session if the profile endpoint is temporarily unavailable. */ }
    const currentRole = String(currentUser?.role ?? currentUser?.Role ?? "").trim();
    doctorView = currentRole === "Bác sĩ" && !mine;
    mountPage(mine ? "Lịch hẹn của tôi" : doctorView ? "Lịch hẹn được phân công" : "Quản lý lịch hẹn", "appointments");
    const permissions = currentUser?.permissions ?? currentUser?.Permissions;
    const appointmentPermission = Array.isArray(permissions)
        ? permissions.find((item) => (item.feature ?? item.Feature) === "Lịch hẹn")
        : null;
    const accountCanCreate = appointmentPermission?.canCreate ?? appointmentPermission?.CanCreate ?? permissions == null;
    const canManageAppointments = (currentRole === "Admin" || (currentRole === "Lễ tân" && accountCanCreate)) && !mine;
    document.querySelector("#appointmentCreateButton").hidden = !canManageAppointments;
    const exportButton = document.querySelector("#exportAppointmentsButton");
    exportButton.hidden = !canManageAppointments;
    exportButton.addEventListener("click", async () => {
        const params = new URLSearchParams();
        const keyword = document.querySelector("#appointmentSearch").value.trim();
        const status = document.querySelector("#appointmentStatusFilter").value;
        if (keyword) params.set("keyword", keyword);
        if (status) params.set("status", status);
        try { await downloadApiFile(`/appointments/export.xlsx?${params}`, `lich-hen-${new Date().toISOString().slice(0, 10)}.xlsx`); }
        catch (error) { showToast(error.message); }
    });
    document.querySelector("#appointmentSearch").addEventListener("input", renderAppointments);
    document.querySelector("#appointmentStatusFilter").addEventListener("change", renderAppointments);
    const bookingModal = document.querySelector("#createAppointmentModal");
    const bookingForm = document.querySelector("#createAppointmentForm");
    document.querySelector("#appointmentCreateButton").addEventListener("click", () => {
        const startAt = bookingForm.elements.startAt;
        const soon = new Date(Date.now() + 60 * 60 * 1000);
        soon.setMinutes(Math.ceil(soon.getMinutes() / 30) * 30, 0, 0);
        startAt.min = new Date(soon.getTime() - soon.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        startAt.value = startAt.min;
        bookingModal.hidden = false;
    });
    const closeBookingModal = () => { bookingModal.hidden = true; };
    document.querySelector("#closeCreateAppointment").addEventListener("click", closeBookingModal);
    document.querySelector("#cancelCreateAppointment").addEventListener("click", closeBookingModal);
    bookingForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submitButton = bookingForm.querySelector('[type="submit"]');
        const values = new FormData(bookingForm);
        submitButton.disabled = true;
        try {
            await requestApi("/le-tan/lich-hen", {
                method: "POST",
                body: JSON.stringify({
                    patientId: String(values.get("patientId")).trim(),
                    doctor: "",
                    specialty: String(values.get("specialty")).trim(),
                    startAt: new Date(String(values.get("startAt"))).toISOString(),
                    reason: String(values.get("reason") || "").trim()
                })
            });
            closeBookingModal();
            bookingForm.reset();
            showToast("Đã tạo lịch. Hệ thống tự phân bác sĩ theo lịch trống và khối lượng công việc.");
            appointmentItems = await requestApi(appointmentListPath);
            fillAppointmentStatuses();
            renderAppointments();
        } catch (error) {
            showToast(error.message || "Không thể tạo lịch hẹn.");
        } finally {
            submitButton.disabled = false;
        }
    });
    try {
        appointmentListPath = mine && patientId
            ? `/appointments?patientId=${encodeURIComponent(patientId)}`
            : doctorView ? "/bac-si/lich-hen" : "/appointments";
        appointmentItems = await requestApi(appointmentListPath);
        fillAppointmentStatuses();
        renderAppointments();
    } catch (error) {
        showApiError(error);
        appointmentItems = [];
        fillAppointmentStatuses();
        renderAppointments();
    }
});
