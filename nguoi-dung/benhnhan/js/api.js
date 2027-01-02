//sửa: trang bệnh nhân dùng chung bộ gọi API requestApi (common.js), không viết riêng.
async function patientApi(path, options = {}) {
    if (!localStorage.getItem("token")) {
        window.location.replace("../../dungchung/index.html");
        throw new Error("Vui lòng đăng nhập để xem hồ sơ bệnh nhân.");
    }
    return requestApi(path, options);
}
