(() => {
    const configuredGatewayBase = document
        .querySelector('meta[name="medcare-api-base"]')
        ?.content;
    const defaultGatewayBase = `${window.location.protocol}//${window.location.hostname}:5000/Yuna`;
    window.MEDCARE_API_BASE = (configuredGatewayBase || defaultGatewayBase).replace(/\/$/, "");
})();

// API trả { message, data }: lấy phần dữ liệu ra, vẫn giữ câu thông báo đi kèm.
window.moGoi = function (payload) {
    if (window.doiTenTruong) payload = window.doiTenTruong(payload);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)
        || Object.keys(payload).length !== 2 || !("message" in payload) || !("data" in payload)) return payload;
    const data = payload.data;
    if (data === null) return { message: payload.message };
    if (typeof data !== "object" || Array.isArray(data)) return data;
    return { ...data, message: payload.message };
};

// Hiện một thông báo ở góc màn hình; thông báo mới thay thông báo cũ.
window.hienThongBao = function (message) {
    window.lucThongBao = Date.now();
    document.querySelectorAll(".toast").forEach((node) => node.remove());
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");
    const loi = /^(Không|Vui lòng|Chưa|Lỗi|Bạn )/.test(message);
    toast.textContent = `${loi ? "⚠" : "✓"} ${message}`;
    (document.querySelector("dialog[open]") || document.body).append(toast);
    window.setTimeout(() => toast.remove(), 3000);
};

// Dùng sau thao tác thêm/sửa/xóa: nếu màn hình chưa tự báo gì thì hiện câu của máy chủ.
window.baoThanhCong = function (message) {
    if (!message) return;
    const batDau = Date.now();
    window.setTimeout(() => {
        if (!(window.lucThongBao >= batDau)) window.hienThongBao(message);
    }, 400);
};
