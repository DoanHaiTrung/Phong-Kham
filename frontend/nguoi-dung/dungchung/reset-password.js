const resetForm = document.querySelector("#resetForm");
const resetMessage = document.querySelector("#resetMessage");
const resetParams = new URLSearchParams(location.search);
resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = resetForm.elements.password.value;
    if (password !== resetForm.elements.confirmPassword.value) { resetMessage.textContent = "Mật khẩu nhập lại không khớp."; return; }
    if (!(password.length >= 8 && password.length <= 16 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9\s]/.test(password))) { resetMessage.textContent = "Mật khẩu cần 8–16 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt."; resetMessage.classList.add("error"); return; }
    try {
        const response = await fetch("http://localhost:5000/api/login/reset-password", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: resetParams.get("token"), newPassword: password })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || error.message || "Liên kết không hợp lệ hoặc đã hết hạn.");
        }
        resetMessage.textContent = "Đã cập nhật mật khẩu. Bạn có thể quay lại đăng nhập.";
        resetForm.reset();
    } catch (error) { resetMessage.textContent = error.message; resetMessage.classList.add("error"); }
});
