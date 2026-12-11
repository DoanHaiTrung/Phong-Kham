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
        document.querySelector("#exportInvoicesButton").addEventListener("click", exportInvoices);
    } catch (error) {
        showApiError(error);
    }

    const modal = document.querySelector("#invoiceModal");
    const closeModal = () => { modal.hidden = true; selectedInvoice = null; };
    document.querySelector("#closeInvoiceModal").addEventListener("click", closeModal);
    document.querySelector("#printInvoiceButton").addEventListener("click", async () => {
        if (!selectedInvoice) return;
        try {
            const token = localStorage.getItem("token");
            const response = await fetch(API_BASE + "/invoices/" + selectedInvoice.id + "/pdf", {
                headers: { ...(token ? { Authorization: "Bearer " + token } : {}) }
            });
            if (!response.ok) throw new Error("Không thể tải PDF hóa đơn.");
            const url = URL.createObjectURL(await response.blob());
            const link = document.createElement("a"); link.href = url;
            link.download = (selectedInvoice.code || selectedInvoice.id) + ".pdf"; link.click();
            URL.revokeObjectURL(url);
        } catch (error) { showToast(error.message); }
    });
    const createModal = document.querySelector("#createInvoiceModal");
    document.querySelector("#createInvoiceButton").addEventListener("click", () => { createModal.hidden = false; });
    document.querySelector("#cancelCreateInvoice").addEventListener("click", () => { createModal.hidden = true; });
    document.querySelector("#createInvoiceForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        try {
            await requestApi("/invoices", { method: "POST", body: JSON.stringify({
                patientId: values.get("patientId"), encounterId: values.get("encounterId"),
                examinationFee: Number(values.get("examinationFee"))
            }) });
            window.location.reload();
        } catch (error) { showToast(error.message || "KhÃ´ng thá»ƒ táº¡o hÃ³a Ä‘Æ¡n."); }
    });
    document.querySelector("#payInvoiceButton").addEventListener("click", async () => {
        if (!selectedInvoice) return;
        const method = window.prompt("PhÆ°Æ¡ng thá»©c thanh toÃ¡n (VÃ­ dá»¥: Tiá»n máº·t, Chuyá»ƒn khoáº£n):", "Tiá»n máº·t");
        if (!method?.trim()) return;
        try {
            await requestApi(`/invoices/${selectedInvoice.id}/payment`, { method: "PUT", body: JSON.stringify({ paymentMethod: method.trim() }) });
            window.location.reload();
        } catch (error) { showToast(error.message || "KhÃ´ng thá»ƒ ghi nháº­n thanh toÃ¡n."); }
    });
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
        const invoiceLines = (selectedInvoice.items || []).map((item) => {
            const row = document.createElement("tr");
            row.append(createCell(item.description), createCell(item.quantity),
                createCell(`${Number(item.unitPrice ?? 0).toLocaleString("vi-VN")} đ`),
                createCell(`${Number(item.lineTotal ?? 0).toLocaleString("vi-VN")} đ`));
            return row;
        });
        const emptyInvoiceRow = document.createElement("tr");
        emptyInvoiceRow.append(createCell("Không có dòng hàng hóa."), createCell(""), createCell(""), createCell(""));
        fillTable(modal.querySelector("#invoiceItemsTable"), ["Nội dung", "SL", "Đơn giá", "Thành tiền"],
            invoiceLines.length ? invoiceLines : [emptyInvoiceRow]);
        document.querySelector("#payInvoiceButton").hidden = selectedInvoice.status === "Đã thanh toán";
        modal.hidden = false;
    }

    function exportInvoices() {
        const apiKey = localStorage.getItem("apiKey");
        const token = localStorage.getItem("token");
        fetch(`${API_BASE}/invoices/export.xlsx`, {
            headers: {
                ...(apiKey ? { "X-API-Key": apiKey } : {}),
                ...(token ? { Authorization: `Bearer ${token}` } : {})
            }
        }).then(async (response) => {
            if (!response.ok) throw new Error("Không thể xuất danh sách Excel.");
            const url = URL.createObjectURL(await response.blob());
            const link = document.createElement("a");
            link.href = url;
            link.download = `hoa-don-${new Date().toISOString().slice(0, 10)}.xlsx`;
            link.click();
            URL.revokeObjectURL(url);
            showToast("Đã tải tệp Excel.");
        }).catch((error) => showToast(error.message));
    }
});
