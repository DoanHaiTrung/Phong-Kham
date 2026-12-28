
async function loadCompletedEncounters(refreshInvoices) {
    const table=document.querySelector("#completedEncountersTable");
    if(!table)return;
    const body=table.querySelector("tbody");
    const val=(item,name)=>item?.[name]??item?.[name[0].toUpperCase()+name.slice(1)]??"";
    try{
        const items=await requestApi("/invoices/ready");
        document.querySelector("#completedEncounterCount").textContent=`${items.length} hồ sơ`;
        body.replaceChildren();
        if(!items.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=5;td.textContent="Không có hồ sơ chờ lập hóa đơn.";tr.append(td);body.append(tr);return;}
        items.forEach(item=>{
            const tr=document.createElement("tr");
            [val(item,"id"),val(item,"patientName"),val(item,"doctor"),val(item,"diagnosis")].forEach(v=>{const td=document.createElement("td");td.textContent=v||"—";tr.append(td);});
            const td=document.createElement("td"),button=document.createElement("button");
            button.type="button";button.className="btn btn-primary btn-sm";button.textContent="Lập hóa đơn";
            button.addEventListener("click",async()=>{
                button.disabled=true;
                try{
                    await requestApi("/invoices",{method:"POST",body:JSON.stringify({
                        patientId:val(item,"patientCode"),encounterId:val(item,"id"),examinationFee:0
                    })});
                    showToast("Đã lập hóa đơn theo bảng giá dịch vụ bệnh nhân đã chọn.");
                    await Promise.all([loadCompletedEncounters(refreshInvoices),refreshInvoices(true)]);
                }catch(error){showToast(error.message||"Không thể lập hóa đơn.");button.disabled=false;}
            });
            td.append(button);tr.append(td);body.append(tr);
        });
    }catch(error){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=5;td.textContent=error.message||"Không tải được hồ sơ chờ lập hóa đơn.";tr.append(td);body.replaceChildren(tr);}
}
async function loadReadyPrescriptions(refreshInvoices) {
    const getVal = (item, name) => item?.[name] ?? item?.[name[0].toUpperCase() + name.slice(1)] ?? "";
    const table = document.querySelector("#readyPrescriptionsTable");
    if (!table) return;
    const body = table.querySelector("tbody");
    try {
        const all = await requestApi("/donthuoc/choketien");
        const ready = (Array.isArray(all) ? all : []).filter(x =>
            ["Đã cấp phát", "Chưa cấp", "Chờ thuốc"].includes(getVal(x, "status"))
            && !["Đã thanh toán", "Đã thu dịch vụ"].includes(getVal(x, "paymentStatus")));
        document.querySelector("#readyPrescriptionCount").textContent = `${ready.length} đơn`;
        body.replaceChildren();
        if (!ready.length) {
            const tr=document.createElement("tr"),td=document.createElement("td");
            td.colSpan=5;td.textContent="Không có đơn thuốc chờ thu phí.";tr.append(td);body.append(tr);return;
        }
        ready.forEach(item => {
            const tr=document.createElement("tr");
            [getVal(item,"id"),getVal(item,"patientName"),getVal(item,"doctor"),getVal(item,"status")].forEach(cellValue=>{
                const td=document.createElement("td");td.textContent=cellValue==="Chờ thuốc"?"Chờ thuốc (chỉ thu dịch vụ)":cellValue||"—";tr.append(td);
            });
            const td=document.createElement("td"),button=document.createElement("button");
            button.type="button";button.className="btn btn-success btn-sm";button.textContent="Thu phí";
            button.addEventListener("click",async()=>{
                let printWindow=null;
                const method=await choosePaymentMethod("Tiền mặt",()=>{printWindow=window.open("","_blank");});
                if(!method)return;
                button.disabled=true;
                try{
                    await requestApi(`/prescriptions/${encodeURIComponent(getVal(item,"id"))}/payment`,{
                        method:"POST",body:JSON.stringify({paymentMethod:method})
                    });
                    showToast("Đã thu phí.");
                    if(printWindow)printWindow.close();
                    await Promise.all([loadCompletedEncounters(refreshInvoices),loadReadyPrescriptions(refreshInvoices),refreshInvoices(true)]);
                }catch(error){if(printWindow)printWindow.close();showToast(error.message||"Không thể thu phí.");button.disabled=false;}
            });
            td.append(button);tr.append(td);body.append(tr);
        });
    } catch(error) {
        const tr=document.createElement("tr"),td=document.createElement("td");
        td.colSpan=5;td.textContent=error.message||"Không tải được danh sách đơn thuốc.";tr.append(td);body.replaceChildren(tr);
    }
}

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
        const keyword = searchInput.value.trim().toLocaleLowerCase("vi");
        const from = fromFilter.value;
        const to = toFilter.value;
        const filtered = invoices.filter((item) => {
            const createdAt = new Date(invoiceValue(item, "createdAt"));
            const day = Number.isNaN(createdAt.getTime()) ? "" : [createdAt.getFullYear(), String(createdAt.getMonth() + 1).padStart(2, "0"), String(createdAt.getDate()).padStart(2, "0")].join("-");
            const text = [invoiceValue(item, "id"), invoiceValue(item, "code"), invoiceValue(item, "patientName"), invoiceValue(item, "patientCode")]
                .join(" ").toLocaleLowerCase("vi");
            return (!keyword || text.includes(keyword))
                && (!statusFilter.value || invoiceValue(item, "status") === statusFilter.value)
                && (!from || day >= from) && (!to || day <= to);
        });
        totalItems = filtered.length;
        const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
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
        if (resetPage) currentPage = 1;
        const { from, to } = buildFilterParams();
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
        invoices = [];
        totalItems = 0;
        isLoading = true;
        loadFailed = false;
        renderInvoices();

        try {
            const response = await requestApi("/invoices");
            if (thisRequest !== requestVersion) return;
            invoices = Array.isArray(response) ? response : response?.items ?? response?.Items ?? [];
            totalItems = invoices.length;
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
        const status = invoiceValue(selectedInvoice, "status");
        document.querySelector("#payInvoiceButton").hidden = status !== "Chưa thanh toán";
        document.querySelector("#printInvoiceButton").hidden = status !== "Đã thanh toán";
        invoiceModal.hidden = false;
    }

    const refreshLocalInvoices = () => { currentPage = 1; renderInvoices(); };
    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(refreshLocalInvoices, 150);
    });
    statusFilter.addEventListener("change", refreshLocalInvoices);
    fromFilter.addEventListener("change", refreshLocalInvoices);
    toFilter.addEventListener("change", refreshLocalInvoices);
    pageSizeSelect.addEventListener("change", () => {
        pageSize = Number(pageSizeSelect.value) || 25;
        refreshLocalInvoices();
    });
    previousPageButton.addEventListener("click", () => {
        if (currentPage > 1) { currentPage--; renderInvoices(); }
    });
    nextPageButton.addEventListener("click", () => {
        if (currentPage * pageSize < totalItems) { currentPage++; renderInvoices(); }
    });

    const closeInvoiceModal = () => { invoiceModal.hidden = true; selectedInvoice = null; };
    document.querySelector("#closeInvoiceModal").addEventListener("click", closeInvoiceModal);
    document.querySelector("#printInvoiceButton").addEventListener("click", () => {
        if (!selectedInvoice || invoiceValue(selectedInvoice, "status") !== "Đã thanh toán") return;
        printSelectedInvoice(selectedInvoice);
    });

    document.querySelector("#payInvoiceButton").addEventListener("click", async () => {
        if (!selectedInvoice || invoiceValue(selectedInvoice, "status") !== "Chưa thanh toán") return;
        let printWindow = null;
        const method = await choosePaymentMethod("Tiền mặt", () => { printWindow = window.open("", "_blank"); });
        if (!method) return;
        try {
            const paidInvoice = await requestApi(`/invoices/${encodeURIComponent(invoiceValue(selectedInvoice, "id"))}/payment`, {
                method: "PUT", body: JSON.stringify({ paymentMethod: method })
            });
            selectedInvoice = paidInvoice ?? { ...selectedInvoice, paymentMethod: method, status: "Đã thanh toán" };
            invoiceModal.querySelector('[data-invoice="paymentMethod"]').textContent = method;
            invoiceModal.querySelector('[data-invoice="status"]').textContent = "Đã thanh toán";
            document.querySelector("#payInvoiceButton").hidden = true;
            printSelectedInvoice(selectedInvoice, printWindow);
            document.querySelector("#printInvoiceButton").hidden = false;
            showToast("Đã thanh toán; hóa đơn đã được mở để in.");
            await loadInvoices();
        } catch (error) {
            printWindow?.close();
            showToast(error.message || "Không thể ghi nhận thanh toán.");
        }
    });

    invoiceModal.addEventListener("click", (event) => { if (event.target === invoiceModal) closeInvoiceModal(); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !invoiceModal.hidden) closeInvoiceModal(); });

    loadInvoices();
    loadCompletedEncounters(loadInvoices);
    loadReadyPrescriptions(loadInvoices);
});
