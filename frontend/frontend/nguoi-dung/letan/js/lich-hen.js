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
    const rows = filtered.map((item) => lazyRow([
        businessCode("LH", appointmentValue(item, "id", "Id"), appointmentValue(item, "code", "Code")),
        appointmentValue(item, "patientName", "PatientName"),
        new Date(appointmentValue(item, "startAt", "StartAt")).toLocaleString("vi-VN"),
        appointmentValue(item, "specialty", "Specialty"), appointmentValue(item, "doctor", "Doctor"),
        appointmentValue(item, "status", "Status"), ""], () => {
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
        if (!doctorView && canConfirmAppointments && status === "Đã đặt lịch") {
            const confirmButton = document.createElement("button");
            confirmButton.type = "button";
            confirmButton.className = "btn btn-success btn-sm";
            confirmButton.textContent = "Đã tới";
            confirmButton.title = "Bệnh nhân đã tới, chuyển cho bác sĩ";
            confirmButton.addEventListener("click", () => handleReception(item, "checkin", confirmButton));
            const absentButton = document.createElement("button");
            absentButton.type = "button";
            absentButton.className = "btn btn-danger-outline btn-sm";
            absentButton.textContent = "Không tới";
            absentButton.addEventListener("click", () => handleReception(item, "khongtoi", absentButton));
            actions.append(confirmButton, absentButton);
        }

        if (!doctorView && canConfirmAppointments && appointmentValue(item, "canUndo", "CanUndo")) {
            const undoButton = document.createElement("button");
            undoButton.type = "button";
            undoButton.className = "btn btn-outline btn-sm";
            undoButton.textContent = "Hoàn tác";
            undoButton.title = "Bấm nhầm thì hoàn tác trong 1 giờ";
            undoButton.addEventListener("click", () => handleReception(item, "hoantac", undoButton));
            actions.append(undoButton);
        }

        const detailsButton = document.createElement("button");
        detailsButton.type = "button";
        detailsButton.className = "btn btn-outline btn-sm";
        detailsButton.textContent = "Chi tiết";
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
    }));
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

async function handleReception(item, action, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!id) return;
    const name = appointmentValue(item, "patientName", "PatientName");
    if (action === "khongtoi" && !await confirmBox(`Đánh dấu ${name} không tới? Bệnh nhân sẽ phải đặt lịch mới.`)) return;
    button.disabled = true;
    try {
        await requestApi(`/lichhen/${encodeURIComponent(id)}/${action}`, { method: "POST" });
        showToast(action === "checkin" ? "Đã chuyển hồ sơ cho bác sĩ." : action === "khongtoi" ? "Đã ghi nhận không tới." : "Đã hoàn tác.");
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
    canManageAppointments = !mine && coQuyen("Lịch hẹn", ["Admin"]);
    canCreateAppointments = !mine && (coQuyen("Lịch hẹn", ["Admin"]) || (currentRole === "Lễ tân" && accountCanEdit));
    canConfirmAppointments = !mine && (coQuyen("Lịch hẹn", ["Admin"]) || (currentRole === "Lễ tân" && accountCanEdit));
    const appointmentCreateButton = document.querySelector("#appointmentCreateButton");
    appointmentCreateButton.hidden = !canCreateAppointments;
    if (!canCreateAppointments) document.querySelector("#createAppointmentModal")?.remove();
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
    document.querySelector("#appointmentSearch").addEventListener("input", debounce(renderAppointments));
    document.querySelector("#appointmentStatusFilter").addEventListener("change", renderAppointments);
    document.querySelector("#appointmentDateFilter").addEventListener("change", renderAppointments);
    const bookingModal = document.querySelector("#createAppointmentModal");
    const bookingForm = document.querySelector("#createAppointmentForm");
    if (canCreateAppointments) appointmentCreateButton.addEventListener("click", () => {
        openBookingDialog({
            onCreated: async () => {
                appointmentItems = await requestApi(appointmentListPath);
                fillAppointmentStatuses();
                renderAppointments();
            }
        });
    });
    const closeBookingModal = () => { if (bookingModal) bookingModal.hidden = true; };
    if (canCreateAppointments) {
      document.querySelector("#closeCreateAppointment").addEventListener("click", closeBookingModal);
      document.querySelector("#cancelCreateAppointment").addEventListener("click", closeBookingModal);
      bookingForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submitButton = bookingForm.querySelector('[type="submit"]');
        const values = new FormData(bookingForm);
        submitButton.disabled = true;
        try {
            await requestApi(editingAppointment ? `/appointments/${encodeURIComponent(editingAppointment.id)}` : "/lichhen", {
                method: editingAppointment ? "PUT" : "POST",
                body: JSON.stringify({
                    patientId: String(values.get("patientId")).trim(),
                    specialty: String(values.get("specialty")).trim(),
                    startAt: new Date(String(values.get("startAt"))).toISOString(),
                    reason: String(values.get("reason") || "").trim(),
                    status: editingAppointment?.status || "Đã đặt lịch"
                })
            });
            closeBookingModal();
            bookingForm.reset();
            showToast(editingAppointment ? "Đã cập nhật lịch hẹn." : "Đã đặt lịch thành công.");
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
            : doctorView ? "/appointments" : "/appointments";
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
    fillSpecialties(form.elements.specialty, appointmentValue(item, "specialty", "Specialty"));
    const startAt = new Date(appointmentValue(item, "startAt", "StartAt"));
    form.elements.startAt.value = Number.isNaN(startAt.getTime()) ? "" : new Date(startAt.getTime() - startAt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    form.elements.reason.value = appointmentValue(item, "reason", "Reason");
    document.querySelector("#createAppointmentTitle").textContent = "Sửa lịch hẹn";
    document.querySelector("#createAppointmentModal").hidden = false;
}

async function deleteAppointment(item, button) {
    const id = appointmentValue(item, "id", "Id");
    if (!await confirmBox(`Bạn có chắc muốn xóa lịch hẹn ${businessCode("LH", id, appointmentValue(item, "code", "Code"))}?`)) return;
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

// Nạp danh sách chuyên khoa vào ô chọn, giữ giá trị đang có của lịch hẹn.
async function fillSpecialties(select, current = "") {
    const show = (names) => {
        if (current && !names.includes(current)) names = [...names, current];
        select.replaceChildren(new Option("Chọn chuyên khoa", ""), ...names.map((name) => new Option(name, name)));
        select.value = current;
    };
    show([]);
    try {
        show((await requestApi("/specialties")).map((item) => item.name ?? item.Name));
    } catch (error) {
        showToast(error.message || "Không tải được danh sách chuyên khoa.");
    }
}
