const API_BASE = window.MEDCARE_API_BASE;
const authTabs = document.querySelectorAll("[data-auth-tab]");
const authPanels = document.querySelectorAll("[data-auth-panel]");
const authMessage = document.querySelector("#authMessage");

async function readApiResponse(response) {
    const body = await response.text();
    if (!body) return {};
    try { return window.moGoi(JSON.parse(body)); } catch { return { message: body }; }
}

function apiErrorMessage(payload, fallback) {
    if (typeof payload === "string") return payload;
    const validationErrors = Object.values(payload?.errors || {}).reduce((all, value) =>
        all.concat(Array.isArray(value) ? value : [value]), []);
    return [payload?.message || payload?.detail || payload?.title, ...validationErrors]
        .filter(Boolean).join("\n") || fallback;
}

authTabs.forEach((tab) => {
    tab.addEventListener("click", () => switchAuthPanel(tab.dataset.authTab));
});

document.querySelectorAll("[data-password-target]").forEach((toggle) => {
    toggle.addEventListener("click", () => {
        const passwordInput = document.querySelector(`#${toggle.dataset.passwordTarget}`);
        if (!passwordInput) return;

        const isPassword = passwordInput.type === "password";
        passwordInput.type = isPassword ? "text" : "password";
        toggle.textContent = isPassword ? "◉" : "◌";
    });
});

document.querySelector("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage();
    const form = event.currentTarget;
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    try {
        const response = await fetch(`${API_BASE}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        });
        const result = await readApiResponse(response);
        if (!response.ok) {
            showMessage(apiErrorMessage(result, "Tên đăng nhập hoặc mật khẩu không chính xác."), true);
            return;
        }
        localStorage.setItem("token", result.accessToken);
        localStorage.setItem("currentUser", JSON.stringify({
            accountId: result.accountId,
            username: result.username,
            displayName: result.displayName,
            role: result.role,
            permissions: result.permissions || []
        }));
        const dashboardPath = "../../admin/pages/tong-quan.html";
        const landingPages = {
            "Admin": dashboardPath,
            "Lễ tân": dashboardPath,
            "Bác sĩ": dashboardPath,
            "Dược sĩ": dashboardPath,
            "Bệnh nhân": "../benhnhan/pages/ho-so-suc-khoe.html"
        };
        window.location.href = landingPages[result.role] || "index.html";
    } catch {
        showMessage("Không thể kết nối máy chủ. Vui lòng kiểm tra API rồi thử lại.", true);
    }
});

document.querySelector("#registerForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = form.elements.password.value;
    const confirmPassword = form.elements.confirmPassword.value;

    if (password !== confirmPassword) {
        showMessage("Mật khẩu nhập lại không khớp.", true);
        return;
    }
    if (!isStrongPassword(password)) {
        showMessage("Mật khẩu cần 8–16 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.", true);
        return;
    }

    clearMessage();
    try {
        const response = await fetch(`${API_BASE}/login/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: form.elements.name.value.trim(), citizenId: form.elements.citizenId.value.trim(), username: form.elements.username.value.trim(), email: form.elements.email.value.trim(), phone: form.elements.phone.value.trim(), password })
        });
        const result = await readApiResponse(response);
        if (!response.ok) { showMessage(apiErrorMessage(result, "Không thể tạo tài khoản. Hãy kiểm tra email và số điện thoại."), true); return; }
        form.reset();
        switchAuthPanel("login");
        showMessage("Đăng ký thành công. Vui lòng đăng nhập.");
    } catch { showMessage("Không thể kết nối máy chủ. Vui lòng thử lại.", true); }
});

const forgotForm = document.querySelector("#forgotForm");
const forgotMethod = document.querySelector("#forgotMethod");
const forgotEmailField = document.querySelector("#forgotEmailField");
const forgotPhoneField = document.querySelector("#forgotPhoneField");
const resetCodeForm = document.querySelector("#resetCodeForm");
const newPasswordForm = document.querySelector("#newPasswordForm");
const resetCodeBackWrap = document.querySelector("#resetCodeBackWrap");

// Mã khôi phục: hết 5 phút hoặc nhập sai 3 lần thì tự quay về hộp đăng nhập.
const RESET_CODE_MS = 5 * 60 * 1000;
const RESET_CODE_TRIES = 3;
let resetDeadline = 0;
let resetTimer = null;
let resetWrong = 0;

