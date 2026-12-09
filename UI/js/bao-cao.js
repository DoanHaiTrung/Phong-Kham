document.addEventListener("DOMContentLoaded", () => {
    mountPage("Báo cáo & thống kê", "reports");

    const form = document.querySelector("#reportFilters");
    const type = document.querySelector("#reportType");
    const from = document.querySelector("#reportFrom");
    const to = document.querySelector("#reportTo");
    const bars = [...document.querySelectorAll("#reportChart .bar")];
    const reportData = {
        "2026-07": { revenue: 28500000, paid: 23800000, encounters: 98, prescriptions: 64 },
        "2026-08": { revenue: 31200000, paid: 27600000, encounters: 112, prescriptions: 71 },
        "2026-09": { revenue: 34800000, paid: 30100000, encounters: 126, prescriptions: 83 },
        "2026-10": { revenue: 39600000, paid: 35200000, encounters: 141, prescriptions: 92 },
        "2026-11": { revenue: 42100000, paid: 38900000, encounters: 155, prescriptions: 105 },
        "2026-12": { revenue: 46750000, paid: 42100000, encounters: 168, prescriptions: 119 }
    };

    const formatMoney = (value) => `${new Intl.NumberFormat("vi-VN").format(value)} đ`;
    const formatMonth = (value) => {
        const [year, month] = value.split("-");
        return `${month}/${year}`;
    };

    function selectedData() {
        return Object.entries(reportData).filter(([month]) => month >= from.value && month <= to.value);
    }

    function updateDetail(month) {
        const data = reportData[month];
        if (!data) return;
        document.querySelector("#detailTitle").textContent = `Chi tiết tháng ${formatMonth(month)}`;
        document.querySelector("#detailRevenue").textContent = formatMoney(data.revenue);
        document.querySelector("#detailEncounters").textContent = data.encounters;
        document.querySelector("#detailPrescriptions").textContent = data.prescriptions;
        document.querySelector("#detailPaid").textContent = formatMoney(data.paid);
        bars.forEach((bar) => bar.classList.toggle("selected", bar.dataset.month === month));
    }

    function renderReport() {
        const entries = selectedData();
        const values = entries.map(([, data]) => data[type.value]);
        const max = Math.max(...values, 1);
        const totals = entries.reduce((result, [, data]) => ({
            revenue: result.revenue + data.revenue,
            paid: result.paid + data.paid,
            encounters: result.encounters + data.encounters,
            prescriptions: result.prescriptions + data.prescriptions
        }), { revenue: 0, paid: 0, encounters: 0, prescriptions: 0 });

        document.querySelector("#metricPrimaryLabel").textContent = type.value === "revenue" ? "Tổng doanh thu" : type.value === "encounters" ? "Tổng lượt khám" : "Tổng đơn thuốc";
        document.querySelector("#metricPrimary").textContent = type.value === "revenue" ? formatMoney(totals.revenue) : type.value === "encounters" ? totals.encounters : totals.prescriptions;
        document.querySelector("#metricPrimaryNote").textContent = `${entries.length} tháng được chọn`;
        document.querySelector("#metricEncounters").textContent = totals.encounters;
        document.querySelector("#metricPrescriptions").textContent = totals.prescriptions;
        document.querySelector("#metricPaid").textContent = formatMoney(totals.paid);
        document.querySelector("#chartTitle").textContent = type.value === "revenue" ? "Doanh thu theo tháng" : type.value === "encounters" ? "Lượt khám theo tháng" : "Đơn thuốc theo tháng";
        document.querySelector("#chartRange").textContent = entries.length ? `${formatMonth(entries[0][0])} - ${formatMonth(entries.at(-1)[0])}` : "Không có dữ liệu";

        bars.forEach((bar) => {
            const data = reportData[bar.dataset.month];
            const visible = entries.some(([month]) => month === bar.dataset.month);
            const value = data[type.value];
            bar.hidden = !visible;
            bar.style.height = `${Math.max(12, (value / max) * 175)}px`;
            bar.querySelector("[data-bar-value]").textContent = type.value === "revenue" ? formatMoney(value) : value;
            bar.querySelector("[data-bar-label]").textContent = formatMonth(bar.dataset.month);
        });
        if (entries.length) updateDetail(entries.at(-1)[0]);
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (from.value > to.value) {
            [from.value, to.value] = [to.value, from.value];
        }
        renderReport();
    });
    type.addEventListener("change", renderReport);
    document.querySelector("#resetReportFilters").addEventListener("click", () => {
        type.value = "revenue";
        from.value = "2026-07";
        to.value = "2026-12";
        renderReport();
    });
    bars.forEach((bar) => bar.addEventListener("click", () => updateDetail(bar.dataset.month)));
    renderReport();
});
