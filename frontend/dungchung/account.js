document.addEventListener("DOMContentLoaded", async () => {
    const avatarPreview = document.querySelector("#accountAvatarPreview");
    const avatarFile = document.querySelector("#accountAvatarFile");
    const avatarButton = document.querySelector("#changeAvatarButton");
    const avatarMessage = document.querySelector("#avatarMessage");
    const passwordForm = document.querySelector("#accountPasswordForm");
    const passwordMessage = document.querySelector("#passwordMessage");
    let profile = null;
    avatarButton.disabled = true;

    const setMessage = (node, text, isError = false) => {
        node.textContent = text;
        node.classList.toggle("error", isError);
    };

    const applyProfile = (accountProfile) => {
        if (!accountProfile) return;
        profile = accountProfile;
        document.querySelectorAll("[data-profile]").forEach((field) => {
            const value = profile[field.dataset.profile];
            field.textContent = value || "Chưa cập nhật";
        });
        if (profile.avatarDataUrl) showAvatar(profile.avatarDataUrl);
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

    const showAvatar = (dataUrl) => {
        if (!dataUrl) return;
        const name = profile?.displayName || profile?.username || "Ảnh đại diện";
        applyAccountAvatar(avatarPreview, profile, dataUrl);
        document.querySelectorAll(".user-chip .avatar").forEach((badge) => applyAccountAvatar(badge, profile, dataUrl));
        if (profile?.accountId) localStorage.setItem(accountAvatarStorageKey(profile.accountId), dataUrl);
        avatarPreview.setAttribute("aria-label", `Ảnh đại diện của ${name}`);
    };

    try {
        applyProfile(await requestApi("/account/profile"));
        avatarButton.disabled = false;
    } catch (error) {
        let cachedProfile = null;
        try { cachedProfile = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { cachedProfile = null; }
        if (cachedProfile) applyProfile(cachedProfile);
        setMessage(avatarMessage, error.message || "Không thể tải hồ sơ tài khoản.", true);
        avatarButton.disabled = true;
    }

    avatarButton.addEventListener("click", () => avatarFile.click());
    avatarFile.addEventListener("change", async () => {
        const file = avatarFile.files?.[0];
        avatarFile.value = "";
        if (!file) return;
        if (!profile) {
            setMessage(avatarMessage, "Không tải được hồ sơ tài khoản.", true);
            return;
        }
        if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
            setMessage(avatarMessage, "Chọn ảnh JPG, PNG hoặc WebP có dung lượng không quá 5 MB.", true);
            return;
        }

        avatarButton.disabled = true;
        setMessage(avatarMessage, "Đang xử lý ảnh…");
        try {
            const bitmap = await createImageBitmap(file);
            const side = Math.min(bitmap.width, bitmap.height);
            const canvas = document.createElement("canvas");
            canvas.width = 256;
            canvas.height = 256;
            const context = canvas.getContext("2d");
            if (!context) throw new Error("Trình duyệt không thể xử lý ảnh này.");
            context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
            bitmap.close();
            const avatarDataUrl = canvas.toDataURL("image/jpeg", 0.82);
            await requestApi("/account/avatar", { method: "PUT", body: JSON.stringify({ avatarDataUrl }) });
            profile.avatarDataUrl = avatarDataUrl;
            showAvatar(avatarDataUrl);
            setMessage(avatarMessage, "Đã cập nhật ảnh đại diện.");
        } catch (error) {
            setMessage(avatarMessage, error.message || "Không thể cập nhật ảnh đại diện.", true);
        } finally { avatarButton.disabled = false; }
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
            window.location.replace("../index.html?reason=password-changed");
            return;
        } catch (error) {
            setMessage(passwordMessage, error.message, true);
        } finally { submitButton.disabled = false; }
    });
});