function startResetCode() {
    stopResetCode();
    resetWrong = 0;
    resetDeadline = Date.now() + RESET_CODE_MS;
    showResetCountdown();
    resetTimer = setInterval(showResetCountdown, 1000);
}

function stopResetCode() {
    clearInterval(resetTimer);
    resetTimer = null;
}

function showResetCountdown() {
    const seconds = Math.ceil((resetDeadline - Date.now()) / 1000);
    if (seconds <= 0) {
        backToLogin("Mã xác minh đã hết hạn. Vui lòng bấm \"Quên mật khẩu?\" để nhận mã mới.");
        return;
    }
    const left = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    document.querySelector("#resetCodeTimer").textContent = `Mã còn hiệu lực trong ${left}`;
    document.querySelector("#newPasswordTimer").textContent = `Mã còn hiệu lực trong ${left}`;
}

// Xóa toàn bộ bước khôi phục đang làm dở.
function clearRecovery() {
    stopResetCode();
    resetCodeForm.reset();
    newPasswordForm.reset();
    forgotForm.reset();
    [resetCodeForm, newPasswordForm].forEach((form) => form.querySelectorAll("input[type=hidden]").forEach((input) => { input.value = ""; }));
    resetCodeForm.classList.add("hidden");
    newPasswordForm.classList.add("hidden");
    resetCodeBackWrap.classList.add("hidden");
    forgotForm.classList.remove("hidden");
    forgotMethod.dispatchEvent(new Event("change"));
}

function backToLogin(message) {
    clearRecovery();
    switchAuthPanel("login");
    showMessage(message, true);
}

// Đếm số lần sai; đủ 3 lần thì máy chủ đã hủy mã, giao diện quay về đăng nhập.
function countWrongCode() {
    resetWrong += 1;
    if (resetWrong >= RESET_CODE_TRIES) {
        backToLogin("Bạn đã nhập sai 3 lần nên mã này bị hủy. Vui lòng bấm \"Quên mật khẩu?\" để nhận mã mới.");
        return;
    }
    showMessage(`Mã xác minh không đúng. Bạn còn ${RESET_CODE_TRIES - resetWrong} lần thử.`, true);
    resetCodeForm.elements.code.select();
}

authTabs.forEach((tab) => {
    // Rời khỏi phần khôi phục thì dừng đếm giờ và xóa mã đã nhập.
    tab.addEventListener("click", () => { if (tab.dataset.authTab !== "forgot" && resetTimer) clearRecovery(); });
});

forgotMethod.addEventListener("change", () => {
    const usePhone = forgotMethod.value === "phone";
    const emailInput = forgotForm.elements.email;
    const phoneInput = forgotForm.elements.phone;
    forgotEmailField.classList.toggle("hidden", usePhone);
    forgotPhoneField.classList.toggle("hidden", !usePhone);
    emailInput.required = !usePhone;
    emailInput.disabled = usePhone;
    phoneInput.required = usePhone;
    phoneInput.disabled = !usePhone;
    forgotForm.querySelector('button[type="submit"]').textContent = "Gửi mã xác minh";
    clearMessage();
});

forgotForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage();
    const usePhone = forgotMethod.value === "phone";
    const identity = forgotForm.elements[usePhone ? "phone" : "email"].value.trim();
    const submitButton = forgotForm.querySelector("button[type=submit]");
    submitButton.disabled = true;
    try {
        const response = await fetch(`${API_BASE}/login/forgot-password${usePhone ? "/phone" : ""}`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(usePhone ? { phone: identity } : { email: identity })
        });
        const result = await readApiResponse(response);
        if (!response.ok) {
            showMessage(apiErrorMessage(result, "Không thể gửi yêu cầu khôi phục. Vui lòng thử lại."), true);
            return;
        }
        // Email endpoint trả 200 khi tồn tại; phone endpoint trả cờ rõ ràng.
        const exists = usePhone ? (result.phoneExists ?? response.ok) : (result.emailExists ?? response.ok);
        if (exists) {
            resetCodeForm.elements.email.value = usePhone ? "" : identity;
            resetCodeForm.elements.phone.value = usePhone ? identity : "";
            forgotForm.classList.add("hidden");
            resetCodeForm.classList.remove("hidden");
            resetCodeBackWrap.classList.remove("hidden");
            document.querySelector("#resetCodeHint").textContent = result.message || `Nhập mã 6 số vừa được gửi đến ${usePhone ? "điện thoại" : "email"}. Mã có hiệu lực trong 5 phút.`;
            resetCodeForm.elements.code.focus();
            startResetCode();
            return;
        }

        forgotForm.reset();
        forgotMethod.dispatchEvent(new Event("change"));
        showMessage(result.message || `${usePhone ? "Số điện thoại" : "Email"} không tồn tại trong hệ thống.`, true);
    } catch { showMessage("Không thể kết nối máy chủ. Vui lòng thử lại.", true); }
    finally { submitButton.disabled = false; }
});

