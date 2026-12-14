document.addEventListener("DOMContentLoaded", () => {
    mountPage("Thu phí & hóa đơn", "invoices");

    const table = document.querySelector("#invoicesTable");
    const feedback = document.querySelector("#invoiceListFeedback");
    const pagination = document.querySelector("#invoicePagination");
    const pageSummary = document.querySelector("#invoicePageSummary");
    const pageSizeSelect = document.querySelector("#invoicePageSize");
    const previousPageButton = document.querySelector("#invoicePreviousPage");
    const nextPageButton = document.querySelector("#invoiceNextPage");
    const searchInput = document.querySelector("#invoiceSearch");
    const statusFilter = document.querySelector("#invoiceStatusFilter");
    const fromFilter = document.querySelector("#invoiceFrom");
    const toFilter = document.querySelector("#invoiceTo");
    const invoiceModal = document.querySelector("#invoiceModal");
    const createModal = document.querySelector("#createInvoiceModal");

    let invoices = [];
    let selectedInvoice = null;
    let currentPage = 1;
    let pageSize = Number(pageSizeSelect.value) || 25;
    let totalItems = 0;
    let isLoading = false;
    let loadFailed = false;
    let requestVersion = 0;
    let searchTimer;

    const invoiceValue = (item, name) => item?.[name] ?? item?.[name[0].toUpperCase() + name.slice(1)] ?? "";
    const localDayBoundary = (value, nextDay = false) => {
        if (!value) return "";
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(year, month - 1, day);
        if (nextDay) date.setDate(date.getDate() + 1);
        return date.toISOString();
    };

    function buildFilterParams() {
        const params = new URLSearchParams();
        const keyword = searchInput.value.trim();
        const status = statusFilter.value;
        const from = fromFilter.value;
        const to = toFilter.value;
        if (keyword) params.set("keyword", keyword);
        if (status) params.set("status", status);
        if (from) params.set("from", localDayBoundary(from));
        if (to) params.set("to", localDayBoundary(to, true));
        return { params, from, to };
    }

    function renderInvoices() {
        const rows = invoices.map((item) => {
            const action = document.createElement("button");
            action.type = "button";
            action.className = "btn btn-outline btn-sm";
            action.textContent = "Xem chi tiết";
            setActionButtonIcon(action, "view", "Xem chi tiết hóa đơn");
            action.addEventListener("click", () => openInvoice(item));
            const createdAt = new Date(invoiceValue(item, "createdAt"));
            const row = document.createElement("tr");
            row.append(
                createCell(businessCode("HD", invoiceValue(item, "id"), invoiceValue(item, "code"), 6), { bold: true }),
                createCell(invoiceValue(item, "patientName")),
                createCell(Number.isNaN(createdAt.getTime()) ? "—" : createdAt.toLocaleDateString("vi-VN")),
                createCell(`${Number(invoiceValue(item, "total") || 0).toLocaleString("vi-VN")} đ`),
                createCell("", { node: statusBadge(invoiceValue(item, "status")) }),
                createCell("", { node: action })
            );
            return row;
        });

        fillTable(table, ["Mã hóa đơn", "Bệnh nhân", "Ngày lập", "Tổng tiền", "Trạng thái", "Thao tác"], rows);
        const dateRangeInvalid = Boolean(fromFilter.value && toFilter.value && fromFilter.value > toFilter.value);
        if (feedback) {
            feedback.hidden = rows.length > 0;
            feedback.textContent = dateRangeInvalid
                ? "Ngày bắt đầu không thể sau ngày kết thúc."
                : isLoading ? "Đang tải danh sách hóa đơn…"
                    : loadFailed ? "Không tải được hóa đơn. Hãy kiểm tra kết nối API."
                        : "Không có hóa đơn phù hợp với bộ lọc.";
        }

        const pageCount = Math.max(1, Math.ceil(totalItems / pageSize));
        const first = totalItems ? (currentPage - 1) * pageSize + 1 : 0;
        const last = Math.min(currentPage * pageSize, totalItems);
        pageSummary.textContent = totalItems
            ? `${first}–${last} / ${totalItems.toLocaleString("vi-VN")} hóa đơn`
            : "0 hóa đơn";
        previousPageButton.disabled = currentPage <= 1 || isLoading;
        nextPageButton.disabled = currentPage >= pageCount || isLoading;
        pagination.hidden = totalItems === 0;
    }

    async function loadInvoices(resetPage = false) {
        if (resetPage) currentPage = 1;
        const { params, from, to } = buildFilterParams();
        if (from && to && from > to) {
            requestVersion++;
            invoices = [];
            totalItems = 0;
            isLoading = false;
            loadFailed = false;
            renderInvoices();
            return;
        }

        const thisRequest = ++requestVersion;
        params.set("page", String(currentPage));
        params.set("pageSize", String(pageSize));
        invoices = [];
        totalItems = 0;
        isLoading = true;
        loadFailed = false;
        renderInvoices();

        try {
            const response = await requestApi(`/invoices/page?${params}`);
            if (thisRequest !== requestVersion) return;
            invoices = response?.items ?? response?.Items ?? [];
            totalItems = Number(response?.totalItems ?? response?.TotalItems ?? 0);
            isLoading = false;
            renderInvoices();
        } catch (error) {
            if (thisRequest !== requestVersion) return;
            isLoading = false;
            loadFailed = true;
            showApiError(error);
            renderInvoices();
        }
    }

    async function openInvoice(invoice) {
        selectedInvoice = invoice;
        try {
            selectedInvoice = await requestApi(`/invoices/${encodeURIComponent(invoiceValue(invoice, "id"))}`);
        } catch {
            // Danh sách đã tải vẫn có thông tin tổng quan nếu API chi tiết lỗi.
        }
        const money = (value) => `${Number(value ?? 0).toLocaleString("vi-VN")} đ`;
        const createdAt = new Date(invoiceValue(selectedInvoice, "createdAt"));
        const values = {
            code: businessCode("HD", invoiceValue(selectedInvoice, "id"), invoiceValue(selectedInvoice, "code"), 6),
            createdAt: Number.isNaN(createdAt.getTime()) ? "—" : createdAt.toLocaleString("vi-VN"),
            patientName: invoiceValue(selectedInvoice, "patientName"),
            patientId: invoiceValue(selectedInvoice, "patientCode") || businessCode("BN", invoiceValue(selectedInvoice, "patientId"), null, 6),
            encounterId: invoiceValue(selectedInvoice, "encounterCode") || (invoiceValue(selectedInvoice, "encounterId") ? businessCode("LK", invoiceValue(selectedInvoice, "encounterId"), null, 6) : "—"),
            diagnosis: invoiceValue(selectedInvoice, "diagnosis") || "—",
            paymentMethod: invoiceValue(selectedInvoice, "paymentMethod") || "Chưa xác định",
            status: invoiceValue(selectedInvoice, "status"),
            examinationFee: money(invoiceValue(selectedInvoice, "examinationFee")),
            medicineFee: money(invoiceValue(selectedInvoice, "medicineFee")),
            serviceFee: money(invoiceValue(selectedInvoice, "serviceFee")),
            total: money(invoiceValue(selectedInvoice, "total"))
        };
        Object.entries(values).forEach(([key, value]) => {
            invoiceModal.querySelector(`[data-invoice="${key}"]`).textContent = value;
        });
        const invoiceLines = (selectedInvoice.items ?? selectedInvoice.Items ?? []).map((item) => {
            const row = document.createElement("tr");
            row.append(
                createCell(invoiceValue(item, "description")),
                createCell(invoiceValue(item, "quantity")),
                createCell(money(invoiceValue(item, "unitPrice"))),
                createCell(money(invoiceValue(item, "lineTotal")))
            );
            return row;
        });
        const emptyInvoiceRow = document.createElement("tr");
        emptyInvoiceRow.append(createCell("Không có dòng hàng hóa."), createCell(""), createCell(""), createCell(""));
        fillTable(invoiceModal.querySelector("#invoiceItemsTable"), ["Nội dung", "SL", "Đơn giá", "Thành tiền"],
            invoiceLines.length ? invoiceLines : [emptyInvoiceRow]);
        document.querySelector("#payInvoiceButton").hidden = invoiceValue(selectedInvoice, "status") === "Đã thanh toán";
        invoiceModal.hidden = false;
    }

    async function exportInvoices() {
        const button = document.querySelector("#exportInvoicesButton");
        const { params } = buildFilterParams();
        button.disabled = true;
        try {
            await downloadApiFile(`/invoices/export.xlsx?${params}`, `hoa-don-${new Date().toISOString().slice(0, 10)}.xlsx`);
            showToast("Đã tải tệp Excel theo bộ lọc hiện tại.");
        } catch (error) {
            showToast(error.message);
        } finally {
            button.disabled = false;
        }
    }

    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => loadInvoices(true), 250);
    });
    statusFilter.addEventListener("change", () => loadInvoices(true));
    fromFilter.addEventListener("change", () => loadInvoices(true));
    toFilter.addEventListener("change", () => loadInvoices(true));
    pageSizeSelect.addEventListener("change", () => {
        pageSize = Number(pageSizeSelect.value) || 25;
        loadInvoices(true);
    });
    previousPageButton.addEventListener("click", () => {
        if (currentPage > 1) { currentPage--; loadInvoices(); }
    });
    nextPageButton.addEventListener("click", () => {
        if (currentPage * pageSize < totalItems) { currentPage++; loadInvoices(); }
    });
    document.querySelector("#exportInvoicesButton").addEventListener("click", exportInvoices);

    const closeInvoiceModal = () => { invoiceModal.hidden = true; selectedInvoice = null; };
    document.querySelector("#closeInvoiceModal").addEventListener("click", closeInvoiceModal);
    document.querySelector("#printInvoiceButton").addEventListener("click", async () => {
        if (!selectedInvoice) return;
        try {
            const token = localStorage.getItem("token");
            const apiKey = localStorage.getItem("apiKey");
            const response = await fetch(`${API_BASE}/invoices/${encodeURIComponent(invoiceValue(selectedInvoice, "id"))}/pdf`, {
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    ...(apiKey ? { "X-API-Key": apiKey } : {})
                }
            });
            if (!response.ok) throw new Error("Không thể tải PDF hóa đơn.");
            const url = URL.createObjectURL(await response.blob());
            const link = document.createElement("a");
            link.href = url;
            link.download = `${invoiceValue(selectedInvoice, "code") || invoiceValue(selectedInvoice, "id")}.pdf`;
            link.click();
            URL.revokeObjectURL(url);
        } catch (error) {
            showToast(error.message);
        }
    });

    document.querySelector("#createInvoiceButton").addEventListener("click", () => { createModal.hidden = false; });
    document.querySelector("#cancelCreateInvoice").addEventListener("click", () => { createModal.hidden = true; });
    document.querySelector("#createInvoiceForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        try {
            await requestApi("/invoices", { method: "POST", body: JSON.stringify({
                patientId: values.get("patientId"),
                encounterId: values.get("encounterId"),
                examinationFee: Number(values.get("examinationFee"))
            }) });
            createModal.hidden = true;
            event.currentTarget.reset();
            showToast("Đã tạo hóa đơn.");
            await loadInvoices(true);
        } catch (error) {
            showToast(error.message || "Không thể tạo hóa đơn.");
        }
    });

    document.querySelector("#payInvoiceButton").addEventListener("click", async () => {
        if (!selectedInvoice) return;
        const method = await choosePaymentMethod();
        if (!method) return;
        try {
            await requestApi(`/invoices/${encodeURIComponent(invoiceValue(selectedInvoice, "id"))}/payment`, {
                method: "PUT", body: JSON.stringify({ paymentMethod: method })
            });
            closeInvoiceModal();
            showToast("Đã ghi nhận thanh toán.");
            await loadInvoices();
        } catch (error) {
            showToast(error.message || "Không thể ghi nhận thanh toán.");
        }
    });

    invoiceModal.addEventListener("click", (event) => { if (event.target === invoiceModal) closeInvoiceModal(); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !invoiceModal.hidden) closeInvoiceModal(); });

    loadInvoices();
});
