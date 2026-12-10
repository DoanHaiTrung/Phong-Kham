document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Quản lý bệnh nhân", "patients");
    try {
        const response = await requestApi("/patients?page=1&pageSize=100");
        const rows = response.items.map((item) => {
            const patient = document.createElement("div");
            patient.className = "patient";
            const avatar = document.createElement("span");
            avatar.className = "avatar";
            avatar.textContent = initials(item.name);
            const name = document.createElement("b");
            name.textContent = item.name;
            patient.append(avatar, name);
            const history = document.createElement("span");
            history.textContent = item.history ?? "-";
            if (item.allergy) history.append(document.createElement("br"), document.createTextNode(`Dị ứng: ${item.allergy}`));
            const action = document.createElement("button");
            action.className = "btn light";
            action.textContent = "Xem hồ sơ";
            action.addEventListener("click", async () => {
                try {
                    const detail = await requestApi(`/patients/${encodeURIComponent(item.id)}`);
                    showDetailModal(`Hồ sơ bệnh nhân ${businessCode("BN", detail.id, detail.code, 6)}`, [
                        ["Họ tên", detail.name],
                        ["Ngày sinh", detail.dateOfBirth ? new Date(detail.dateOfBirth).toLocaleDateString("vi-VN") : ""],
                        ["Giới tính", detail.gender],
                        ["Số điện thoại", detail.phone],
                        ["Email", detail.email],
                        ["Địa chỉ", detail.address],
                        ["Tiền sử", detail.history],
                        ["Dị ứng", detail.allergy]
                    ]);
                } catch (error) {
                    showToast(error.message);
                }
            });
            const row = document.createElement("tr");
            row.append(
                createCell(businessCode("BN", item.id, item.code ?? item.maBenhNhanCode, 6), { bold: true }),
                createCell(null, { node: patient }),
                createCell(`${item.dateOfBirth ? new Date(item.dateOfBirth).toLocaleDateString("vi-VN") : "-"} · ${item.gender ?? "-"}`),
                createCell(item.phone ?? "-"),
                createCell(null, { node: history, className: "muted" }),
                createCell(null, { node: action })
            );
            return row;
        });
        fillTable(document.querySelector("#patientsTable"), ["Mã BN", "Bệnh nhân", "Ngày sinh", "Liên hệ", "Tiền sử / dị ứng", "Thao tác"], rows);
        setupSearch();
    } catch (error) {
        showApiError(error);
    }
});