document.querySelector("#resetCodeBack").addEventListener("click", () => {
    clearRecovery();
    clearMessage();
});

resetCodeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage();
    const email = resetCodeForm.elements.email.value;
    const phone = resetCodeForm.elements.phone.value;
    const code = resetCodeForm.elements.code.value.trim();
    const contact = email ? { email, code } : { phone, code };
    const submitButton = resetCodeForm.querySelector('button[type="submit"]');
    if (!/^\d{6}$/.test(code)) {
        showMessage("Mã xác minh phải gồm đúng 6 chữ số.", true);
        return;
    }

    submitButton.disabled = true;
    try {
        const response = await fetch(`${API_BASE}/login/verify-reset-code`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(contact)
        });
        const result = await readApiResponse(response);
        if (!resetTimer) return; // mã đã hết hạn trong lúc chờ máy chủ
        if (result.valid === false) { countWrongCode(); return; }
        if (!response.ok) {
            showMessage(apiErrorMessage(result, "Không thể kiểm tra mã. Vui lòng thử lại."), true);
            return;
        }

        newPasswordForm.elements.email.value = email;
        newPasswordForm.elements.phone.value = phone;
        newPasswordForm.elements.code.value = code;
        resetCodeForm.classList.add("hidden");
        newPasswordForm.classList.remove("hidden");
        document.querySelector("#newPasswordHint").textContent = "Mã xác minh hợp lệ. Hãy tạo mật khẩu mới.";
        newPasswordForm.elements.newPassword.focus();
    } catch {
        showMessage("Không thể kết nối máy chủ. Vui lòng thử lại.", true);
    } finally {
        submitButton.disabled = false;
    }
});

newPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage();
    const email = newPasswordForm.elements.email.value;
    const phone = newPasswordForm.elements.phone.value;
    const code = newPasswordForm.elements.code.value;
    const newPassword = newPasswordForm.elements.newPassword.value;
    const submitButton = newPasswordForm.querySelector('button[type="submit"]');
    if (!isStrongPassword(newPassword)) {
        showMessage("Mật khẩu cần 8–16 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.", true);
        return;
    }
    if (newPassword !== newPasswordForm.elements.confirmPassword.value) {
        showMessage("Mật khẩu nhập lại không khớp.", true);
        return;
    }

    submitButton.disabled = true;
    try {
        const response = await fetch(`${API_BASE}/login/reset-password/code`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...(email ? { email } : { phone }), code, newPassword })
        });
        const result = await readApiResponse(response);
        if (!response.ok) {
            showMessage(apiErrorMessage(result, "Không thể đổi mật khẩu. Vui lòng thử lại."), true);
            return;
        }

        clearRecovery();
        switchAuthPanel("login");
        showMessage("Đổi mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.");
    } catch {
        showMessage("Không thể kết nối máy chủ. Vui lòng thử lại.", true);
    } finally {
        submitButton.disabled = false;
    }
});

function switchAuthPanel(panelName) {
    authPanels.forEach((panel) => panel.classList.toggle("hidden", panel.dataset.authPanel !== panelName));
    clearMessage();
}

function showMessage(message, isError = false) {
    authMessage.textContent = message;
    authMessage.classList.toggle("error", isError);
}

function clearMessage() {
    authMessage.textContent = "";
    authMessage.classList.remove("error");
}

function isStrongPassword(password) {
    return password.length >= 8 && password.length <= 16
        && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password)
        && /[^A-Za-z0-9\s]/.test(password);
}

if (new URLSearchParams(window.location.search).get("reason") === "password-changed") {
    showMessage("Đổi mật khẩu thành công. Vui lòng đăng nhập lại.");
    window.history.replaceState({}, "", window.location.pathname);
}
