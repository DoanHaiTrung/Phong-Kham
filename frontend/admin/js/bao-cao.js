document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Báo cáo & thống kê", "reports");

    const form = document.querySelector("#reportFilters");
    const type = document.querySelector("#reportType");
    const chartType = document.querySelector("#chartType");
    const from = document.querySelector("#reportFrom");
    const to = document.querySelector("#reportTo");
    const period = document.querySelector("#reportPeriod");
    const invoiceStatus = document.querySelector("#invoiceStatus");
    const chart = document.querySelector("#reportChart");
    const dialog = document.querySelector("#reportDialog");
    const invoicesBody = document.querySelector("#invoiceRows");
    const metricConfig = {
        revenue: { label: "Tổng tiền đã thu", title: "Tiền đã thu theo ngày", money: true },
        paid: { label: "Tổng đã thanh toán", title: "Tiền đã thu theo ngày", money: true },
        encounters: { label: "Tổng lượt khám", title: "Lượt khám theo ngày", money: false },
        prescriptions: { label: "Tổng đơn thuốc", title: "Đơn thuốc theo ngày", money: false }
    };
    const analysisConfig = {
        "revenue-by-doctor": {
            title: "Doanh thu theo bác sĩ", columns: ["Bác sĩ", "Số hóa đơn", "Phí khám", "Tiền thuốc", "Dịch vụ", "Tổng doanh thu"],
            values: (row) => [row.label ?? row.Label, row.count ?? row.Count, row.examinationFee ?? row.ExaminationFee,
                row.medicineFee ?? row.MedicineFee, row.serviceFee ?? row.ServiceFee, row.total ?? row.Total],
            metric: (rows) => rows.reduce((sum, row) => sum + Number(row.total ?? row.Total ?? 0), 0), money: true
        },
        "revenue-by-service": {
            title: "Doanh thu theo dịch vụ", columns: ["Dịch vụ", "Số hóa đơn", "Doanh thu"],
            values: (row) => [row.label ?? row.Label, row.count ?? row.Count, row.total ?? row.Total],
            metric: (rows) => rows.reduce((sum, row) => sum + Number(row.total ?? row.Total ?? 0), 0), money: true
        },
        "no-show-rate": {
            title: "Tỷ lệ bỏ hẹn", columns: ["Ngày", "Lịch đủ điều kiện", "Không đến", "Tỷ lệ bỏ hẹn (%)"],
            values: (row) => [row.label ?? row.Label, row.count ?? row.Count, row.amount ?? row.Amount, row.rate ?? row.Rate],
            metric: (rows) => {
                const total = rows.reduce((sum, row) => sum + Number(row.count ?? row.Count ?? 0), 0);
                const missed = rows.reduce((sum, row) => sum + Number(row.amount ?? row.Amount ?? 0), 0);
                return total ? missed * 100 / total : 0;
            }, percent: true
        },
        "top-drugs": {
            title: "Top thuốc kê nhiều", columns: ["Thuốc", "Số lượng kê", "Số đơn thuốc"],
            values: (row) => [row.label ?? row.Label, row.count ?? row.Count, row.amount ?? row.Amount],
            metric: (rows) => rows.reduce((sum, row) => sum + Number(row.count ?? row.Count ?? 0), 0)
        },
        "patient-activity": {
            title: "Bệnh nhân mới / quay lại", columns: ["Nhóm bệnh nhân", "Lượt khám", "Số bệnh nhân"],
            values: (row) => [row.label ?? row.Label, row.count ?? row.Count, row.amount ?? row.Amount],
            metric: (rows) => rows.reduce((sum, row) => sum + Number(row.amount ?? row.Amount ?? 0), 0)
        }
    };
    const colors = ["#1976c8", "#22a6b3", "#f2a93b", "#9b59b6", "#e85d75", "#44aa75"];
    let reportData = {};
    let allDays = [];
    let invoicesByDay = new Map();
    let doctorRevenue = [];
    let activeAnalysisRows = [];
    const doctorRevenueCache = new Map();
    let doctorRevenueRequest = 0;
    let analysisRequest = 0;
    let reportInvoiceRows = [];

    const formatMoney = (value) => `${new Intl.NumberFormat("vi-VN").format(value || 0)} đ`;
    const formatDay = (value) => {
        const date = new Date(`${value}T00:00:00Z`);
        return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC" }).format(date);
    };
    const dateOf = (value) => {
        const day = String(value ?? "").slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
    };
    const formatDate = (value) => {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "-" : new Intl.DateTimeFormat("vi-VN").format(date);
    };
    const exportCsv = (headers, rows, filename) => {
        const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
        const content = [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
        const url = URL.createObjectURL(new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const printReportAsPdf = (title, subtitle, headers, rows, filename) => {
        const printWindow = window.open("", "_blank");
        if (!printWindow) {
            showToast("Trình duyệt đang chặn cửa sổ in. Hãy cho phép mở cửa sổ bật lên để lưu PDF.");
            return;
        }
        printWindow.opener = null;
        const escapeHtml = (value) => String(value ?? "").replace(/[&<>\"]/g, (character) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"
        })[character]);
        const heading = headers.map((value) => `<th>${escapeHtml(value)}</th>`).join("");
        const body = rows.length
            ? rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("")
            : `<tr><td colspan="${headers.length}" class="empty">Không có dữ liệu trong khoảng đã chọn.</td></tr>`;
        const page = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(filename)}</title><style>
            @page{size:A4 landscape;margin:14mm}*{box-sizing:border-box}body{font-family:Arial,"Helvetica Neue",sans-serif;color:#18243a;margin:0;font-size:11px}
            header{border-bottom:2px solid #2563eb;padding-bottom:12px;margin-bottom:18px}h1{font-size:22px;margin:0 0 6px;color:#10234a}
            p{margin:0;color:#53627b;font-size:12px}.meta{margin-top:8px;font-size:10px;color:#6b7280}
            table{width:100%;border-collapse:collapse;table-layout:auto}th{background:#eaf1ff;color:#193566;text-align:left;font-size:10px}
            th,td{border:1px solid #d6deea;padding:7px 8px;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}
            tbody tr:nth-child(even){background:#f7f9fc}.empty{text-align:center;color:#667085;padding:22px}
            footer{margin-top:14px;text-align:right;color:#718096;font-size:9px}
            @media screen{body{max-width:1100px;margin:24px auto;padding:20px}button{padding:9px 16px;margin-bottom:14px}}
            @media print{button{display:none}}
        </style></head><body><div class="document-actions"><button onclick="window.print()">In / Lưu PDF</button><button onclick="downloadWord()">Tải Word</button></div><header><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p><div class="meta">Xuất lúc ${escapeHtml(new Date().toLocaleString("vi-VN"))}</div></header><table><thead><tr>${heading}</tr></thead><tbody>${body}</tbody></table><footer>${rows.length.toLocaleString("vi-VN")} dòng dữ liệu</footer><script>function downloadWord(){const blob=new Blob([document.documentElement.outerHTML],{type:"application/msword"});const link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download="${escapeHtml(filename)}.doc";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}<\/script></body></html>`;
        printWindow.document.open();
        printWindow.document.write(page);
        printWindow.document.close();
        showToast("Đã mở tab xem trước. Người dùng có thể tự in, lưu PDF hoặc tải Word.");
    };
    const selectedDays = () => allDays.filter((day) =>
        (!from.value || day >= from.value) && (!to.value || day <= to.value));
    const effectiveDateRange = () => ({
        from: from.value || allDays[0] || "",
        to: to.value || allDays.at(-1) || ""
    });
    const selectedInvoices = (day) => invoicesByDay.get(day) ?? [];
    async function loadInvoicesForDays(startDay, endDay) {
        if (invoiceStatus.value === "Chưa thanh toán") {
            const allInvoices = await requestApi("/invoices") ?? [];
            return allInvoices.filter((invoice) => (invoice.status ?? invoice.Status) === invoiceStatus.value
                && dateOf(invoice.createdAt ?? invoice.CreatedAt) === startDay);
        }

        const query = new URLSearchParams({ from: startDay, to: endDay });
        return await requestApi(`/reports/paid-invoices?${query}`) ?? [];
    }

    async function loadInvoicesForExport() {
        const range = effectiveDateRange();
        if (invoiceStatus.value === "Đã thanh toán" && range.from && range.to) {
            const allInvoices = await requestApi("/invoices") ?? [];
            return allInvoices.filter((invoice) => (invoice.status ?? invoice.Status) === "Đã thanh toán"
                && dateOf(invoice.createdAt ?? invoice.CreatedAt) >= range.from
                && dateOf(invoice.createdAt ?? invoice.CreatedAt) <= range.to);
        }

        const allInvoices = await requestApi("/invoices") ?? [];
        return allInvoices.filter((invoice) => {
            const day = dateOf(invoice.createdAt ?? invoice.CreatedAt);
            const status = invoice.status ?? invoice.Status;
            return day && (!invoiceStatus.value || status === invoiceStatus.value)
                && (!range.from || day >= range.from) && (!range.to || day <= range.to);
        });
    }

    function invoiceExportRows(rows) {
        return rows.map((invoice) => [
            invoice.code ?? invoice.Code ?? invoice.id ?? invoice.Id,
            invoice.patientName ?? invoice.PatientName,
            invoice.patientCode ?? invoice.PatientCode ?? invoice.patientId ?? invoice.PatientId,
            formatDate(invoice.createdAt ?? invoice.CreatedAt),
            invoice.paymentMethod ?? invoice.PaymentMethod ?? "",
            invoice.status ?? invoice.Status ?? "",
            Number(invoice.examinationFee ?? invoice.ExaminationFee ?? 0),
            Number(invoice.medicineFee ?? invoice.MedicineFee ?? 0),
            Number(invoice.serviceFee ?? invoice.ServiceFee ?? 0),
            Number(invoice.total ?? invoice.Total ?? 0)
        ]);
    }

    async function openInvoiceDetail(invoice) {
        const detail = document.querySelector("#reportInvoiceDetail");
        let item = invoice;
        try { item = await requestApi(`/invoices/${invoice.id ?? invoice.Id}`) ?? invoice; } catch { /* Summary data remains available. */ }
        const money = (value) => formatMoney(Number(value ?? 0));
        const set = (id, value) => { document.querySelector(id).textContent = value || "-"; };
        set("#invoiceDetailCode", invoice.code ?? invoice.Code ?? invoice.id ?? invoice.Id);
        set("#invoiceDetailDate", formatDate(item.createdAt ?? item.CreatedAt));
        set("#invoiceDetailPatient", item.patientName ?? item.PatientName);
        set("#invoiceDetailDiagnosis", item.diagnosis ?? item.Diagnosis);
        set("#invoiceDetailExam", money(item.examinationFee ?? item.ExaminationFee));
        set("#invoiceDetailMedicine", money(item.medicineFee ?? item.MedicineFee));
        set("#invoiceDetailService", money(item.serviceFee ?? item.ServiceFee));
        set("#invoiceDetailStatus", `${item.paymentMethod ?? item.PaymentMethod ?? ""} · ${item.status ?? item.Status ?? ""}`);
        set("#invoiceDetailTotal", money(item.total ?? item.Total));
        detail.hidden = false;
        detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    async function loadReportData() {
        const dailyRows = await requestApi("/reports/daily-summary");
        reportData = {};
        invoicesByDay = new Map();
        (dailyRows ?? []).forEach((row) => {
            const day = dateOf(row.day ?? row.Day);
            if (!day) return;
            reportData[day] = {
                revenue: Number(row.revenue ?? row.Revenue ?? 0),
                paid: Number(row.paid ?? row.Paid ?? 0),
                encounters: Number(row.encounters ?? row.Encounters ?? 0),
                prescriptions: Number(row.prescriptions ?? row.Prescriptions ?? 0)
            };
        });
        allDays = Object.keys(reportData).sort();
    }

    async function loadDoctorRevenue() {
        const range = effectiveDateRange();
        const body = document.querySelector("#doctorRevenueRows");
        if (!range.from || !range.to) {
            doctorRevenue = [];
            body.replaceChildren();
            document.querySelector("#doctorRevenueEmpty").hidden = false;
            return;
        }
        const cacheKey = `${range.from}|${range.to}`;
        const requestId = ++doctorRevenueRequest;
        if (doctorRevenueCache.has(cacheKey)) {
            doctorRevenue = doctorRevenueCache.get(cacheKey);
        } else {
            const query = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
            const rows = await requestApi(`/reports/revenue-by-doctor?${query}`) ?? [];
            doctorRevenueCache.set(cacheKey, rows);
            if (requestId !== doctorRevenueRequest) return;
            doctorRevenue = rows;
        }
        if (requestId !== doctorRevenueRequest) return;
        body.replaceChildren(...doctorRevenue.map((item) => {
            const row = document.createElement("tr");
            [item.doctor ?? item.Doctor, item.invoiceCount ?? item.InvoiceCount,
                item.examinationFee ?? item.ExaminationFee, item.medicineFee ?? item.MedicineFee,
                item.serviceFee ?? item.ServiceFee, item.total ?? item.Total].forEach((value, index) => {
                const cell = document.createElement("td");
                cell.textContent = index >= 2 ? formatMoney(Number(value) || 0) : String(value ?? "-");
                row.append(cell);
            });
            return row;
        }));
        document.querySelector("#doctorRevenueEmpty").hidden = doctorRevenue.length > 0;
    }

    function isAnalysisType(value = type.value) { return Object.hasOwn(analysisConfig, value); }

    function selectedAnalysisRange() {
        const today = new Date().toISOString().slice(0, 10);
        const firstDataDay = allDays[0] || `${today.slice(0, 4)}-01-01`;
        return { from: from.value || firstDataDay, to: to.value || allDays.at(-1) || today };
    }

    function localInputDate(date) {
        const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
        return local.toISOString().slice(0, 10);
    }

    function applyReportPeriod(value) {
        if (value === "custom") return;
        const end = new Date();
        end.setHours(0, 0, 0, 0);
        const start = new Date(end);
        if (value === "week") {
            start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
        } else if (value === "quarter") {
            start.setMonth(Math.floor(start.getMonth() / 3) * 3, 1);
        } else if (value === "year") {
            start.setMonth(0, 1);
        } else {
            return;
        }
        from.value = localInputDate(start);
        to.value = localInputDate(end);
        refreshReport();
    }

    function setAnalysisMode(enabled) {
        document.querySelector("#reportMetrics").hidden = enabled;
        document.querySelector("#reportChartPanel").hidden = enabled;
        document.querySelector("#doctorRevenuePanel").hidden = enabled;
        document.querySelector("#reportMonthSummary").hidden = true;
        document.querySelector("#reportAnalysisPanel").hidden = !enabled;
        chartType.disabled = enabled;
    }

    function renderAnalysisChart(rows, config, typeName) {
        const chart = document.querySelector("#analysisChart");
        chart.replaceChildren();
        chart.className = "analysis-chart";
        const valueFor = (row) => typeName === "no-show-rate"
            ? Number(row.rate ?? row.Rate ?? 0)
            : typeName === "top-drugs"
                ? Number(row.count ?? row.Count ?? 0)
                : Number(row.total ?? row.Total ?? 0);
        const max = Math.max(...rows.map(valueFor), 1);
        rows.slice(0, 12).forEach((row, index) => {
            const labelText = String(row.label ?? row.Label ?? "-");
            const value = valueFor(row);
            const item = document.createElement("div");
            item.className = "analysis-bar-row";
            const label = document.createElement("span");
            label.className = "analysis-bar-label";
            label.textContent = labelText;
            const track = document.createElement("span");
            track.className = "analysis-bar-track";
            const bar = document.createElement("span");
            bar.className = "analysis-bar-fill";
            bar.style.width = `${Math.max(value > 0 ? 3 : 0, value / max * 100)}%`;
            bar.style.background = colors[index % colors.length];
            track.append(bar);
            const output = document.createElement("b");
            output.className = "analysis-bar-value";
            output.textContent = typeName === "no-show-rate" ? `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(value)}%`
                : config.money ? formatMoney(value) : new Intl.NumberFormat("vi-VN").format(value);
            item.append(label, track, output);
            chart.append(item);
        });
    }

    function renderAnalysisTable(rows, config) {
        const head = document.querySelector("#analysisHead");
        const body = document.querySelector("#analysisRows");
        const headerRow = document.createElement("tr");
        config.columns.forEach((value) => {
            const cell = document.createElement("th");
            cell.scope = "col";
            cell.textContent = value;
            headerRow.append(cell);
        });
        head.replaceChildren(headerRow);
        body.replaceChildren(...rows.map((row) => {
            const tr = document.createElement("tr");
            config.values(row).forEach((value, index) => {
                const cell = document.createElement("td");
                const isMoney = (type.value === "revenue-by-doctor" && index >= 2)
                    || (type.value === "revenue-by-service" && index === 2);
                const isRate = type.value === "no-show-rate" && index === 3;
                cell.textContent = index === 0 ? String(value ?? "-") : value == null ? "-"
                    : isMoney ? formatMoney(Number(value))
                        : isRate ? `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(Number(value))}%`
                            : new Intl.NumberFormat("vi-VN").format(Number(value));
                if (index > 0) cell.classList.add("number");
                tr.append(cell);
            });
            return tr;
        }));
        document.querySelector("#analysisEmpty").hidden = rows.length > 0;
        document.querySelector(".analysis-table").hidden = rows.length === 0;
    }

    async function loadAnalysisReport() {
        const currentRequest = ++analysisRequest;
        const typeName = type.value;
        const config = analysisConfig[typeName];
        const range = selectedAnalysisRange();
        const status = document.querySelector("#analysisStatus");
        activeAnalysisRows = [];
        status.hidden = false;
        status.querySelector("span").textContent = "Đang tải báo cáo…";
        status.classList.add("is-loading");
        document.querySelector("#analysisEmpty").hidden = true;
        document.querySelector(".analysis-table").hidden = true;
        try {
            const query = new URLSearchParams(range);
            const rows = await requestApi(`/reports/analysis/${typeName}?${query}`) ?? [];
            if (currentRequest !== analysisRequest) return;
            const normalizedRows = rows.map((row) => ({
                label: row.label ?? row.Label,
                count: Number(row.count ?? row.Count ?? 0),
                amount: Number(row.amount ?? row.Amount ?? 0),
                rate: Number(row.rate ?? row.Rate ?? 0),
                examinationFee: Number(row.examinationFee ?? row.ExaminationFee ?? 0),
                medicineFee: Number(row.medicineFee ?? row.MedicineFee ?? 0),
                serviceFee: Number(row.serviceFee ?? row.ServiceFee ?? 0),
                total: Number(row.total ?? row.Total ?? 0)
            }));
            activeAnalysisRows = normalizedRows;
            document.querySelector("#analysisTitle").textContent = config.title;
            document.querySelector("#analysisDescription").textContent = `${formatDay(range.from)} – ${formatDay(range.to)} · ${normalizedRows.length} dòng dữ liệu`;
            renderAnalysisTable(normalizedRows, config);
            renderAnalysisChart(normalizedRows, config, typeName);
            const primaryValue = config.metric(normalizedRows);
            document.querySelector("#metricPrimaryLabel").textContent = config.title;
            document.querySelector("#metricPrimary").textContent = config.money ? formatMoney(primaryValue)
                : config.percent ? `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(primaryValue)}%`
                    : new Intl.NumberFormat("vi-VN").format(primaryValue);
            status.hidden = true;
        } catch (error) {
            if (currentRequest !== analysisRequest) return;
            status.querySelector("span").textContent = error.message || "Không tải được báo cáo.";
            status.classList.remove("is-loading");
            showApiError(error);
        } finally {
            status.classList.remove("is-loading");
        }
    }

    function refreshReport() {
        if (isAnalysisType()) {
            setAnalysisMode(true);
            void loadAnalysisReport();
            return;
        }
        setAnalysisMode(false);
        renderReport();
        loadDoctorRevenue().catch(showApiError);
    }

    async function openDayDetail(day) {
        const data = reportData[day];
        if (!data) return;

        document.querySelector("#reportMonthSummary").hidden = false;
        document.querySelector("#monthSummaryTitle").textContent = `Chi tiết ngày ${formatDay(day)}`;
        document.querySelector("#monthRevenue").textContent = formatMoney(data.revenue);
        document.querySelector("#monthEncounters").textContent = data.encounters;
        document.querySelector("#monthPrescriptions").textContent = data.prescriptions;
        document.querySelector("#monthPaid").textContent = formatMoney(data.paid);

        document.querySelector("#detailTitle").textContent = `Chi tiết ngày ${formatDay(day)}`;
        const range = effectiveDateRange();
        document.querySelector("#detailSubtitle").textContent = `${metricConfig[type.value].label} · Bộ lọc ${formatDay(range.from)} – ${formatDay(range.to)}`;
        document.querySelector("#detailRevenue").textContent = formatMoney(data.revenue);
        document.querySelector("#detailEncounters").textContent = data.encounters;
        document.querySelector("#detailPrescriptions").textContent = data.prescriptions;
        document.querySelector("#detailPaid").textContent = formatMoney(data.paid);

        if (!invoicesByDay.has(day)) {
            try { invoicesByDay.set(day, await loadInvoicesForDays(day, day)); }
            catch (error) { showApiError(error); invoicesByDay.set(day, []); }
        }
        const rows = selectedInvoices(day);
        document.querySelector("#invoiceCount").textContent = `${rows.length} hóa đơn`;
        document.querySelector("#invoiceEmpty").hidden = rows.length > 0;
        document.querySelector(".report-invoice-table").hidden = rows.length === 0;
        invoicesBody.replaceChildren();
        rows.forEach((invoice) => {
            const row = document.createElement("tr");
            const values = [
                invoice.code ?? invoice.Code ?? invoice.id ?? invoice.Id,
                formatDate(invoice.createdAt ?? invoice.CreatedAt),
                invoice.patientName ?? invoice.PatientName,
                invoice.diagnosis ?? invoice.Diagnosis,
                invoice.paymentMethod ?? invoice.PaymentMethod,
                invoice.status ?? invoice.Status
            ];
            values.forEach((value) => {
                const cell = document.createElement("td");
                cell.textContent = value || "-";
                row.append(cell);
            });
            const amount = document.createElement("td");
            amount.className = "number";
            amount.textContent = formatMoney(Number(invoice.total ?? invoice.Total ?? 0));
            row.append(amount);
            const actionCell = document.createElement("td");
            const action = document.createElement("button");
            action.type = "button";
            action.className = "btn btn-outline btn-sm invoice-detail-action";
            action.textContent = "Xem chi tiết";
            setActionButtonIcon(action, "view", "Xem chi tiết hóa đơn");
            action.addEventListener("click", () => openInvoiceDetail(invoice));
            actionCell.append(action);
            row.append(actionCell);
            invoicesBody.append(row);
        });
        document.querySelector("#reportInvoiceDetail").hidden = true;

        const summary = document.querySelector("#reportMonthSummary");
        summary.scrollIntoView({ behavior: "smooth", block: "start" });

        chart.querySelectorAll("[data-day]").forEach((item) => item.classList.toggle("selected", item.dataset.day === day));
    }

    function renderColumn(entries, max) {
        chart.className = "chart report-chart column-chart";
        entries.forEach(([day, data], index) => {
            const value = metricConfig[type.value].money ? formatMoney(data[type.value]) : String(data[type.value]);
            const bar = document.createElement("button");
            bar.className = "bar";
            bar.type = "button";
            bar.dataset.day = day;
            bar.setAttribute("aria-label", `${formatDay(day)}: ${value}. Bấm để xem chi tiết.`);
            bar.style.height = `${Math.max(56, (data[type.value] / max) * 185)}px`;
            bar.style.background = `linear-gradient(180deg, ${colors[index % colors.length]} 0%, ${colors[index % colors.length]} 54%, #176fc2 100%)`;
            const label = document.createElement("span");
            label.className = "bar-value";
            label.textContent = value;
            const monthLabel = document.createElement("span");
            monthLabel.className = "bar-month";
            monthLabel.textContent = formatDay(day);
            bar.append(label, monthLabel);
            bar.addEventListener("click", () => { void openDayDetail(day); });
            chart.append(bar);
        });
    }

    function renderLine(entries, max) {
        chart.className = "report-visual line-chart";
        const track = document.createElement("div");
        track.className = "line-track";
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("preserveAspectRatio", "none");
        const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        line.setAttribute("points", entries.map(([, data], index) => `${entries.length === 1 ? 50 : index / (entries.length - 1) * 100},${100 - Math.max(5, data[type.value] / max * 88)}`).join(" "));
        line.setAttribute("fill", "none");
        line.setAttribute("stroke", "#287fd4");
        line.setAttribute("stroke-width", "1.5");
        line.setAttribute("vector-effect", "non-scaling-stroke");
        svg.append(line);
        track.append(svg);
        entries.forEach(([day, data], index) => {
            const point = document.createElement("button");
            point.className = "line-point";
            point.type = "button";
            point.dataset.day = day;
            point.title = `${formatDay(day)}: ${data[type.value]}`;
            point.style.left = `${entries.length === 1 ? 50 : index / (entries.length - 1) * 100}%`;
            point.style.bottom = `${Math.max(5, data[type.value] / max * 88)}%`;
            point.style.background = colors[index % colors.length];
            point.addEventListener("click", () => { void openDayDetail(day); });
            const label = document.createElement("span");
            label.textContent = formatDay(day);
            point.append(label);
            track.append(point);
        });
        chart.append(track);
    }

    function renderPie(entries, doughnut) {
        chart.className = `report-visual pie-chart ${doughnut ? "doughnut-chart" : ""}`;
        const total = entries.reduce((sum, [, data]) => sum + data[type.value], 0) || 1;
        let offset = 0;
        const segments = entries.map(([, data], index) => {
            const end = offset + data[type.value] / total * 360;
            const segment = `${colors[index % colors.length]} ${offset}deg ${end}deg`;
            offset = end;
            return segment;
        });
        const pie = document.createElement("div");
        pie.className = "pie-visual";
        pie.style.background = `conic-gradient(${segments.join(", ")})`;
        chart.append(pie);
        const legend = document.createElement("div");
        legend.className = "pie-legend";
        entries.forEach(([day, data], index) => {
            const item = document.createElement("button");
            item.type = "button";
            item.className = "pie-legend-item";
            item.dataset.day = day;
            const dot = document.createElement("i");
            dot.style.background = colors[index % colors.length];
            const monthLabel = document.createElement("span");
            monthLabel.textContent = formatDay(day);
            const amount = document.createElement("b");
            amount.textContent = metricConfig[type.value].money ? formatMoney(data[type.value]) : data[type.value];
            item.append(dot, monthLabel, amount);
            item.addEventListener("click", () => { void openDayDetail(day); });
            legend.append(item);
        });
        chart.append(legend);
    }

    function renderChart(entries) {
        chart.replaceChildren();
        if (chartType.value !== "column") document.querySelector("#reportMonthSummary").hidden = true;
        if (!entries.length) {
            chart.className = "chart report-chart column-chart";
            const empty = document.createElement("p");
            empty.className = "report-empty";
            empty.textContent = "Không có dữ liệu trong khoảng thời gian đã chọn.";
            chart.append(empty);
            return;
        }
        const max = Math.max(...entries.map(([, data]) => data[type.value]), 1);
        if (chartType.value === "line") renderLine(entries, max);
        else if (chartType.value === "pie") renderPie(entries, false);
        else if (chartType.value === "doughnut") renderPie(entries, true);
        else renderColumn(entries, max);
    }

    function renderReport() {
        const entries = selectedDays().map((day) => [day, reportData[day]]);
        const totals = entries.reduce((result, [, data]) => ({
            revenue: result.revenue + data.revenue,
            paid: result.paid + data.paid,
            encounters: result.encounters + data.encounters,
            prescriptions: result.prescriptions + data.prescriptions
        }), { revenue: 0, paid: 0, encounters: 0, prescriptions: 0 });
        const config = metricConfig[type.value];
        document.querySelector("#metricPrimaryLabel").textContent = config.label;
        document.querySelector("#metricPrimary").textContent = config.money ? formatMoney(totals[type.value]) : totals[type.value];
        document.querySelector("#metricPrimaryNote").textContent = `${entries.length} ngày có dữ liệu`;
        document.querySelector("#metricEncounters").textContent = totals.encounters;
        document.querySelector("#metricPrescriptions").textContent = totals.prescriptions;
        document.querySelector("#metricPaid").textContent = formatMoney(totals.paid);
        document.querySelector("#chartTitle").textContent = config.title;
        document.querySelector("#chartRange").textContent = entries.length ? `${formatDay(entries[0][0])} - ${formatDay(entries.at(-1)[0])}` : "Không có dữ liệu";
        renderChart(entries);
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (from.value && to.value && from.value > to.value) [from.value, to.value] = [to.value, from.value];
        refreshReport();
    });
    period.addEventListener("change", () => applyReportPeriod(period.value));
    from.addEventListener("change", () => { period.value = "custom"; });
    to.addEventListener("change", () => { period.value = "custom"; });
    type.addEventListener("change", refreshReport);
    chartType.addEventListener("change", () => isAnalysisType() ? void loadAnalysisReport() : renderReport());
    document.querySelector("#resetReportFilters").addEventListener("click", () => {
        type.value = "revenue";
        chartType.value = "column";
        period.value = "custom";
        from.value = "";
        to.value = "";
        invoiceStatus.value = "";
        refreshReport();
    });
    document.querySelector("#closeReportDialog").addEventListener("click", () => dialog.close());
    document.querySelector("#closeInvoiceDetail").addEventListener("click", () => { document.querySelector("#reportInvoiceDetail").hidden = true; });
    document.querySelector("#retryAnalysis").addEventListener("click", () => { void loadAnalysisReport(); });
    document.querySelectorAll("[data-analysis-export]").forEach((button) => button.addEventListener("click", async () => {
        if (!isAnalysisType()) return;
        const range = selectedAnalysisRange();
        const format = button.dataset.analysisExport;
        const config = analysisConfig[type.value];
        const rows = activeAnalysisRows.map(config.values);
        const filename = `${type.value}-${range.from}-${range.to}`;
        if (format === "xlsx") {
            const exportButton = button;
            exportButton.disabled = true;
            try {
                const query = new URLSearchParams(range);
                const blob = await window.requestApiBlob(`/reports/analysis/${type.value}/export?${query}`);
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = `${filename}.xlsx`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch (error) {
                showToast(error.message || "Không xuất được tệp Excel.");
            } finally {
                exportButton.disabled = false;
            }
            return;
        }
        if (format === "csv") {
            exportCsv(config.columns, rows, `${filename}.csv`);
            return;
        }
        const formattedRows = rows.map((row) => row.map((value, index) => {
            if (value == null) return "—";
            if (index === 0) return String(value);
            if ((type.value === "revenue-by-doctor" && index >= 2) || (type.value === "revenue-by-service" && index === 2)) return formatMoney(Number(value));
            if (type.value === "no-show-rate" && index === 3) return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(Number(value))}%`;
            return new Intl.NumberFormat("vi-VN").format(Number(value));
        }));
        printReportAsPdf(config.title, `${formatDay(range.from)} – ${formatDay(range.to)}`, config.columns, formattedRows, filename);
    }));
    document.querySelector("#exportDoctorCsv").addEventListener("click", () => {
        const range = effectiveDateRange();
        if (!range.from || !range.to) return;
        const headers = ["Bác sĩ", "Số hóa đơn", "Phí khám", "Tiền thuốc", "Dịch vụ", "Tổng doanh thu"];
        const rows = doctorRevenue.map((item) => [item.doctor ?? item.Doctor, item.invoiceCount ?? item.InvoiceCount,
            item.examinationFee ?? item.ExaminationFee, item.medicineFee ?? item.MedicineFee,
            item.serviceFee ?? item.ServiceFee, item.total ?? item.Total]);
        exportCsv(headers, rows, `doanh-thu-bacsi-${range.from}-${range.to}.csv`);
    });
    document.querySelector("#exportDoctorRevenue").addEventListener("click", async (event) => {
        const range = effectiveDateRange();
        if (!range.from || !range.to) return;
        const button = event.currentTarget;
        button.disabled = true;
        try {
            const query = new URLSearchParams(range);
            const blob = await window.requestApiBlob(`/reports/analysis/revenue-by-doctor/export?${query}`);
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `doanh-thu-bacsi-${range.from}-${range.to}.xlsx`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
            showToast(error.message || "Không xuất được tệp Excel.");
        } finally {
            button.disabled = false;
        }
    });
    document.querySelector("#printDoctorRevenue").addEventListener("click", () => {
        const range = effectiveDateRange();
        if (!range.from || !range.to) return;
        const headers = ["Bác sĩ", "Số hóa đơn", "Phí khám", "Tiền thuốc", "Dịch vụ", "Tổng doanh thu"];
        const rows = doctorRevenue.map((item) => [item.doctor ?? item.Doctor, item.invoiceCount ?? item.InvoiceCount,
            item.examinationFee ?? item.ExaminationFee, item.medicineFee ?? item.MedicineFee,
            item.serviceFee ?? item.ServiceFee, item.total ?? item.Total]).map((row) => row.map((value, index) =>
            index >= 2 ? formatMoney(Number(value ?? 0)) : String(value ?? "—")));
        printReportAsPdf("Doanh thu theo bác sĩ", `${formatDay(range.from)} – ${formatDay(range.to)}`, headers, rows,
            `doanh-thu-bacsi-${range.from}-${range.to}`);
    });
    invoiceStatus.addEventListener("change", () => {
        invoicesByDay.clear();
        if (["revenue", "paid"].includes(type.value)) void refreshReport();
    });
    document.querySelector("#exportReportInvoices").addEventListener("click", async () => {
        const button = document.querySelector("#exportReportInvoices");
        button.disabled = true;
        try {
            const range = effectiveDateRange();
            const query = new URLSearchParams();
            if (range.from) query.set("from", range.from);
            if (range.to) query.set("to", range.to);
            if (invoiceStatus.value) query.set("status", invoiceStatus.value);
            const blob = await window.requestApiBlob(`/reports/invoices/export?${query}`);
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `hoa-don-${invoiceStatus.value ? "loc" : "tat-ca"}-${range.from || "tat-ca"}-${range.to || "tat-ca"}.xlsx`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
            showToast(error.message || "Không thể xuất danh sách hóa đơn.");
        } finally {
            button.disabled = false;
        }
    });
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });

    try {
        await loadReportData();
        refreshReport();
    } catch (error) {
        showApiError(error);
    }
});
