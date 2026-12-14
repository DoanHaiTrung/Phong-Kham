const PATIENT_API_BASE = "http://localhost:5000/api";

async function patientApi(path, options = {}) {
    const token = localStorage.getItem("token");
    if (!token) {
        window.location.replace("../../index-chung/index.html");
        throw new Error("Vui lòng đăng nhập để xem hồ sơ bệnh nhân.");
    }
    let response;
    try {
        response = await fetch(`${PATIENT_API_BASE}${path}`, {
            ...options,
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options.headers }
        });
    } catch {
        throw new Error("Không thể kết nối máy chủ. Vui lòng kiểm tra API rồi thử lại.");
    }
    if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("currentUser");
        window.location.replace("../../index-chung/index.html");
        throw new Error("Phiên đăng nhập đã hết hạn.");
    }
    if (!response.ok) {
        const body = await response.text();
        let message = body;
        try { message = JSON.parse(body).message || body; } catch { /* API can return plain text. */ }
        throw new Error(message || `Yêu cầu thất bại (${response.status}).`);
    }
    if (response.status === 204 || response.status === 201) return null;
    return response.json();
}
