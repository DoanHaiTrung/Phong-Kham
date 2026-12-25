let patientItems = [];
let patientCurrentRole = "";
let editingPatient = null;
let patientPage = 1;
const patientPageSize = 50;
let patientCursors = [null];
let patientNextCursor = null;
let patientHasMore = false;
let patientSearchTimer = null;
let patientRequestVersion = 0;

document.addEventListener("DOMContentLoaded", async () => {
    const createButton = document.querySelector("#createPatientButton");
    const importLabel = document.querySelector("#patientImportLabel");
    const importInput = document.querySelector("#patientImportFile");
    const patientDialog = document.querySelector("#createPatientDialog");
    const patientForm = document.querySelector("#createPatientForm");
    const currentUser = await loadCurrentSession();
    const role = String(currentUser?.role ?? currentUser?.Role ?? "").trim();
    patientCurrentRole = role;
    const permissions = currentUser?.permissions ?? currentUser?.Permissions;
    const patientPermission = Array.isArray(permissions)
        ? permissions.find((item) => (item.feature ?? item.Feature) === "Bệnh nhân")
        : null;
    const accountCanCreate = patientPermission?.canCreate ?? patientPermission?.CanCreate ?? permissions == null;
    const canCreatePatients = role === "Admin" || (role === "Lễ tân" && accountCanCreate);
    createButton.hidden = !canCreatePatients;
    importLabel.hidden = !canCreatePatients;
    importInput.disabled = !canCreatePatients;
    createButton.addEventListener("click", () => {
        editingPatient = null;
        patientForm.reset();
        document.querySelector("#createPatientTitle").textContent = "Thêm hồ sơ bệnh nhân";
        patientDialog.showModal();
    });
    document.querySelector("#closeCreatePatient").addEventListener("click", () => patientDialog.close());
    document.querySelector("#cancelCreatePatient").addEventListener("click", () => patientDialog.close());
    document.querySelector("#patientSearch")?.addEventListener("input", (event) => {
        const keyword = event.currentTarget.value.trim();
        clearTimeout(patientSearchTimer);
        patientPage = 1;
        patientCursors = [null];
        patientSearchTimer = setTimeout(() => void loadPatients(keyword), 250);
    });
    document.querySelector("#patientPreviousPage")?.addEventListener("click", () => {
        if (patientPage <= 1) return;
        patientCursors.pop();
        patientPage--;
        void loadPatients();
    });
    document.querySelector("#patientNextPage")?.addEventListener("click", () => {
        if (!patientHasMore || !patientNextCursor) return;
        patientCursors.push(patientNextCursor);
        patientPage++;
        void loadPatients();
    });
    patientForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submit = patientForm.querySelector('[type="submit"]');
        const message = document.querySelector("#createPatientMessage");
        const fields = new FormData(patientForm);
        const dateOfBirth = String(fields.get("dateOfBirth") || "");
        submit.disabled = true;
        message.textContent = "";
        try {
            const patientWritePath = patientCurrentRole === "Admin" ? "/quan-tri/benh-nhan" : "/le-tan/benh-nhan";
            await requestApi(editingPatient
                ? `${patientWritePath}/${encodeURIComponent(editingPatient.id)}`
                : patientWritePath, {
                method: editingPatient ? "PUT" : "POST",
                successMessage: editingPatient ? "Đã cập nhật hồ sơ bệnh nhân." : "Đã tạo hồ sơ bệnh nhân.",
                body: JSON.stringify({
                    name: String(fields.get("name")).trim(),
                    dateOfBirth: dateOfBirth || null,
                    gender: String(fields.get("gender") || ""),
                    phone: String(fields.get("phone") || "").trim(),
                    email: String(fields.get("email") || "").trim(),
                    address: String(fields.get("address") || "").trim(),
                    history: String(fields.get("history") || "").trim(),
                    allergy: String(fields.get("allergy") || "").trim(),
                    governmentId: String(fields.get("governmentId") || "").trim(),
                    emergencyContactName: String(fields.get("emergencyContactName") || "").trim(),
                    emergencyContactPhone: String(fields.get("emergencyContactPhone") || "").trim(),
                    allergySeverity: String(fields.get("allergySeverity") || "").trim()
                })
            });
            patientDialog.close();
            editingPatient = null;
            patientForm.reset();
            await loadPatients();
        } catch (error) {
            message.textContent = error.message || "Không thể tạo hồ sơ bệnh nhân.";
        } finally { submit.disabled = false; }
    });
    document.querySelector("#exportPatientsButton")?.addEventListener("click", async () => {
        const keyword = document.querySelector("#patientSearch")?.value.trim().toLocaleLowerCase("vi") || "";
        const button = document.querySelector("#exportPatientsButton");
        button.disabled = true;
        try {
            const allPatients = [];
            let cursor = null;
            let hasMore = false;
            const pageSize = 100;
            do {
                const query = new URLSearchParams({ pageSize: String(pageSize) });
                if (cursor) query.set("cursor", cursor);
                if (keyword) query.set("keyword", keyword);
                const response = await requestApi(`/patients?${query}`);
                const items = Array.isArray(response) ? response : response?.items ?? response?.Items ?? [];
                allPatients.push(...items);
                cursor = response?.nextCursor ?? response?.NextCursor ?? null;
                hasMore = Boolean(response?.hasMore ?? response?.HasMore);
                if (!items.length) break;
            } while (hasMore && allPatients.length < 10000);
            if (hasMore && allPatients.length >= 10000) showToast("Tệp xuất đã giới hạn 10.000 hồ sơ. Hãy lọc thêm để xuất dữ liệu nhỏ hơn.");
            const rows = allPatients
                .map((item) => [businessCode("BN", item.id, item.code ?? item.maBenhNhanCode, 6), item.name,
                    item.dateOfBirth ? new Date(item.dateOfBirth).toLocaleDateString("vi-VN") : "", item.gender,
                    item.phone, item.email, item.address, item.history, item.allergy]);
            exportExcelFile(["Mã bệnh nhân", "Họ tên", "Ngày sinh", "Giới tính", "Điện thoại", "Email", "Địa chỉ", "Tiền sử", "Dị ứng"],
                rows, `benhnhan-${new Date().toISOString().slice(0, 10)}.xls`, "Bệnh nhân");
        } catch (error) { showToast(error.message || "Không thể tạo tệp Excel."); }
        finally { button.disabled = false; }
    });
    document.querySelector("#patientImportFile")?.addEventListener("change", async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const data = new FormData(); data.append("file", file);
        try {
            const result = await requestApi("/le-tan/benh-nhan/import", { method: "POST", body: data });
            showToast(`Đã nhập ${result.imported} hồ sơ bệnh nhân.`); window.location.reload();
        } catch (error) { showToast(error.message); }
        finally { event.target.value = ""; }
    });
    mountPage("Quản lý bệnh nhân", "patients");
    await loadPatients();
});

