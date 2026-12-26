let appointmentItems = [];
let doctorView = false;
let canConfirmAppointments = false;
let canManageAppointments = false;
let canCreateAppointments = false;
let appointmentListPath = "/appointments";
let editingAppointment = null;
const appointmentValue = (item, lower, upper) => item[lower] ?? item[upper] ?? "";
const appointmentDateKey = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function renderReceptionSummary() {
    const today = appointmentDateKey(new Date());
    const todaysAppointments = appointmentItems.filter((item) =>
        appointmentDateKey(appointmentValue(item, "startAt", "StartAt")) === today);
    const countFor = (selector, count) => {
        const element = document.querySelector(selector);
        if (element) element.textContent = String(count);
    };
    countFor("#todayAppointmentCount", todaysAppointments.length);
    countFor("#todayWaitingCount", todaysAppointments.filter((item) =>
        ["Chờ xác nhận", "Đã xác nhận"].includes(appointmentValue(item, "status", "Status"))).length);
    countFor("#todayCheckedInCount", todaysAppointments.filter((item) =>
        appointmentValue(item, "status", "Status") === "Đã tiếp nhận").length);
}

function renderAppointments() {
    renderReceptionSummary();
    const query = document.querySelector("#appointmentSearch").value.trim().toLocaleLowerCase("vi");
    const selectedStatus = document.querySelector("#appointmentStatusFilter").value;
    const selectedDate = document.querySelector("#appointmentDateFilter").value;
    const filtered = appointmentItems.filter((item) => {
        const status = appointmentValue(item, "status", "Status");
        const date = appointmentDateKey(appointmentValue(item, "startAt", "StartAt"));
        const text = [appointmentValue(item, "patientCode", "PatientCode"), appointmentValue(item, "patientName", "PatientName"),
            appointmentValue(item, "doctor", "Doctor"), appointmentValue(item, "specialty", "Specialty")].join(" ").toLocaleLowerCase("vi");
        return (!selectedStatus || status === selectedStatus) && (!selectedDate || date === selectedDate) && text.includes(query);
    });
    const rows = filtered.map((item) => {
        const actions = document.createElement("div");
        actions.className = "appointment-actions";
        const status = appointmentValue(item, "status", "Status");
        if (doctorView && status === "Đã tiếp nhận") {
            const patientId = appointmentValue(item, "patientId", "PatientId") || appointmentValue(item, "patientCode", "PatientCode");
            const appointmentId = appointmentValue(item, "id", "Id");
            const examButton = document.createElement("a");
            examButton.className = "btn btn-primary btn-sm";
            examButton.textContent = "Mở hồ sơ khám";
            examButton.href = `../../bacsi/pages/kham-benh.html?appointmentId=${encodeURIComponent(appointmentId)}&patientId=${encodeURIComponent(patientId)}`;
            setActionButtonIcon(examButton, "view", "Mở hồ sơ khám từ lịch hẹn");
            actions.append(examButton);
        }
        const startAt = new Date(appointmentValue(item, "startAt", "StartAt"));
        const isToday = appointmentDateKey(startAt) === appointmentDateKey(new Date());
        if (!doctorView && canConfirmAppointments && isToday && ["Chờ xác nhận", "Đã xác nhận"].includes(status)) {
            const checkInButton = document.createElement("button");
            checkInButton.type = "button";
            checkInButton.className = "btn btn-success btn-sm";
            checkInButton.textContent = "Check-in";
            checkInButton.addEventListener("click", () => handleAppointmentCheckIn(item, checkInButton));
            actions.append(checkInButton);

            if (!Number.isNaN(startAt.getTime()) && startAt <= new Date()) {
                const noShowButton = document.createElement("button");
                noShowButton.type = "button";
                noShowButton.className = "btn btn-danger-outline btn-sm";
                noShowButton.textContent = "Không đến";
                noShowButton.addEventListener("click", () => handleAppointmentNoShow(item, noShowButton));
                actions.append(noShowButton);
            }
        }

        const detailsButton = document.createElement("button");
        detailsButton.type = "button";
        detailsButton.className = "btn btn-outline btn-sm";
        detailsButton.textContent = "Xem lịch & trạng thái";
        setActionButtonIcon(detailsButton, "view", "Xem lịch hẹn và trạng thái hiện tại");
        detailsButton.addEventListener("click", async () => {
            try {
                const detail = await requestApi(`/appointments/${encodeURIComponent(appointmentValue(item, "id", "Id"))}`);
                showAppointmentDetail(detail || item);
            } catch {
                // Keep status and appointment details viewable from the already-loaded list.
                showAppointmentDetail(item);
            }
        });
        actions.append(detailsButton);
        if (canManageAppointments && !doctorView) {
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "btn btn-edit btn-sm";
            editButton.textContent = "Sửa";
            setActionButtonIcon(editButton, "edit", "Sửa lịch hẹn");
            editButton.addEventListener("click", () => openAppointmentEditor(item));
            actions.append(editButton);
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "btn btn-danger btn-sm";
            deleteButton.textContent = "Xóa";
            setActionButtonIcon(deleteButton, "delete", "Xóa lịch hẹn");
            deleteButton.addEventListener("click", () => handleAppointmentDelete(item, deleteButton));
            actions.append(deleteButton);
        }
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
function getFilteredAppointments() {
    const query = document.querySelector("#appointmentSearch").value.trim().toLocaleLowerCase("vi");
    const selectedStatus = document.querySelector("#appointmentStatusFilter").value;
    const selectedDate = document.querySelector("#appointmentDateFilter").value;
    return appointmentItems.filter((item) => {
        const status = appointmentValue(item, "status", "Status");
        const date = appointmentDateKey(appointmentValue(item, "startAt", "StartAt"));
        const text = [appointmentValue(item, "patientCode", "PatientCode"), appointmentValue(item, "patientName", "PatientName"),
            appointmentValue(item, "doctor", "Doctor"), appointmentValue(item, "specialty", "Specialty")].join(" ").toLocaleLowerCase("vi");
        return (!selectedStatus || status === selectedStatus) && (!selectedDate || date === selectedDate) && text.includes(query);
    });
}

async function handleAppointmentCheckIn(item, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!id) return;
    if (appointmentDateKey(appointmentValue(item, "startAt", "StartAt")) !== appointmentDateKey(new Date())) {
        showToast("Chỉ có thể check-in trong ngày hẹn.");
        return;
    }
    button.disabled = true;
    try {
        const result = await requestApi(`/le-tan/lich-hen/${encodeURIComponent(id)}/check-in`, { method: "POST" });
        showToast(result?.message || "Đã check-in và chuyển hồ sơ tới hàng đợi bác sĩ.");
        appointmentItems = await requestApi(appointmentListPath);
        fillAppointmentStatuses();
        renderAppointments();
    } catch (error) {
        showToast(error.message || "Không thể check-in lịch hẹn.");
    } finally {
        if (button.isConnected) button.disabled = false;
    }
}

async function handleAppointmentNoShow(item, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!id) return;
    if (!window.confirm("Xác nhận bệnh nhân không đến lịch hẹn này?")) return;
    button.disabled = true;
    try {
        await requestApi(`/le-tan/lich-hen/${encodeURIComponent(id)}/khong-den`, { method: "POST" });
        appointmentItems = await requestApi(appointmentListPath);
        fillAppointmentStatuses();
        renderAppointments();
    } catch (error) {
        showToast(error.message || "Không thể đánh dấu bệnh nhân không đến.");
    } finally {
        if (button.isConnected) button.disabled = false;
    }
}

async function handleAppointmentDelete(item, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!id || !window.confirm("Bạn có chắc muốn xóa lịch hẹn này?")) return;
    button.disabled = true;
    try {
        await requestApi(`/appointments/${encodeURIComponent(id)}`, { method: "DELETE" });
        showToast("Đã xóa lịch hẹn.");
        appointmentItems = await requestApi(appointmentListPath);
        fillAppointmentStatuses();
        renderAppointments();
    } catch (error) {
        showToast(error.message || "Không thể xóa lịch hẹn.");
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
        const session = await requestApi("/account/me");
        currentUser = session;
        localStorage.setItem("currentUser", JSON.stringify(session));
    } catch { /* Keep the cached session if the profile endpoint is temporarily unavailable. */ }
    const currentRole = String(currentUser?.role ?? currentUser?.Role ?? "").trim();
    doctorView = currentRole === "Bác sĩ" && !mine;
    const receptionSummary = document.querySelector("#receptionSummary");
    if (receptionSummary) receptionSummary.hidden = mine || doctorView;
    mountPage(mine ? "Lịch hẹn của tôi" : doctorView ? "Lịch đã xác nhận" : "Quản lý lịch hẹn", "appointments");
    const permissions = currentUser?.permissions ?? currentUser?.Permissions;
    const appointmentPermission = Array.isArray(permissions)
        ? permissions.find((item) => (item.feature ?? item.Feature) === "Lịch hẹn")
        : null;
    const accountCanEdit = appointmentPermission?.canEdit ?? appointmentPermission?.CanEdit ?? permissions == null;
    // The API grants Admin full access unconditionally; mirror that rule instead of hiding controls
    // when an older account snapshot is missing its per-feature permission row.
    canManageAppointments = currentRole === "Admin" && !mine;
    canCreateAppointments = ["Admin", "Lễ tân"].includes(currentRole) && !mine;
    canConfirmAppointments = !mine && (currentRole === "Admin" || (currentRole === "Lễ tân" && accountCanEdit));
    const newAppointmentButton = document.querySelector("#newAppointmentButton");
    newAppointmentButton.hidden = !canCreateAppointments;
    newAppointmentButton.addEventListener("click", openNewAppointmentEditor);
    const exportButton = document.querySelector("#exportAppointmentsButton");
    exportButton.hidden = !canManageAppointments;
    exportButton.addEventListener("click", () => {
        const rows = getFilteredAppointments().map((item) => [
            businessCode("LH", appointmentValue(item, "id", "Id"), appointmentValue(item, "code", "Code")),
            appointmentValue(item, "patientCode", "PatientCode"), appointmentValue(item, "patientName", "PatientName"),
            appointmentValue(item, "patientPhone", "PatientPhone"), appointmentValue(item, "patientEmail", "PatientEmail"),
            new Date(appointmentValue(item, "startAt", "StartAt")).toLocaleString("vi-VN"),
            appointmentValue(item, "specialty", "Specialty"), appointmentValue(item, "doctor", "Doctor"),
            appointmentValue(item, "reason", "Reason"), appointmentValue(item, "status", "Status")
        ]);
        exportExcelFile(["Mã lịch", "Mã bệnh nhân", "Bệnh nhân", "Điện thoại", "Email", "Thời gian", "Chuyên khoa", "Bác sĩ", "Lý do khám", "Trạng thái"],
            rows, `lich-hen-${new Date().toISOString().slice(0, 10)}.xls`, "Lịch hẹn");
    });
    document.querySelector("#appointmentSearch").addEventListener("input", renderAppointments);
    document.querySelector("#appointmentStatusFilter").addEventListener("change", renderAppointments);
    document.querySelector("#appointmentDateFilter").addEventListener("change", renderAppointments);
    const bookingModal = document.querySelector("#editAppointmentModal");
    const bookingForm = document.querySelector("#editAppointmentForm");
    const closeBookingModal = () => { if (bookingModal) bookingModal.hidden = true; };
    if (canCreateAppointments) {
      document.querySelector("#closeEditAppointment").addEventListener("click", closeBookingModal);
      document.querySelector("#cancelEditAppointment").addEventListener("click", closeBookingModal);
      bookingForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submitButton = bookingForm.querySelector('[type="submit"]');
        const values = new FormData(bookingForm);
        submitButton.disabled = true;
        try {
            const result = await requestApi(editingAppointment
                ? `/appointments/${encodeURIComponent(appointmentValue(editingAppointment, "id", "Id"))}`
                : "/appointments", {
                method: editingAppointment ? "PUT" : "POST",
                body: JSON.stringify({
                    patientId: String(values.get("patientId")).trim(),
                    specialty: String(values.get("specialty")).trim(),
                    startAt: new Date(String(values.get("startAt"))).toISOString(),
                    reason: String(values.get("reason") || "").trim(),
                    ...(editingAppointment ? { status: appointmentValue(editingAppointment, "status", "Status") } : {})
                })
            });
            closeBookingModal();
            bookingForm.reset();
            showToast(result?.message || (editingAppointment ? "Đã cập nhật lịch hẹn." : "Đã đặt lịch hộ bệnh nhân."));
            editingAppointment = null;
            appointmentItems = await requestApi(appointmentListPath);
            fillAppointmentStatuses();
            renderAppointments();
        } catch (error) {
            showToast(error.message || "Không thể cập nhật lịch hẹn.");
        } finally {
            submitButton.disabled = false;
        }
      });
    }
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

function openAppointmentEditor(item) {
    editingAppointment = item;
    const form = document.querySelector("#editAppointmentForm");
    form.elements.patientId.value = appointmentValue(item, "patientId", "PatientId");
    form.elements.specialty.value = appointmentValue(item, "specialty", "Specialty");
    const startAt = new Date(appointmentValue(item, "startAt", "StartAt"));
    form.elements.startAt.value = Number.isNaN(startAt.getTime()) ? "" : new Date(startAt.getTime() - startAt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    form.elements.reason.value = appointmentValue(item, "reason", "Reason");
    document.querySelector("#editAppointmentTitle").textContent = "Cập nhật lịch hẹn";
    document.querySelector("#editAppointmentModal").hidden = false;
}

function openNewAppointmentEditor() {
    if (!canCreateAppointments) return;
    editingAppointment = null;
    const form = document.querySelector("#editAppointmentForm");
    form.reset();
    form.elements.patientId.disabled = false;
    document.querySelector("#editAppointmentTitle").textContent = "Đặt lịch hộ bệnh nhân";
    document.querySelector("#editAppointmentModal").hidden = false;
}
