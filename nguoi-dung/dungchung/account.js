document.addEventListener("DOMContentLoaded", async () => {
    const passwordForm = document.querySelector("#accountPasswordForm");
    const passwordMessage = document.querySelector("#passwordMessage");
    const profileMessage = document.querySelector("#profileMessage");

    const setMessage = (node, text, isError = false) => {
        node.textContent = text;
        node.classList.toggle("error", isError);
    };

    const resetPasswordVisibility = () => {
        passwordForm.querySelectorAll("input[data-password-label]").forEach((input) => {
            input.type = "password";
            const toggle = input.parentElement.querySelector("[data-toggle-password]");
            if (!toggle) return;
            toggle.textContent = "Hiện";
            toggle.setAttribute("aria-pressed", "false");
            toggle.setAttribute("aria-label", `Hiện ${input.dataset.passwordLabel}`);
        });
    };
    passwordForm.querySelectorAll('input[type="password"]').forEach((input) => {
        const label = ({ currentPassword: "mật khẩu hiện tại", newPassword: "mật khẩu mới", confirmPassword: "mật khẩu xác nhận" })[input.name] || "mật khẩu";
        const wrapper = document.createElement("div");
        wrapper.className = "password-input-wrap";
        input.before(wrapper);
        wrapper.append(input);
        input.dataset.passwordLabel = label;
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "password-toggle";
        toggle.dataset.togglePassword = "";
        toggle.textContent = "Hiện";
        toggle.setAttribute("aria-label", `Hiện ${label}`);
        toggle.setAttribute("aria-pressed", "false");
        toggle.addEventListener("click", () => {
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            toggle.textContent = show ? "Ẩn" : "Hiện";
            toggle.setAttribute("aria-pressed", String(show));
            toggle.setAttribute("aria-label", `${show ? "Ẩn" : "Hiện"} ${label}`);
        });
        wrapper.append(toggle);
    });

    const profileForm = document.querySelector("#accountProfileForm");
    const saveProfile = profileForm.querySelector("button[type=submit]");
    let isPatient = false;
    saveProfile.disabled = true;
    try {
        // Một API hồ sơ cho mọi vai trò: máy chủ trả hồ sơ bệnh án hoặc hồ sơ nhân viên theo token.
        const me = await requestApi("/account/me");
        isPatient = me.role === "Bệnh nhân";
        const profile = await requestApi("/account/profile");
        const patient = isPatient ? profile : null;
        const account = isPatient ? me : { ...me, ...profile };
        const values = {
            name: patient?.name ?? account.displayName, phone: patient?.phone ?? account.phone,
            email: patient?.email ?? account.email, citizenId: patient?.citizenId ?? account.citizenId,
            dateOfBirth: String(patient?.dateOfBirth ?? "").slice(0, 10),
            role: account.role, username: account.username, accountId: account.accountId,
            department: account.department
        };
        Object.entries(values).forEach(([key, value]) => { profileForm.elements[key].value = value || ""; });
        if (!values.citizenId) profileForm.elements.citizenId.placeholder = "Chưa có, nhờ quản trị viên bổ sung";
        // Lịch khám gắn theo tên bác sĩ nên bác sĩ không tự đổi tên.
        profileForm.elements.name.readOnly = account.role === "Bác sĩ";
        profileForm.querySelector("[data-patient-only]").hidden = !isPatient;
        profileForm.querySelector("[data-doctor-only]").hidden = account.role !== "Bác sĩ";
        if (patient) {
            const extra = document.querySelector("#patientExtra");
            extra.hidden = false;
            [["Giới tính", patient.gender], ["Địa chỉ", patient.address], ["Người liên hệ khẩn cấp", patient.emergencyContactName],
                ["Điện thoại khẩn cấp", patient.emergencyContactPhone], ["Tiền sử", patient.history], ["Dị ứng", patient.allergy]]
                .forEach(([label, value]) => {
                    const item = document.createElement("div");
                    item.append(Object.assign(document.createElement("dt"), { textContent: label }),
                        Object.assign(document.createElement("dd"), { textContent: value || "Chưa cập nhật" }));
                    extra.append(item);
                });
        }
        if (!patient) {
            const extra = document.querySelector("#patientExtra");
            extra.hidden = false;
            const born = account.dateOfBirth ? new Date(account.dateOfBirth).toLocaleDateString("vi-VN") : "";
            [["Học vị", account.degree], [account.role === "Bác sĩ" ? "Chuyên khoa" : "Bộ phận", account.department],
                ["Chức danh", account.position], ["Chứng chỉ hành nghề", account.licenseNumber],
                ["Số năm kinh nghiệm", account.experienceYears], ["Ngày sinh", born], ["Giới tính", account.gender],
                ["Địa chỉ", account.address], ["Giới thiệu", account.biography]]
                .forEach(([label, value]) => {
                    const item = document.createElement("div");
                    item.append(Object.assign(document.createElement("dt"), { textContent: label }),
                        Object.assign(document.createElement("dd"), { textContent: value ?? "" }));
                    if (!item.lastChild.textContent) item.lastChild.textContent = "Chưa cập nhật";
                    extra.append(item);
                });
            extra.append(Object.assign(document.createElement("small"), { textContent: "Thông tin nghề nghiệp do quản trị viên cập nhật." }));
        }
        saveProfile.disabled = false;
    } catch (error) {
        setMessage(profileMessage, error.message || "Không thể tải hồ sơ tài khoản.", true);
    }

    profileForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const field = (key) => profileForm.elements[key].value.trim();
        const payload = { name: field("name"), phone: field("phone"), email: field("email") };
        if (isPatient) payload.dateOfBirth = field("dateOfBirth") || null;
        saveProfile.disabled = true;
        setMessage(profileMessage, "Đang lưu…");
        try {
            const result = await requestApi("/taikhoan/hoso",
                { method: "PUT", body: JSON.stringify(payload) });
            setMessage(profileMessage, result?.message || "Đã cập nhật hồ sơ.");
            const user = JSON.parse(localStorage.getItem("currentUser") || "null");
            if (user) localStorage.setItem("currentUser", JSON.stringify({ ...user, displayName: payload.name }));
            initializeUserShell();
        } catch (error) {
            setMessage(profileMessage, error.message || "Không thể lưu hồ sơ.", true);
        } finally { saveProfile.disabled = false; }
    });

    passwordForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const currentPassword = passwordForm.elements.currentPassword.value;
        const newPassword = passwordForm.elements.newPassword.value;
        if (newPassword !== passwordForm.elements.confirmPassword.value) {
            setMessage(passwordMessage, "Mật khẩu xác nhận không khớp.", true);
            return;
        }
        if (!(newPassword.length >= 8 && newPassword.length <= 16 && /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword) && /\d/.test(newPassword) && /[^A-Za-z0-9\s]/.test(newPassword))) {
            setMessage(passwordMessage, "Mật khẩu cần 8–16 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.", true);
            return;
        }

        const submitButton = passwordForm.querySelector("button[type=submit]");
        submitButton.disabled = true;
        setMessage(passwordMessage, "Đang cập nhật mật khẩu…");
        try {
            await requestApi("/account/password", {
                method: "PUT",
                body: JSON.stringify({ currentPassword, newPassword })
            });
            passwordForm.reset();
            resetPasswordVisibility();
            localStorage.removeItem("token");
            localStorage.removeItem("currentUser");
            window.location.replace("index.html?reason=password-changed");
            return;
        } catch (error) {
            setMessage(passwordMessage, error.message, true);
        } finally { submitButton.disabled = false; }
    });
});
