let patientItems = [];
let patientCurrentRole = "";
let editingPatient = null;

document.addEventListener("DOMContentLoaded", async () => {
    const createButton = document.querySelector("#createPatientButton");
    const importLabel = document.querySelector("#patientImportLabel");
    const importInput = document.querySelector("#patientImportFile");
    const patientDialog = document.querySelector("#createPatientDialog");
    const patientForm = document.querySelector("#createPatientForm");
    const currentUser = await loadCurrentSession();
    const role = String(currentUser?.role ?? currentUser?.Role ?? "").trim();
    patientCurrentRole = role;
    const canCreatePatients = coQuyen("Bệnh nhân", ["Admin", "Lễ tân"]);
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
    patientForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submit = patientForm.querySelector('[type="submit"]');
        const message = document.querySelector("#createPatientMessage");
        const fields = new FormData(patientForm);
        const dateOfBirth = String(fields.get("dateOfBirth") || "");
        const wasEditing = Boolean(editingPatient);
        submit.disabled = true;
        message.textContent = "";
        try {
            const patientWritePath = "/benhnhan";
            const result = await requestApi(editingPatient
                ? `${patientWritePath}/${encodeURIComponent(editingPatient.id)}`
                : patientWritePath, {
                method: wasEditing ? "PUT" : "POST",
                body: JSON.stringify({
                    name: String(fields.get("name")).trim(),
                    citizenId: String(fields.get("citizenId") || "").trim(),
                    dateOfBirth: dateOfBirth || null,
                    gender: String(fields.get("gender") || ""),
                    phone: String(fields.get("phone") || "").trim(),
                    emergencyContactName: String(fields.get("emergencyContactName") || "").trim(),
                    emergencyContactPhone: String(fields.get("emergencyContactPhone") || "").trim(),
                    email: String(fields.get("email") || "").trim(),
                    address: String(fields.get("address") || "").trim(),
                    history: String(fields.get("history") || "").trim(),
                    allergy: String(fields.get("allergy") || "").trim()
                })
            });
            patientDialog.close();
            editingPatient = null;
            patientForm.reset();
            if (!wasEditing && result?.accountCreated) {
                showToast(`Đã tạo tài khoản. Tên đăng nhập: ${result.username} — Mật khẩu tạm: ${result.temporaryPassword}`);
            } else {
                showToast(wasEditing ? "Đã cập nhật hồ sơ bệnh nhân." : "Đã tạo hoặc liên kết hồ sơ bệnh nhân.");
            }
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
            let page = 1;
            let total = 0;
            do {
                const response = await requestApi("/patients");
                const items = Array.isArray(response) ? response : response?.items ?? response?.Items ?? [];
                total = items.length;
                allPatients.push(...items);
                page++;
                break;
            } while (allPatients.length < total);
            const isAdmin = patientCurrentRole === "Admin";
            const rows = allPatients.filter((item) => [
                item.id, item.code, item.name, ...(isAdmin ? [item.citizenId] : []),
                item.phone, item.email, item.address
            ].join(" ").toLocaleLowerCase("vi").includes(keyword))
                .map((item) => [
                    businessCode("BN", item.id, item.code ?? item.maBenhNhanCode, 6),
                    ...(isAdmin ? [item.citizenId ?? ""] : []),
                    item.name, item.dateOfBirth ? new Date(item.dateOfBirth).toLocaleDateString("vi-VN") : "",
                    item.gender, item.phone, item.emergencyContactName, item.emergencyContactPhone,
                    item.email, item.address, item.history, item.allergy
                ]);
            exportExcelFile(["Mã bệnh nhân", ...(isAdmin ? ["CCCD / CMND"] : []), "Họ tên", "Ngày sinh", "Giới tính", "Điện thoại", "Người liên hệ khẩn cấp", "Điện thoại liên hệ khẩn cấp", "Email", "Địa chỉ", "Tiền sử", "Dị ứng"],
                rows, `benhnhan-${new Date().toISOString().slice(0, 10)}.xls`, "Bệnh nhân");
        } catch (error) { showToast(error.message || "Không thể tạo tệp Excel."); }
        finally { button.disabled = false; }
    });
    document.querySelector("#patientImportFile")?.addEventListener("change", async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const data = new FormData(); data.append("TepTin", file);
        try {
            const result = await requestApi("/benhnhan/import", { method: "POST", body: data });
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

async function loadPatients() {
    try {
        const response = await requestApi("/patients");
        patientItems = Array.isArray(response) ? response : response.items ?? response.Items ?? [];
        const rows = patientItems.map((item) => lazyRow([
            businessCode("BN", item.id, item.code ?? item.maBenhNhanCode, 6),
            ...(patientCurrentRole === "Admin" ? [item.citizenId ?? "-"] : []),
            item.name,
            `${item.dateOfBirth ? new Date(item.dateOfBirth).toLocaleDateString("vi-VN") : "-"} · ${item.gender ?? "-"}`,
            item.phone ?? "-", `${item.history ?? "-"} ${item.allergy ?? ""}`, ""], () => {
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
                    const fields = [
                        ["Họ tên", detail.name],
                        ["Ngày sinh", detail.dateOfBirth ? new Date(detail.dateOfBirth).toLocaleDateString("vi-VN") : ""],
                        ["Giới tính", detail.gender],
                        ["Số điện thoại", detail.phone],
                        ["Người liên hệ khẩn cấp", detail.emergencyContactName],
                        ["Điện thoại liên hệ khẩn cấp", detail.emergencyContactPhone],
                        ["Email", detail.email],
                        ["Địa chỉ", detail.address],
                        ["Tiền sử", detail.history],
                        ["Dị ứng", detail.allergy]
                    ];
                    if (patientCurrentRole === "Admin")
                        fields.splice(1, 0, ["CCCD / CMND", detail.citizenId]);
                    showDetailModal(`Hồ sơ bệnh nhân ${businessCode("BN", detail.id, detail.code, 6)}`, fields);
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
            const cells = [
                createCell(businessCode("BN", item.id, item.code ?? item.maBenhNhanCode, 6), { bold: true })
            ];
            if (patientCurrentRole === "Admin")
                cells.push(createCell(item.citizenId ?? "-"));
            cells.push(
                createCell(null, { node: patient }),
                createCell(`${item.dateOfBirth ? new Date(item.dateOfBirth).toLocaleDateString("vi-VN") : "-"} · ${item.gender ?? "-"}`),
                createCell(item.phone ?? "-"),
                createCell(null, { node: history, className: "muted" }),
                createCell(null, { node: actions })
            );
            row.append(...cells);
            return row;
        }));
        fillTable(document.querySelector("#patientsTable"), [
            "Mã BN", ...(patientCurrentRole === "Admin" ? ["CCCD / CMND"] : []),
            "Bệnh nhân", "Ngày sinh", "Liên hệ", "Tiền sử / dị ứng", "Thao tác"
        ], rows);
        setupSearch();
    } catch (error) {
        showApiError(error);
    }
}

function openPatientEditor(patient) {
    editingPatient = patient;
    const dialog = document.querySelector("#createPatientDialog");
    const form = document.querySelector("#createPatientForm");
    document.querySelector("#createPatientTitle").textContent = "Sửa hồ sơ bệnh nhân";
    form.reset();
    for (const name of ["name", "citizenId", "dateOfBirth", "gender", "phone", "emergencyContactName", "emergencyContactPhone", "email", "address", "history", "allergy"]) {
        if (form.elements[name]) form.elements[name].value = patient[name] ?? "";
    }
    dialog.showModal();
}

async function deletePatient(patient, button) {
    if (patientCurrentRole !== "Admin") {
        showToast("Chỉ quản trị viên mới được xóa hồ sơ bệnh nhân.");
        return;
    }
    if (!await confirmBox(`Bạn có chắc muốn xóa hồ sơ bệnh nhân ${patient.name || patient.id}?`)) return;
    button.disabled = true;
    try {
        await requestApi(`/benhnhan/${encodeURIComponent(patient.id)}`, { method: "DELETE" });
        showToast("Đã xóa hồ sơ bệnh nhân khỏi database.");
        await loadPatients();
    } catch (error) {
        button.disabled = false;
        showToast(error.message || "Không thể xóa hồ sơ bệnh nhân.");
    }
}
