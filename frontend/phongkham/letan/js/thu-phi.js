document.addEventListener("DOMContentLoaded", () => {
    const billingApi = window.MedCareAngular.service("BillingApi");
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

    let invoices = [];
    let selectedInvoice = null;
    let currentPage = 1;
    let pageSize = Number(pageSizeSelect.value) || 25;
    let totalItems = 0;
    let isLoading = false;
    let loadFailed = false;
    let requestVersion = 0;
    let searchTimer;
    let invoiceRequestController = null;

    const invoiceValue = (item, name) => item?.[name] ?? item?.[name[0].toUpperCase() + name.slice(1)] ?? "";
    const invoiceLineItems = (item) => invoiceValue(item, "items") ?? [];
    function printSelectedInvoice(invoice, printWindow = null) {
        const items = invoiceLineItems(invoice);
        const rows = (items.length ? items : [["Tổng hóa đơn", "", "", invoiceValue(invoice, "total")]]).map((line) => Array.isArray(line)
            ? line : [invoiceValue(line, "description"), invoiceValue(line, "quantity"), money(invoiceValue(line, "unitPrice")), money(invoiceValue(line, "lineTotal"))]);
        const summary = [
            ["Mã hóa đơn", invoiceValue(invoice, "code") || invoiceValue(invoice, "id")],
            ["Bệnh nhân", invoiceValue(invoice, "patientName")],
            ["Mã bệnh nhân", invoiceValue(invoice, "patientCode") || invoiceValue(invoice, "patientId")],
            ["Ngày lập", invoiceValue(invoice, "createdAt") ? new Date(invoiceValue(invoice, "createdAt")).toLocaleString("vi-VN") : "—"],
            ["Lần khám", invoiceValue(invoice, "encounterCode") || invoiceValue(invoice, "encounterId") || "—"],
            ["Chẩn đoán", invoiceValue(invoice, "diagnosis") || "—"],
            ["Phương thức / trạng thái", `${invoiceValue(invoice, "paymentMethod") || "Chưa xác định"} · ${invoiceValue(invoice, "status") || "—"}`],
            ["Tiền khám / thuốc / dịch vụ", `${money(invoiceValue(invoice, "examinationFee"))} / ${money(invoiceValue(invoice, "medicineFee"))} / ${money(invoiceValue(invoice, "serviceFee"))}`],
            ["Giảm giá / đã thu / đã hoàn", `${money(invoiceValue(invoice, "discount"))} / ${money(invoiceValue(invoice, "paidTotal"))} / ${money(invoiceValue(invoice, "refundTotal"))}`],
            ["Công nợ còn lại", money(invoiceValue(invoice, "balanceDue"))],
            ["Tổng cộng", money(invoiceValue(invoice, "total"))]
        ];
        return printTableAsPdf("Hóa đơn thanh toán", "Yuna Clinic · Bản in hóa đơn", ["Khoản thu", "SL", "Đơn giá", "Thành tiền"], rows,
            String(invoiceValue(invoice, "code") || invoiceValue(invoice, "id") || "hoa-don"), summary, printWindow);
    }
    const money = (value) => `${Number(value ?? 0).toLocaleString("vi-VN")} đ`;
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
        // The API returns only the requested page; never filter/slice the full invoice set in the browser.
        const pageItems = invoices;
        const rows = pageItems.map((item) => {
            const status = invoiceValue(item, "status");
            const canPay = status === "Chưa thanh toán";
            const canView = status === "Đã thanh toán";
            const action = document.createElement("button");
            action.type = "button";
            action.className = "btn btn-outline btn-sm";
            action.textContent = canPay ? "Thanh toán" : canView ? "Xem / in" : "Không khả dụng";
            action.disabled = !canPay && !canView;
            setActionButtonIcon(action, canPay ? "payment" : "view", canPay ? "Thanh toán hóa đơn" : "Xem hóa đơn đã thanh toán");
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
        invoiceRequestController?.abort();
        invoiceRequestController = null;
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
        const controller = new AbortController();
        invoiceRequestController = controller;
        invoices = [];
        totalItems = 0;
        isLoading = true;
        loadFailed = false;
        renderInvoices();

        try {
            params.set("page", String(currentPage));
            params.set("pageSize", String(pageSize));
            const response = await billingApi.invoicesPage(params, { signal: controller.signal });
            if (thisRequest !== requestVersion) return;
            invoices = Array.isArray(response) ? response : response?.items ?? response?.Items ?? [];
            totalItems = Number(response?.totalItems ?? response?.TotalItems ?? invoices.length);
            isLoading = false;
            renderInvoices();
        } catch (error) {
            if (thisRequest !== requestVersion) return;
            isLoading = false;
            loadFailed = error?.name !== "AbortError";
            if (loadFailed) showApiError(error);
            renderInvoices();
        } finally {
            if (invoiceRequestController === controller) invoiceRequestController = null;
        }
    }

    async function openInvoice(invoice) {
        selectedInvoice = invoice;
        try {
            selectedInvoice = await billingApi.invoice(invoiceValue(invoice, "id"));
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
            discount: money(invoiceValue(selectedInvoice, "discount")),
            paidTotal: `${money(invoiceValue(selectedInvoice, "paidTotal"))} / ${money(invoiceValue(selectedInvoice, "refundTotal"))}`,
            balanceDue: money(invoiceValue(selectedInvoice, "balanceDue")),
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
        const status = invoiceValue(selectedInvoice, "status");
        const balance = Number(invoiceValue(selectedInvoice, "balanceDue") || invoiceValue(selectedInvoice, "total") || 0);
        const discountStatus = invoiceValue(selectedInvoice, "discountStatus");
        document.querySelector("#payInvoiceButton").hidden = status !== "Chưa thanh toán"
            || balance <= 0 || discountStatus === "Chờ duyệt";
        document.querySelector("#printInvoiceButton").hidden = false;
        document.querySelector("#approveDiscountButton").hidden = discountStatus !== "Chờ duyệt" || getCurrentRole() !== "Admin";
        document.querySelector("#refundInvoiceButton").hidden = !["Admin", "Lễ tân"].includes(getCurrentRole())
            || Number(invoiceValue(selectedInvoice, "paidTotal") || 0)
            <= Number(invoiceValue(selectedInvoice, "refundTotal") || 0);
        invoiceModal.hidden = false;
    }

    const refreshInvoices = () => { void loadInvoices(true); };
    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(refreshInvoices, 250);
    });
    statusFilter.addEventListener("change", refreshInvoices);
    fromFilter.addEventListener("change", refreshInvoices);
    toFilter.addEventListener("change", refreshInvoices);
    pageSizeSelect.addEventListener("change", () => {
        pageSize = Number(pageSizeSelect.value) || 25;
        refreshInvoices();
    });
    previousPageButton.addEventListener("click", () => {
        if (currentPage > 1) { currentPage--; void loadInvoices(); }
    });
    nextPageButton.addEventListener("click", () => {
        if (currentPage * pageSize < totalItems) { currentPage++; void loadInvoices(); }
    });

    const closeInvoiceModal = () => { invoiceModal.hidden = true; selectedInvoice = null; };
    document.querySelector("#closeInvoiceModal").addEventListener("click", closeInvoiceModal);
    document.querySelector("#printInvoiceButton").addEventListener("click", () => {
        if (!selectedInvoice || invoiceValue(selectedInvoice, "status") !== "Đã thanh toán") return;
        printSelectedInvoice(selectedInvoice);
    });

    document.querySelector("#payInvoiceButton").addEventListener("click", async () => {
        if (!selectedInvoice || Number(invoiceValue(selectedInvoice, "balanceDue") || invoiceValue(selectedInvoice, "total") || 0) <= 0) return;
        let printWindow = null;
        const method = await choosePaymentMethod("Tiền mặt", () => { printWindow = window.open("", "_blank"); });
        if (!method) return;
        try {
            if (method === "VNPAY") {
                printWindow?.close();
                const checkout = await billingApi.vnpayCheckout(invoiceValue(selectedInvoice, "id"));
                if (!checkout?.paymentUrl) throw new Error(checkout?.message || "API chưa trả về đường dẫn VNPay.");
                window.location.assign(checkout.paymentUrl);
                return;
            }

            const paymentResult = await billingApi.pay(invoiceValue(selectedInvoice, "id"), { paymentMethod: method });
            const paidInvoice = paymentResult?.invoice ?? paymentResult?.Invoice ?? paymentResult;
            selectedInvoice = paidInvoice ?? { ...selectedInvoice, paymentMethod: method };
            invoiceModal.querySelector('[data-invoice="paymentMethod"]').textContent = method;
            invoiceModal.querySelector('[data-invoice="status"]').textContent = invoiceValue(selectedInvoice, "status");
            document.querySelector("#payInvoiceButton").hidden = Number(invoiceValue(selectedInvoice, "balanceDue") || 0) <= 0;
            printSelectedInvoice(selectedInvoice, printWindow);
            document.querySelector("#printInvoiceButton").hidden = false;
            await loadInvoices();
        } catch (error) {
            printWindow?.close();
            showToast(error.message || "Không thể ghi nhận thanh toán.");
        }
    });

    document.querySelector("#approveDiscountButton").addEventListener("click", async () => {
        if (!selectedInvoice) return;
        const reason = window.prompt("Lý do duyệt khoản giảm giá:", invoiceValue(selectedInvoice, "discountReason") || "")?.trim();
        if (!reason) return;
        try {
            await billingApi.approveDiscount(invoiceValue(selectedInvoice, "id"), reason);
            await openInvoice(selectedInvoice);
            await loadInvoices();
            showToast("Đã ghi nhận người duyệt và khoản giảm giá.");
        } catch (error) { showToast(error.message); }
    });

    document.querySelector("#refundInvoiceButton").addEventListener("click", async () => {
        if (!selectedInvoice) return;
        const paid = Number(invoiceValue(selectedInvoice, "paidTotal") || 0);
        const refunded = Number(invoiceValue(selectedInvoice, "refundTotal") || 0);
        const amount = Number(window.prompt(`Số tiền hoàn (tối đa ${Math.max(0, paid - refunded).toLocaleString("vi-VN")}):`, String(paid - refunded)));
        if (!Number.isFinite(amount) || amount <= 0) return;
        const reason = window.prompt("Lý do hoàn tiền:", "")?.trim();
        if (!reason) return;
        try {
            await billingApi.refund(invoiceValue(selectedInvoice, "id"), amount, reason);
            await openInvoice(selectedInvoice);
            await loadInvoices();
            showToast("Đã ghi nhận giao dịch hoàn tiền.");
        } catch (error) { showToast(error.message); }
    });

    invoiceModal.addEventListener("click", (event) => { if (event.target === invoiceModal) closeInvoiceModal(); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !invoiceModal.hidden) closeInvoiceModal(); });

    window.addEventListener("medcare:invoice-created", () => { void loadInvoices(true); });
    const returnParams = new URLSearchParams(window.location.search);
    const paymentReturn = returnParams.get("payment");
    const returnedInvoiceId = returnParams.get("invoiceId");
    if (paymentReturn) {
        window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.hash}`);
    }
    void loadInvoices().then(async () => {
        if (!paymentReturn) return;
        let verifiedSuccess = false;
        try {
            const returnedInvoice = returnedInvoiceId ? await billingApi.invoice(returnedInvoiceId) : null;
            verifiedSuccess = paymentReturn === "success"
                && invoiceValue(returnedInvoice, "status") === "Đã thanh toán"
                && invoiceValue(returnedInvoice, "paymentMethod").toUpperCase() === "VNPAY";
            if (returnedInvoice) await openInvoice(returnedInvoice);
        } catch (error) {
            showToast(error.message || "Không thể tải lại hóa đơn sau giao dịch VNPay.");
            return;
        }
        showToast(verifiedSuccess
            ? "Thanh toán VNPay thành công. Hóa đơn đã được cập nhật."
            : "Giao dịch VNPay chưa thành công hoặc chưa xác minh được; hóa đơn chưa ghi nhận thanh toán.");
    });
});
