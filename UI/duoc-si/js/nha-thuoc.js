document.addEventListener("DOMContentLoaded", async () => {
    document.querySelector("#exportDrugsButton")?.addEventListener("click", async () => {
        try { await downloadApiFile("/drugs/export.xlsx", `danh-muc-thuoc-${new Date().toISOString().slice(0, 10)}.xlsx`); }
        catch (error) { showToast(error.message); }
    });
    mountPage("Nhà thuốc & kho thuốc", "pharmacy");
    try {
        const [drugs, prescriptions] = await Promise.all([
            requestApi("/drugs"),
            requestApi("/prescriptions")
        ]);
        renderPrescriptions(prescriptions);
        document.querySelector("#drugSearch").addEventListener("input", (event) => {
            const query = event.target.value.trim().toLocaleLowerCase();
            document.querySelectorAll("#drugsTable tbody tr").forEach((row) => {
                row.hidden = !row.innerText.toLocaleLowerCase().includes(query);
            });
        });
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

function renderPrescriptions(prescriptions) {
    const rows = prescriptions.map((item) => {
        const viewButton = document.createElement("button");
        viewButton.type = "button"; viewButton.className = "btn light"; viewButton.textContent = "Xem đơn";
        viewButton.addEventListener("click", () => openPharmacyPrescription(item.id));
        const payButton = document.createElement("button");
        payButton.type = "button"; payButton.className = "btn"; payButton.textContent = "Thanh toán & in hóa đơn";
        const settled = ["Đã thanh toán", "Đã cấp phát"].includes(item.status);
        payButton.disabled = settled;
        if (settled) payButton.textContent = item.status;
        payButton.addEventListener("click", () => settlePharmacyPrescription(item.id));
        const actions = document.createElement("div"); actions.className = "pharmacy-prescription-actions";
        actions.append(viewButton, payButton);
        const row = document.createElement("tr");
        row.append(
            createCell(businessCode("DT", item.id, item.code, 6), { bold: true }),
            createCell(item.patientName), createCell(item.patientCode),
            createCell(new Date(item.prescribedAt).toLocaleDateString("vi-VN")),
            createCell(item.doctor), createCell(item.diagnosis || "-"),
            createCell("", { node: statusBadge(item.status) }), createCell("", { node: actions })
        );
        return row;
    });
    fillTable(document.querySelector("#prescriptionsTable"),
        ["Mã đơn", "Bệnh nhân", "Mã BN", "Ngày kê", "Bác sĩ", "Chẩn đoán", "Trạng thái", "Thao tác"], rows);
}

async function openPharmacyPrescription(id) {
    try {
        const prescription = await requestApi("/prescriptions/" + encodeURIComponent(id));
        const money = (amount) => Number(amount ?? 0).toLocaleString("vi-VN") + " đ";
        const lines = prescription.items.map((item) =>
            item.drugName + " " + (item.strength || "") + ": " + item.quantity + " " + item.unit
            + ", " + money(item.price) + " / đơn vị; " + item.dosage + ", " + item.route + ", " + item.days + " ngày");
        const medicineTotal = prescription.items.reduce((sum, item) => sum + Number(item.price ?? 0) * item.quantity, 0);
        showDetailModal("Đơn thuốc " + businessCode("DT", prescription.id, prescription.code, 6), [
            ["Bệnh nhân", prescription.patientName + " (" + prescription.patientCode + ")"],
            ["Lượt khám", prescription.encounterId], ["Bác sĩ", prescription.doctor],
            ["Chẩn đoán", prescription.diagnosis || "-"], ["Tình trạng", prescription.status],
            ["Thuốc", lines.join("\n") || "Không có thuốc"], ["Tiền thuốc tạm tính", money(medicineTotal)]
        ]);
    } catch (error) { showToast(error.message); }
}

async function settlePharmacyPrescription(id) {
    try {
        const prescription = await requestApi("/prescriptions/" + encodeURIComponent(id));
        if (["Đã thanh toán", "Đã cấp phát"].includes(prescription.status)) {
            showToast("Đơn thuốc đã được thanh toán.");
            return;
        }
        const medicineTotal = prescription.items.reduce((sum, item) => sum + Number(item.price ?? 0) * item.quantity, 0);
        const money = (amount) => Number(amount ?? 0).toLocaleString("vi-VN") + " đ";
        if (!window.confirm("Bệnh nhân: " + prescription.patientName
            + "\nTiền thuốc tạm tính: " + money(medicineTotal)
            + "\nPhí khám/dịch vụ (nếu có) sẽ theo bảng giá hiện hành."
            + "\nHệ thống sẽ ghi nhận thanh toán và cấp phát thuốc. Tiếp tục?")) return;
        const paymentMethod = window.prompt("Phương thức thanh toán (Tiền mặt/Chuyển khoản):", "Tiền mặt");
        if (!paymentMethod?.trim()) return;
        const result = await requestApi("/prescriptions/" + encodeURIComponent(id) + "/payment", {
            method: "POST", body: JSON.stringify({ paymentMethod: paymentMethod.trim() })
        });
        await downloadApiFile("/invoices/" + encodeURIComponent(result.invoiceId) + "/pdf", result.invoiceId + ".pdf");
        showToast("Đã thanh toán, cấp phát và tải hóa đơn PDF.");
        window.setTimeout(() => window.location.reload(), 1000);
    } catch (error) { showToast(error.message); }
}
