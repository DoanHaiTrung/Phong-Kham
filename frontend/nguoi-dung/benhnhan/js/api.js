const PATIENT_API_BASE = window.MEDCARE_API_BASE;

async function patientApi(path, options = {}) {
    const method = String(options.method ?? "GET").toUpperCase();
    const queryIndex = String(path).indexOf("?");
    const route = queryIndex < 0 ? String(path) : String(path).slice(0, queryIndex);
    const query = queryIndex < 0 ? "" : String(path).slice(queryIndex);
    path = (typeof translateApiPath === "function"
        ? translateApiPath(route, method)
        : route.replace("/portal/profile", "/benhnhan/hoso")
            .replace("/portal/appointments", "/benhnhan/lichhen")
            .replace("/portal/encounters", "/benhnhan/lankham")
            .replace("/portal/clinical-tests", "/benhnhan/canlamsang")
            .replace("/portal/prescriptions", "/benhnhan/donthuoc")
            .replace("/portal/invoices", "/benhnhan/hoadon")) + query;
    const token = localStorage.getItem("token");
    if (!token) {
        window.location.replace("../../dungchung/index.html");
        throw new Error("Vui lòng đăng nhập để xem hồ sơ bệnh nhân.");
    }
    let response;
    try {
        response = await fetch(`${PATIENT_API_BASE}${path}`, {
            ...options,
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options.headers }
        });
    } catch (error) {
        if (error?.name === "AbortError" || options.signal?.aborted) throw error;
        throw new Error("Không thể kết nối máy chủ. Vui lòng kiểm tra API rồi thử lại.");
    }
    if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("currentUser");
        window.location.replace("../../dungchung/index.html");
        throw new Error("Phiên đăng nhập đã hết hạn.");
    }
    if (!response.ok) {
        const body = await response.text();
        let message = body;
        try {
            const payload = window.moGoi(JSON.parse(body));
            const validationErrors = Object.values(payload.errors || {}).reduce((all, value) =>
                all.concat(Array.isArray(value) ? value : [value]), []);
            message = [payload.message || payload.detail || payload.title, ...validationErrors]
                .filter(Boolean).join("\n") || body;
        } catch { /* API can return plain text. */ }
        throw new Error(message || `Yêu cầu thất bại (${response.status}).`);
    }
    if (response.status === 204) return null;
    const payload = window.doiTenTruong(await response.json());
    if (String(options.method ?? "GET").toUpperCase() !== "GET") window.baoThanhCong(payload?.message);
    return window.moGoi(payload);
}
