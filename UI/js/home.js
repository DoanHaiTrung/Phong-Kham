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

document.querySelector("#loginForm").addEventListener("submit", (event) => {
    event.preventDefault();
    clearMessage();
    window.location.href = "pages/tong-quan.html";
});

document.querySelector("#registerForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = form.elements.password.value;
    const confirmPassword = form.elements.confirmPassword.value;

    if (password !== confirmPassword) {
        showMessage("Mật khẩu nhập lại không khớp.", true);
        return;
    }

    showMessage("Đăng ký thành công. Bạn có thể đăng nhập ngay.");
    form.reset();
    switchAuthPanel("login");
});

document.querySelector("#forgotForm").addEventListener("submit", (event) => {
    event.preventDefault();
    requestNewPassword(event.currentTarget);
});

async function requestNewPassword(form) {
    const identity = form.elements.identity.value.trim();
    try {
        const response = await fetch(`${API_BASE}/auth/forgot-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identity })
        });
        const result = await response.json();
        if (!response.ok || !result.found) {
            showMessage(result.message || "Không tìm thấy tài khoản phù hợp.", true);
            return;
        }
        showMessage(result.message);
        form.reset();
    } catch {
        showMessage("Không thể kết nối máy chủ để cấp lại mật khẩu.", true);
    }
}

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
