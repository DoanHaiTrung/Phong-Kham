document.addEventListener("DOMContentLoaded", () => {
    mountPage("Báo cáo & thống kê", "reports");

    const form = document.querySelector("#reportFilters");
    const type = document.querySelector("#reportType");
    const chartType = document.querySelector("#chartType");
    const from = document.querySelector("#reportFrom");
    const to = document.querySelector("#reportTo");
    const chart = document.querySelector("#reportChart");
    const reportData = {
        "2026-07": { revenue: 28500000, paid: 23800000, encounters: 98, prescriptions: 64 },
        "2026-08": { revenue: 31200000, paid: 27600000, encounters: 112, prescriptions: 71 },
        "2026-09": { revenue: 34800000, paid: 30100000, encounters: 126, prescriptions: 83 },
        "2026-10": { revenue: 39600000, paid: 35200000, encounters: 141, prescriptions: 92 },
        "2026-11": { revenue: 42100000, paid: 38900000, encounters: 155, prescriptions: 105 },
        "2026-12": { revenue: 46750000, paid: 42100000, encounters: 168, prescriptions: 119 }
    };
    const metricConfig = {
        revenue: { label: "Tổng doanh thu", title: "Doanh thu theo tháng", money: true },
        paid: { label: "Tổng đã thanh toán", title: "Tiền đã thu theo tháng", money: true },
        encounters: { label: "Tổng lượt khám", title: "Lượt khám theo tháng", money: false },
        prescriptions: { label: "Tổng đơn thuốc", title: "Đơn thuốc theo tháng", money: false }
    };
    const colors = ["#1976c8", "#22a6b3", "#f2a93b", "#9b59b6", "#e85d75", "#44aa75"];

    const formatMoney = (value) => `${new Intl.NumberFormat("vi-VN").format(value)} đ`;
    const formatMonth = (value) => {
        const [year, month] = value.split("-");
        return `${month}/${year}`;
    };
    const formatValue = (value) => metricConfig[type.value].money ? formatMoney(value) : value;
    const selectedData = () => Object.entries(reportData).filter(([month]) => month >= from.value && month <= to.value);

    function updateDetail(month) {
        const data = reportData[month];
        if (!data) return;
        document.querySelector("#detailTitle").textContent = `Chi tiết tháng ${formatMonth(month)}`;
        document.querySelector("#detailRevenue").textContent = formatMoney(data.revenue);
        document.querySelector("#detailEncounters").textContent = data.encounters;
        document.querySelector("#detailPrescriptions").textContent = data.prescriptions;
        document.querySelector("#detailPaid").textContent = formatMoney(data.paid);
        chart.querySelectorAll("[data-month]").forEach((item) => item.classList.toggle("selected", item.dataset.month === month));
    }

    function renderColumn(entries, max) {
        chart.className = "chart report-chart column-chart";
        entries.forEach(([month, data], index) => {
            const bar = document.createElement("button");
            bar.className = "bar";
            bar.type = "button";
            bar.dataset.month = month;
            bar.style.height = `${Math.max(12, (data[type.value] / max) * 175)}px`;
            bar.innerHTML = `<span data-bar-value></span><span data-bar-label></span>`;
            bar.querySelector("[data-bar-value]").textContent = formatValue(data[type.value]);
            bar.querySelector("[data-bar-label]").textContent = formatMonth(month);
            bar.style.background = `linear-gradient(180deg, ${colors[index % colors.length]}, #176fc2)`;
            bar.addEventListener("click", () => updateDetail(month));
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
        line.setAttribute("points", entries.map(([, data], index) => {
            const x = entries.length === 1 ? 50 : (index / (entries.length - 1)) * 100;
            const y = 100 - Math.max(5, (data[type.value] / max) * 88);
            return `${x},${y}`;
        }).join(" "));
        line.setAttribute("fill", "none");
        line.setAttribute("stroke", "#287fd4");
        line.setAttribute("stroke-width", "1.5");
        line.setAttribute("vector-effect", "non-scaling-stroke");
        svg.append(line);
        track.append(svg);
        entries.forEach(([month, data], index) => {
            const point = document.createElement("button");
            point.className = "line-point";
            point.type = "button";
            point.dataset.month = month;
            point.title = `${formatMonth(month)}: ${formatValue(data[type.value])}`;
            point.style.left = `${entries.length === 1 ? 50 : (index / (entries.length - 1)) * 100}%`;
            point.style.bottom = `${Math.max(5, (data[type.value] / max) * 88)}%`;
            point.style.background = colors[index % colors.length];
            point.addEventListener("click", () => updateDetail(month));
            const label = document.createElement("span");
            label.textContent = formatMonth(month);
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
            const end = offset + (data[type.value] / total) * 360;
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
        entries.forEach(([month, data], index) => {
            const item = document.createElement("button");
            item.type = "button";
            item.className = "pie-legend-item";
            item.dataset.month = month;
            item.innerHTML = `<i style="background:${colors[index % colors.length]}"></i><span>${formatMonth(month)}</span><b>${formatValue(data[type.value])}</b>`;
            item.addEventListener("click", () => updateDetail(month));
            legend.append(item);
        });
        chart.append(legend);
    }

    function renderChart(entries) {
        chart.replaceChildren();
        const max = Math.max(...entries.map(([, data]) => data[type.value]), 1);
        if (chartType.value === "line") renderLine(entries, max);
        else if (chartType.value === "pie") renderPie(entries, false);
        else if (chartType.value === "doughnut") renderPie(entries, true);
        else renderColumn(entries, max);
    }

    function renderReport() {
        const entries = selectedData();
        const totals = entries.reduce((result, [, data]) => ({
            revenue: result.revenue + data.revenue,
            paid: result.paid + data.paid,
            encounters: result.encounters + data.encounters,
            prescriptions: result.prescriptions + data.prescriptions
        }), { revenue: 0, paid: 0, encounters: 0, prescriptions: 0 });
        const config = metricConfig[type.value];
        document.querySelector("#metricPrimaryLabel").textContent = config.label;
        document.querySelector("#metricPrimary").textContent = config.money ? formatMoney(totals[type.value]) : totals[type.value];
        document.querySelector("#metricPrimaryNote").textContent = `${entries.length} tháng được chọn`;
        document.querySelector("#metricEncounters").textContent = totals.encounters;
        document.querySelector("#metricPrescriptions").textContent = totals.prescriptions;
        document.querySelector("#metricPaid").textContent = formatMoney(totals.paid);
        document.querySelector("#chartTitle").textContent = config.title;
        document.querySelector("#chartRange").textContent = entries.length ? `${formatMonth(entries[0][0])} - ${formatMonth(entries.at(-1)[0])}` : "Không có dữ liệu";
        renderChart(entries);
        if (entries.length) updateDetail(entries.at(-1)[0]);
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (from.value > to.value) [from.value, to.value] = [to.value, from.value];
        renderReport();
    });
    type.addEventListener("change", renderReport);
    chartType.addEventListener("change", renderReport);
    document.querySelector("#resetReportFilters").addEventListener("click", () => {
        type.value = "revenue";
        chartType.value = "column";
        from.value = "2026-07";
        to.value = "2026-12";
        renderReport();
    });
    renderReport();
});
