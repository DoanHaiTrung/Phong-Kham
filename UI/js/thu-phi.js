document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Thu phí & hóa đơn", "invoices");
    let invoices = [];
    let selectedInvoice = null;
    try {
        invoices = await requestApi("/invoices");
        const rows = invoices.map((item) => {
            const action = document.createElement("button");
            action.className = "btn light";
            action.textContent = "Xem chi tiết";
            action.addEventListener("click", () => openInvoice(item));
            const row = document.createElement("tr");
            row.append(
                createCell(businessCode("HD", item.id, item.code ?? item.maHoaDonCode, 6), { bold: true }),
                createCell(item.patientName),
                createCell(new Date(item.createdAt).toLocaleDateString("vi-VN")),
                createCell(`${item.total.toLocaleString("vi-VN")} đ`),
                createCell(null, { node: statusBadge(item.status) }),
                createCell(null, { node: action })
            );
            return row;
        });
        fillTable(document.querySelector("#invoicesTable"), ["Mã hóa đơn", "Bệnh nhân", "Ngày lập", "Tổng tiền", "Trạng thái", "Thao tác"], rows);
        setupSearch();
        document.querySelector("#exportInvoicesButton").addEventListener("click", () => exportInvoices(invoices));
    } catch (error) {
        showApiError(error);
    }

    const modal = document.querySelector("#invoiceModal");
    const closeModal = () => { modal.hidden = true; selectedInvoice = null; };
    document.querySelector("#closeInvoiceModal").addEventListener("click", closeModal);
    document.querySelector("#printInvoiceButton").addEventListener("click", () => window.print());
    modal.addEventListener("click", (event) => { if (event.target === modal) closeModal(); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !modal.hidden) closeModal(); });

    async function openInvoice(invoice) {
        selectedInvoice = invoice;
        try {
            selectedInvoice = await requestApi(`/invoices/${invoice.id}`);
        } catch {
            // Danh sách vẫn đủ thông tin cơ bản nếu endpoint chi tiết chưa được cập nhật.
        }
        const money = (value) => `${Number(value ?? 0).toLocaleString("vi-VN")} đ`;
        const values = {
            code: businessCode("HD", selectedInvoice.id, selectedInvoice.code, 6),
            createdAt: new Date(selectedInvoice.createdAt).toLocaleString("vi-VN"),
            patientName: selectedInvoice.patientName,
            patientId: selectedInvoice.patientCode || businessCode("BN", selectedInvoice.patientId, null, 6),
            encounterId: selectedInvoice.encounterCode || (selectedInvoice.encounterId ? businessCode("LK", selectedInvoice.encounterId, null, 6) : "-"),
            diagnosis: selectedInvoice.diagnosis || "-",
            paymentMethod: selectedInvoice.paymentMethod || "Chưa xác định",
            status: selectedInvoice.status,
            examinationFee: money(selectedInvoice.examinationFee),
            medicineFee: money(selectedInvoice.medicineFee),
            serviceFee: money(selectedInvoice.serviceFee),
            total: money(selectedInvoice.total)
        };
        Object.entries(values).forEach(([key, value]) => {
            modal.querySelector(`[data-invoice="${key}"]`).textContent = value;
        });
        modal.hidden = false;
    }

    function csvCell(value) {
        return `"${String(value ?? "").replaceAll('"', '""')}"`;
    }

    function exportInvoices(items) {
        const headers = ["Mã hóa đơn", "Bệnh nhân", "Ngày lập", "Tổng tiền", "Trạng thái"];
        const rows = items.map((item) => [
            businessCode("HD", item.id, item.code, 6), item.patientName,
            new Date(item.createdAt).toLocaleDateString("vi-VN"), item.total,
            item.status
        ]);
        const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
        const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `hoa-don-phong-kham-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        showToast("Đã xuất danh sách hóa đơn để mở bằng Excel.");
    }
});
