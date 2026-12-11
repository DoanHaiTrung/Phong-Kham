document.addEventListener("DOMContentLoaded", async () => {
    mountPage("Báo cáo & thống kê", "reports");

    const form = document.querySelector("#reportFilters");
    const type = document.querySelector("#reportType");
    const chartType = document.querySelector("#chartType");
    const from = document.querySelector("#reportFrom");
    const to = document.querySelector("#reportTo");
    const chart = document.querySelector("#reportChart");
    const dialog = document.querySelector("#reportDialog");
    const invoicesBody = document.querySelector("#invoiceRows");
    const metricConfig = {
        revenue: { label: "Tổng doanh thu", title: "Doanh thu theo ngày", money: true },
        paid: { label: "Tổng đã thanh toán", title: "Tiền đã thu theo ngày", money: true },
        encounters: { label: "Tổng lượt khám", title: "Lượt khám theo ngày", money: false },
        prescriptions: { label: "Tổng đơn thuốc", title: "Đơn thuốc theo ngày", money: false }
    };
    const colors = ["#1976c8", "#22a6b3", "#f2a93b", "#9b59b6", "#e85d75", "#44aa75"];
    let invoices = [];
    let reportData = {};
    let doctorRevenue = [];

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
    const statusIsPaid = (status) => /đã thanh toán|da thanh toan|paid/i.test(status ?? "");
    const selectedDays = () => {
        const keys = Object.keys(reportData).sort();
        return keys.filter((day) => day >= from.value && day <= to.value);
    };
    const selectedInvoices = (day) => invoices
        .filter((invoice) => dateOf(invoice.createdAt ?? invoice.CreatedAt) === day)
        .filter((invoice) => type.value !== "paid" || statusIsPaid(invoice.status ?? invoice.Status));
    const invoicesInRange = () => invoices.filter((invoice) => {
        const day = dateOf(invoice.createdAt ?? invoice.CreatedAt);
        return day >= from.value && day <= to.value;
    }).filter((invoice) => type.value !== "paid" || statusIsPaid(invoice.status ?? invoice.Status));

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
        const [invoiceRows, encounterRows, prescriptionRows] = await Promise.all([
            requestApi("/invoices"),
            requestApi("/encounters"),
            requestApi("/prescriptions")
        ]);
        invoices = invoiceRows ?? [];
        reportData = {};

        const ensureDay = (day) => reportData[day] ??= { revenue: 0, paid: 0, encounters: 0, prescriptions: 0 };
        invoices.forEach((invoice) => {
            const day = dateOf(invoice.createdAt ?? invoice.CreatedAt);
            if (!day) return;
            const data = ensureDay(day);
            const total = Number(invoice.total ?? invoice.Total ?? 0);
            data.revenue += total;
            if (statusIsPaid(invoice.status ?? invoice.Status)) data.paid += total;
        });
        (encounterRows ?? []).forEach((encounter) => {
            const day = dateOf(encounter.examinedAt ?? encounter.ExaminedAt);
            if (day) ensureDay(day).encounters++;
        });
        (prescriptionRows ?? []).forEach((prescription) => {
            const day = dateOf(prescription.prescribedAt ?? prescription.PrescribedAt);
            if (day) ensureDay(day).prescriptions++;
        });

        const allDays = Object.keys(reportData).sort();
        if (allDays.length) {
            from.value = allDays[0];
            to.value = allDays.at(-1);
        }
    }

    async function loadDoctorRevenue() {
        if (!from.value || !to.value) return;
        const query = `from=${encodeURIComponent(from.value)}&to=${encodeURIComponent(to.value)}`;
        doctorRevenue = await requestApi(`/reports/revenue-by-doctor?${query}`) ?? [];
        const body = document.querySelector("#doctorRevenueRows");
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

    function openDayDetail(day) {
        const data = reportData[day];
        if (!data) return;

        document.querySelector("#reportMonthSummary").hidden = false;
        document.querySelector("#monthSummaryTitle").textContent = `Chi tiết ngày ${formatDay(day)}`;
        document.querySelector("#monthRevenue").textContent = formatMoney(data.revenue);
        document.querySelector("#monthEncounters").textContent = data.encounters;
        document.querySelector("#monthPrescriptions").textContent = data.prescriptions;
        document.querySelector("#monthPaid").textContent = formatMoney(data.paid);

        document.querySelector("#detailTitle").textContent = `Chi tiết ngày ${formatDay(day)}`;
        document.querySelector("#detailSubtitle").textContent = `${metricConfig[type.value].label} · Bộ lọc ${formatDay(from.value)} – ${formatDay(to.value)}`;
        document.querySelector("#detailRevenue").textContent = formatMoney(data.revenue);
        document.querySelector("#detailEncounters").textContent = data.encounters;
        document.querySelector("#detailPrescriptions").textContent = data.prescriptions;
        document.querySelector("#detailPaid").textContent = formatMoney(data.paid);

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
            action.className = "btn light invoice-detail-action";
            action.textContent = "Xem chi tiết";
            action.addEventListener("click", () => openInvoiceDetail(invoice));
            actionCell.append(action);
            row.append(actionCell);
            invoicesBody.append(row);
        });
        document.querySelector("#reportInvoiceDetail").hidden = true;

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
            bar.addEventListener("click", () => openDayDetail(day));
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
            point.addEventListener("click", () => openDayDetail(day));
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
            item.addEventListener("click", () => openDayDetail(day));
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
        document.querySelector("#viewRevenueInvoices").hidden = !["revenue", "paid"].includes(type.value);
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
        if (from.value > to.value) [from.value, to.value] = [to.value, from.value];
        renderReport();
    });
    form.addEventListener("submit", () => loadDoctorRevenue().catch(showApiError));
    type.addEventListener("change", renderReport);
    chartType.addEventListener("change", renderReport);
    document.querySelector("#resetReportFilters").addEventListener("click", () => {
        type.value = "revenue";
        chartType.value = "column";
        const days = Object.keys(reportData).sort();
        from.value = days[0] ?? "";
        to.value = days.at(-1) ?? "";
        renderReport();
    });
    document.querySelector("#closeReportDialog").addEventListener("click", () => dialog.close());
    document.querySelector("#openMonthInvoices").addEventListener("click", () => { if (!dialog.open) dialog.showModal(); });
    document.querySelector("#closeInvoiceDetail").addEventListener("click", () => { document.querySelector("#reportInvoiceDetail").hidden = true; });
    document.querySelector("#exportDoctorRevenue").addEventListener("click", async () => {
        const query = `from=${encodeURIComponent(from.value)}&to=${encodeURIComponent(to.value)}`;
        try {
            const response = await fetch(`${API_BASE}/reports/revenue-by-doctor/xlsx?${query}`, {
                headers: { Authorization: `Bearer ${localStorage.getItem("token")}` }
            });
            if (!response.ok) throw new Error("Không thể tải báo cáo Excel.");
            const link = document.createElement("a"); link.href = URL.createObjectURL(await response.blob());
            link.download = `doanh-thu-bac-si-${from.value}-${to.value}.xlsx`; link.click(); URL.revokeObjectURL(link.href);
        } catch (error) { showApiError(error); }
    });
    document.querySelector("#printDoctorRevenue").addEventListener("click", async () => {
        const query = "from=" + encodeURIComponent(from.value) + "&to=" + encodeURIComponent(to.value);
        try {
            const response = await fetch(API_BASE + "/reports/revenue-by-doctor/pdf?" + query, {
                headers: { Authorization: "Bearer " + localStorage.getItem("token") }
            });
            if (!response.ok) throw new Error("Không thể tải báo cáo PDF.");
            const url = URL.createObjectURL(await response.blob());
            const link = document.createElement("a"); link.href = url;
            link.download = "doanh-thu-bac-si-" + from.value + "-" + to.value + ".pdf"; link.click();
            URL.revokeObjectURL(url);
        } catch (error) { showApiError(error); }
    });
    document.querySelector("#viewRevenueInvoices").addEventListener("click", () => {
        const rows = invoicesInRange();
        document.querySelector("#detailTitle").textContent = "Hóa đơn trong khoảng đã chọn";
        document.querySelector("#detailSubtitle").textContent = `${formatDay(from.value)} – ${formatDay(to.value)}`;
        document.querySelector("#detailRevenue").textContent = formatMoney(rows.reduce((sum, invoice) => sum + Number(invoice.total ?? invoice.Total ?? 0), 0));
        document.querySelector("#detailEncounters").textContent = "-";
        document.querySelector("#detailPrescriptions").textContent = "-";
        document.querySelector("#detailPaid").textContent = formatMoney(rows.filter((invoice) => statusIsPaid(invoice.status ?? invoice.Status)).reduce((sum, invoice) => sum + Number(invoice.total ?? invoice.Total ?? 0), 0));
        document.querySelector("#invoiceCount").textContent = `${rows.length} hóa đơn`;
        document.querySelector("#invoiceEmpty").hidden = rows.length > 0;
        document.querySelector(".report-invoice-table").hidden = rows.length === 0;
        document.querySelector("#reportInvoiceDetail").hidden = true;
        invoicesBody.replaceChildren();
        rows.forEach((invoice) => {
            const row = document.createElement("tr");
            [invoice.code ?? invoice.Code ?? invoice.id ?? invoice.Id, formatDate(invoice.createdAt ?? invoice.CreatedAt), invoice.patientName ?? invoice.PatientName, invoice.diagnosis ?? invoice.Diagnosis, invoice.paymentMethod ?? invoice.PaymentMethod, invoice.status ?? invoice.Status].forEach((value) => {
                const cell = document.createElement("td"); cell.textContent = value || "-"; row.append(cell);
            });
            const amount = document.createElement("td"); amount.className = "number"; amount.textContent = formatMoney(Number(invoice.total ?? invoice.Total ?? 0)); row.append(amount);
            const actionCell = document.createElement("td"); const action = document.createElement("button");
            action.type = "button"; action.className = "btn light invoice-detail-action"; action.textContent = "Xem chi tiết";
            action.addEventListener("click", () => openInvoiceDetail(invoice)); actionCell.append(action); row.append(actionCell); invoicesBody.append(row);
        });
        if (!dialog.open) dialog.showModal();
    });
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });

    try {
        await loadReportData();
        renderReport();
        await loadDoctorRevenue();
    } catch (error) {
        showApiError(error);
    }
});
