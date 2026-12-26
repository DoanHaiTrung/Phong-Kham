let appointmentItems = [];
let doctorView = false;
let canConfirmAppointments = false;
let canManageAppointments = false;
let appointmentListPath = "/appointments";
let editingAppointment = null;
const appointmentValue = (item, lower, upper) => item[lower] ?? item[upper] ?? "";
const appointmentDateKey = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function renderAppointments() {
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
        if (doctorView && ["Đã check-in", "Đang khám"].includes(status)) {
            const patientId = appointmentValue(item, "patientId", "PatientId") || appointmentValue(item, "patientCode", "PatientCode");
            const appointmentId = appointmentValue(item, "id", "Id");
            const examButton = document.createElement("a");
            examButton.className = "btn btn-primary btn-sm";
            examButton.textContent = "Mở hồ sơ khám";
            examButton.href = `../../bacsi/pages/kham-benh.html?appointmentId=${encodeURIComponent(appointmentId)}&patientId=${encodeURIComponent(patientId)}`;
            setActionButtonIcon(examButton, "view", "Mở hồ sơ khám từ lịch hẹn");
            actions.append(examButton);
        }
        if (!doctorView && canConfirmAppointments && ["Chờ xác nhận", "Chờ phân công"].includes(status)) {
            const confirmButton = document.createElement("button");
            confirmButton.type = "button";
            confirmButton.className = "btn btn-success btn-sm";
            confirmButton.textContent = "Check-in bệnh nhân";
            setActionButtonIcon(confirmButton, "confirm", "Check-in bệnh nhân đến khám");
            confirmButton.addEventListener("click", () => handleReceptionConfirmation(item, confirmButton));
            actions.append(confirmButton);
            const rejectButton = document.createElement("button");
            rejectButton.type = "button";
            rejectButton.className = "btn btn-danger-outline btn-sm";
            rejectButton.textContent = "Từ chối";
            rejectButton.addEventListener("click", () => handleReceptionRejection(item, rejectButton));
            actions.append(rejectButton);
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
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "btn btn-danger btn-sm";
            deleteButton.textContent = "Xóa";
            setActionButtonIcon(deleteButton, "delete", "Xóa lịch hẹn");
            deleteButton.addEventListener("click", () => deleteAppointment(item, deleteButton));
            actions.append(editButton, deleteButton);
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

async function handleReceptionConfirmation(item, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!id) return;
    button.disabled = true;
    try {
        await requestApi(`/le-tan/lich-hen/${encodeURIComponent(id)}/xac-nhan`, { method: "POST" });
        showToast("Đã check-in bệnh nhân và chuyển hồ sơ vào hàng đợi bác sĩ.");
        appointmentItems = await requestApi(appointmentListPath);
        fillAppointmentStatuses();
        renderAppointments();
    } catch (error) {
        showToast(error.message || "Không thể cập nhật lịch hẹn.");
    } finally {
        if (button.isConnected) button.disabled = false;
    }
}

async function handleReceptionRejection(item, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!id) return;
    button.disabled = true;
    try {
        await requestApi(`/le-tan/lich-hen/${encodeURIComponent(id)}/tu-choi`, { method: "POST" });
        showToast("Đã từ chối lịch hẹn.");
        appointmentItems = await requestApi(appointmentListPath);
        fillAppointmentStatuses();
        renderAppointments();
    } catch (error) {
        showToast(error.message || "Không thể từ chối lịch hẹn.");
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
    mountPage(mine ? "Lịch hẹn của tôi" : doctorView ? "Hàng đợi khám theo chuyên khoa" : "Quản lý lịch hẹn", "appointments");
    const permissions = currentUser?.permissions ?? currentUser?.Permissions;
    const appointmentPermission = Array.isArray(permissions)
        ? permissions.find((item) => (item.feature ?? item.Feature) === "Lịch hẹn")
        : null;
    const accountCanEdit = appointmentPermission?.canEdit ?? appointmentPermission?.CanEdit ?? permissions == null;
    // The API grants Admin full access unconditionally; mirror that rule instead of hiding controls
    // when an older account snapshot is missing its per-feature permission row.
    canManageAppointments = currentRole === "Admin" && !mine;
    canConfirmAppointments = !mine && (currentRole === "Admin" || (currentRole === "Lễ tân" && accountCanEdit));
    const appointmentCreateButton = document.querySelector("#appointmentCreateButton");
    appointmentCreateButton.hidden = !canManageAppointments;
    if (!canManageAppointments) document.querySelector("#createAppointmentModal")?.remove();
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
    const bookingModal = document.querySelector("#createAppointmentModal");
    const bookingForm = document.querySelector("#createAppointmentForm");
    if (canManageAppointments) appointmentCreateButton.addEventListener("click", () => {
        editingAppointment = null;
        document.querySelector("#createAppointmentTitle").textContent = "Đặt lịch khám";
        bookingForm.reset();
        const startAt = bookingForm.elements.startAt;
        const soon = new Date(Date.now() + 60 * 60 * 1000);
        soon.setMinutes(Math.ceil(soon.getMinutes() / 30) * 30, 0, 0);
        startAt.min = new Date(soon.getTime() - soon.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        startAt.value = startAt.min;
        bookingModal.hidden = false;
    });
    const closeBookingModal = () => { if (bookingModal) bookingModal.hidden = true; };
    if (canManageAppointments) {
      document.querySelector("#closeCreateAppointment").addEventListener("click", closeBookingModal);
      document.querySelector("#cancelCreateAppointment").addEventListener("click", closeBookingModal);
      bookingForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submitButton = bookingForm.querySelector('[type="submit"]');
        const values = new FormData(bookingForm);
        submitButton.disabled = true;
        try {
            await requestApi(editingAppointment ? `/appointments/${encodeURIComponent(editingAppointment.id)}` : "/le-tan/lich-hen", {
                method: editingAppointment ? "PUT" : "POST",
                body: JSON.stringify({
                    patientId: String(values.get("patientId")).trim(),
                    specialty: String(values.get("specialty")).trim(),
                    startAt: new Date(String(values.get("startAt"))).toISOString(),
                    reason: String(values.get("reason") || "").trim(),
                    status: editingAppointment?.status || "Chờ xác nhận"
                })
            });
            closeBookingModal();
            bookingForm.reset();
            showToast(editingAppointment ? "Đã cập nhật lịch hẹn." : "Đã tạo lịch chờ lễ tân xác nhận. Bác sĩ sẽ chọn lượt khám sau khi tiếp nhận.");
            editingAppointment = null;
            appointmentItems = await requestApi(appointmentListPath);
            fillAppointmentStatuses();
            renderAppointments();
        } catch (error) {
            showToast(error.message || "Không thể tạo lịch hẹn.");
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
    const form = document.querySelector("#createAppointmentForm");
    form.elements.patientId.value = appointmentValue(item, "patientId", "PatientId");
    form.elements.specialty.value = appointmentValue(item, "specialty", "Specialty");
    const startAt = new Date(appointmentValue(item, "startAt", "StartAt"));
    form.elements.startAt.value = Number.isNaN(startAt.getTime()) ? "" : new Date(startAt.getTime() - startAt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    form.elements.reason.value = appointmentValue(item, "reason", "Reason");
    document.querySelector("#createAppointmentTitle").textContent = "Sửa lịch hẹn";
    document.querySelector("#createAppointmentModal").hidden = false;
}

async function deleteAppointment(item, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!window.confirm(`Bạn có chắc muốn xóa lịch hẹn ${businessCode("LH", id, appointmentValue(item, "code", "Code"))}?`)) return;
    button.disabled = true;
    try {
        await requestApi(`/appointments/${encodeURIComponent(id)}`, { method: "DELETE" });
        showToast("Đã xóa lịch hẹn khỏi database.");
        appointmentItems = await requestApi(appointmentListPath);
        fillAppointmentStatuses();
        renderAppointments();
    } catch (error) {
        button.disabled = false;
        showToast(error.message || "Không thể xóa lịch hẹn.");
    }
}
