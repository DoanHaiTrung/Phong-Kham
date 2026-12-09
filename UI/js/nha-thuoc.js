document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Nhà thuốc & kho thuốc", "pharmacy");
    try {
        const drugs = await requestApi("/drugs");
        const rows = drugs.map((item) => {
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
                createCell(null, { node: statusBadge(item.stock < 20 ? "Sắp hết" : "Đủ hàng") })
            );
            return row;
        });
        fillTable(document.querySelector("#drugsTable"), ["Mã thuốc", "Tên thuốc", "ĐVT", "Tồn kho", "Hạn sử dụng", "Giá bán", "Trạng thái"], rows);
        setupSearch();
    } catch (error) {
        showApiError(error);
    }
});
