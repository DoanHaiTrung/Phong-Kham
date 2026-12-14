const API_BASE = "http://localhost:5000/api";
const authTabs = document.querySelectorAll("[data-auth-tab]");
const authPanels = document.querySelectorAll("[data-auth-panel]");
const authMessage = document.querySelector("#authMessage");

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
        const response = await fetch(`${API_BASE}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        });
        const result = await response.json();
        if (!response.ok) {
            showMessage(result.message || "Tên đăng nhập hoặc mật khẩu không chính xác.", true);
            return;
        }
        localStorage.setItem("token", result.accessToken);
        localStorage.setItem("currentUser", JSON.stringify({
            accountId: result.accountId,
            username: result.username,
            displayName: result.displayName,
            role: result.role
        }));
        const landingPages = {
            "Admin": "../admin/pages/tong-quan.html",
            "Lễ tân": "../le-tan/pages/lich-hen.html",
            "Bác sĩ": "../admin/pages/tong-quan.html",
            "Dược sĩ": "../duoc-si/pages/nha-thuoc.html",
            "Bệnh nhân": "../benh-nhan/pages/cong-benh-nhan.html"
        };
        window.location.href = landingPages[result.role] || "../index-chung/index.html";
    } catch {
        clearMessage();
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
        const response = await fetch(`${API_BASE}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: form.elements.name.value.trim(), username: form.elements.username.value.trim(), email: form.elements.email.value.trim(), phone: form.elements.phone.value.trim(), password })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) { showMessage(result.message || "Không thể tạo tài khoản. Hãy kiểm tra email và số điện thoại.", true); return; }
        form.reset();
        switchAuthPanel("login");
        showMessage("Đăng ký thành công. Vui lòng đăng nhập.");
    } catch { showMessage("Không thể kết nối máy chủ. Vui lòng thử lại.", true); }
});

document.querySelector("#forgotForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage();
    try {
        const response = await fetch(`${API_BASE}/auth/forgot-password`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: event.currentTarget.elements.email.value.trim() })
        });
        const result = await response.json().catch(() => ({}));
        showMessage(result.message || result.detail || "Nếu email thuộc tài khoản đang hoạt động, hướng dẫn đặt lại mật khẩu sẽ được gửi.", !response.ok);
    } catch { showMessage("Không thể kết nối máy chủ. Vui lòng thử lại.", true); }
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
