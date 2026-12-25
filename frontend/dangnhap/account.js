document.addEventListener("DOMContentLoaded", async () => {
    const profileMessage = document.querySelector("#profileMessage");
    const passwordForm = document.querySelector("#accountPasswordForm");
    const passwordMessage = document.querySelector("#passwordMessage");
    const setMessage = (node, message, isError = false) => {
        node.textContent = message;
        node.classList.toggle("error", isError);
    };

    const applyProfile = (profile) => {
        if (!profile) return;
        document.querySelectorAll("[data-profile]").forEach((field) => {
            const value = profile[field.dataset.profile];
            field.textContent = value || "Chưa cập nhật";
        });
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

    try {
        applyProfile(await requestApi("/account/profile"));
        setMessage(profileMessage, "Đã tải hồ sơ tài khoản.");
    } catch (error) {
        let cachedProfile = null;
        try { cachedProfile = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { cachedProfile = null; }
        if (cachedProfile) applyProfile(cachedProfile);
        setMessage(profileMessage, error.message || "Không thể tải hồ sơ tài khoản.", true);
    }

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
            const response = await requestApi("/account/password", {
                method: "PUT",
                body: JSON.stringify({ currentPassword, newPassword })
            });
            passwordForm.reset();
            resetPasswordVisibility();
            setMessage(passwordMessage, response?.message || "Đổi mật khẩu thành công.");
            localStorage.removeItem("token");
            localStorage.removeItem("currentUser");
            window.location.replace("../index.html?reason=password-changed");
        } catch (error) {
            setMessage(passwordMessage, error.message || "Không thể đổi mật khẩu.", true);
        } finally { submitButton.disabled = false; }
    });
});