async function loadCurrentSession() {
    try {
        const session = await requestApi("/account/me");
        localStorage.setItem("currentUser", JSON.stringify(session));
        return session;
    } catch {
        try { return JSON.parse(localStorage.getItem("currentUser") || "null"); }
        catch { return null; }
    }
}

async function loadPatients(search = document.querySelector("#patientSearch")?.value.trim() || "") {
    const requestVersion = ++patientRequestVersion;
    try {
        const query = new URLSearchParams({ pageSize: String(patientPageSize) });
        const cursor = patientCursors[patientPage - 1];
        if (cursor) query.set("cursor", cursor);
        if (search) query.set("keyword", search);
        const response = await requestApi(`/patients?${query}`);
        if (requestVersion !== patientRequestVersion) return;
        patientItems = Array.isArray(response) ? response : response.items ?? response.Items ?? [];
        patientHasMore = Boolean(response?.hasMore ?? response?.HasMore);
        patientNextCursor = response?.nextCursor ?? response?.NextCursor ?? null;
        const pageLabel = document.querySelector("#patientPageLabel");
        const previousPage = document.querySelector("#patientPreviousPage");
        const nextPage = document.querySelector("#patientNextPage");
        if (pageLabel) {
            pageLabel.textContent = patientItems.length
                ? `Trang ${patientPage} · ${patientItems.length} hồ sơ${patientHasMore ? " · còn trang tiếp" : ""}`
                : "Chưa có hồ sơ";
        }
        if (previousPage) previousPage.disabled = patientPage <= 1;
        if (nextPage) nextPage.disabled = !patientHasMore || !patientNextCursor;
        const rows = patientItems.map((item) => {
            const patient = document.createElement("div");
            patient.className = "patient";
            const avatar = document.createElement("span");
            avatar.className = "avatar";
            avatar.textContent = initials(item.name);
            const name = document.createElement("b");
            name.textContent = item.name;
            patient.append(avatar, name);
            const history = document.createElement("span");
            history.textContent = item.history ?? "-";
            if (item.allergy) history.append(document.createElement("br"), document.createTextNode(`Dị ứng: ${item.allergy}`));
            const action = document.createElement("button");
            action.className = "btn btn-outline btn-sm";
            action.textContent = "Xem hồ sơ";
            setActionButtonIcon(action, "view", "Xem hồ sơ");
            action.addEventListener("click", async () => {
                try {
                    const detail = await requestApi(`/patients/${encodeURIComponent(item.id)}`);
                    showDetailModal(`Hồ sơ bệnh nhân ${businessCode("BN", detail.id, detail.code, 6)}`, [
                        ["Họ tên", detail.name],
                        ["Ngày sinh", detail.dateOfBirth ? new Date(detail.dateOfBirth).toLocaleDateString("vi-VN") : ""],
                        ["Giới tính", detail.gender],
                        ["Số điện thoại", detail.phone],
                        ["Email", detail.email],
                        ["Địa chỉ", detail.address],
                        ["Tiền sử", detail.history],
                        ["Dị ứng", detail.allergy]
                    ]);
                } catch (error) {
                    showToast(error.message);
                }
            });
            const actions = document.createElement("div");
            actions.className = "patient-row-actions";
            actions.append(action);
            if (patientCurrentRole === "Admin") {
                const editButton = document.createElement("button");
                editButton.type = "button";
                editButton.className = "btn btn-edit btn-sm";
                editButton.textContent = "Sửa";
                setActionButtonIcon(editButton, "edit", "Sửa hồ sơ");
                editButton.addEventListener("click", async () => {
                    try {
                        const detail = await requestApi(`/patients/${encodeURIComponent(item.id)}`);
                        openPatientEditor(detail || item);
                    } catch (error) { showToast(error.message); }
                });
                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.className = "btn btn-danger btn-sm";
                deleteButton.textContent = "Xóa";
                setActionButtonIcon(deleteButton, "delete", "Xóa hồ sơ");
                deleteButton.addEventListener("click", () => deletePatient(item, deleteButton));
                actions.append(editButton, deleteButton);
            }
            if (patientCurrentRole === "Bác sĩ") {
                const examButton = document.createElement("a");
                examButton.className = "btn btn-primary btn-sm";
                examButton.textContent = "Khám";
                examButton.href = `../../bacsi/pages/kham-benh.html?patientId=${encodeURIComponent(item.id)}`;
                examButton.setAttribute("aria-label", `Mở lượt khám có sẵn của ${item.name}`);
                actions.append(examButton);
            }
            const row = document.createElement("tr");
            row.append(
                createCell(businessCode("BN", item.id, item.code ?? item.maBenhNhanCode, 6), { bold: true }),
                createCell(null, { node: patient }),
                createCell(`${item.dateOfBirth ? new Date(item.dateOfBirth).toLocaleDateString("vi-VN") : "-"} · ${item.gender ?? "-"}`),
                createCell(item.phone ?? "-"),
                createCell(null, { node: history, className: "muted" }),
                createCell(null, { node: actions })
            );
            return row;
        });
        fillTable(document.querySelector("#patientsTable"), ["Mã BN", "Bệnh nhân", "Ngày sinh", "Liên hệ", "Tiền sử / dị ứng", "Thao tác"], rows);
    } catch (error) {
        if (requestVersion === patientRequestVersion) showApiError(error);
    }
}

function openPatientEditor(patient) {
    editingPatient = patient;
    const dialog = document.querySelector("#createPatientDialog");
    const form = document.querySelector("#createPatientForm");
    document.querySelector("#createPatientTitle").textContent = "Sửa hồ sơ bệnh nhân";
    form.reset();
    for (const name of ["name", "dateOfBirth", "gender", "phone", "email", "address", "history", "allergy", "governmentId", "emergencyContactName", "emergencyContactPhone", "allergySeverity"]) {
        if (form.elements[name]) form.elements[name].value = patient[name] ?? "";
    }
    dialog.showModal();
}

async function deletePatient(patient, button) {
    if (patientCurrentRole !== "Admin") {
        showToast("Chỉ quản trị viên mới được xóa hồ sơ bệnh nhân.");
        return;
    }
    if (!window.confirm(`Bạn có chắc muốn xóa hồ sơ bệnh nhân ${patient.name || patient.id}?`)) return;
    button.disabled = true;
    try {
        await requestApi(`/quan-tri/benh-nhan/${encodeURIComponent(patient.id)}`, { method: "DELETE" });
        await loadPatients();
    } catch (error) {
        button.disabled = false;
        showToast(error.message || "Không thể xóa hồ sơ bệnh nhân.");
    }
}
