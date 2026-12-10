document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Nhà thuốc & kho thuốc", "pharmacy");
    try {
        const drugs = await requestApi("/drugs");
        const rows = drugs.map((item) => {
            const action = document.createElement("button");
            action.className = "btn light";
            action.textContent = "Xem chi tiết";
            action.addEventListener("click", async () => {
                try {
                    const detail = await requestApi(`/drugs/${encodeURIComponent(item.id)}`);
                    showDetailModal(`Chi tiết thuốc ${businessCode("TH", detail.id, detail.code, 6)}`, [
                        ["Tên thuốc", detail.name],
                        ["Hoạt chất", detail.activeIngredient],
                        ["Hàm lượng", detail.strength],
                        ["Đơn vị tính", detail.unit],
                        ["Tồn kho", detail.stock],
                        ["Hạn sử dụng", detail.expiryDate ? new Date(detail.expiryDate).toLocaleDateString("vi-VN") : ""],
                        ["Đơn giá", `${Number(detail.price ?? 0).toLocaleString("vi-VN")} đ`],
                        ["Trạng thái", detail.isActive ? "Đang hoạt động" : "Ngừng hoạt động"]
                    ]);
                } catch (error) {
                    showToast(error.message);
                }
            });
            const stock = document.createElement("b");
            stock.textContent = item.stock;
            if (item.stock < 20) stock.className = "danger-text";
            const row = document.createElement("tr");
            row.append(
                createCell(businessCode("TH", item.id, item.code ?? item.maThuocCode, 6), { bold: true }),
                createCell(item.name),
                createCell(item.unit),
                createCell(null, { node: stock }),
                createCell(item.expiryDate ? new Date(item.expiryDate).toLocaleDateString("vi-VN") : "-"),
                createCell(`${item.price.toLocaleString("vi-VN")} đ`),
                createCell(null, { node: statusBadge(item.stock < 20 ? "Sắp hết" : "Đủ hàng") }),
                createCell(null, { node: action })
            );
            return row;
        });
        fillTable(document.querySelector("#drugsTable"), ["Mã thuốc", "Tên thuốc", "ĐVT", "Tồn kho", "Hạn sử dụng", "Giá bán", "Trạng thái", "Thao tác"], rows);
        setupSearch();
    } catch (error) {
        showApiError(error);
    }
});
