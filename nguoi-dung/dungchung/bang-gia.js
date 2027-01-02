// Bảng giá chỉ đọc, dùng chung cho bệnh nhân và lễ tân.
document.addEventListener("DOMContentLoaded", async () => {
    const rows = document.querySelector("#priceRows");
    const search = document.querySelector("#priceSearch");
    const count = document.querySelector("#priceCount");
    const value = (item, name) => item[name] ?? item[name[0].toUpperCase() + name.slice(1)];
    document.querySelector(".side-nav a[data-page='services']")?.classList.add("active");
    document.querySelectorAll("[data-logout], a[href$='index.html']").forEach((link) =>
        link.addEventListener("click", () => { localStorage.removeItem("token"); localStorage.removeItem("currentUser"); }));

    const message = (text) => {
        const cell = document.createElement("td");
        cell.colSpan = 5;
        cell.textContent = text;
        const row = document.createElement("tr");
        row.append(cell);
        rows.replaceChildren(row);
    };

    let services = [];
    const render = () => {
        const keyword = search.value.trim().toLocaleLowerCase("vi");
        const items = services.filter((item) =>
            `${value(item, "name")} ${value(item, "group") ?? ""} ${value(item, "specialty") ?? ""}`.toLocaleLowerCase("vi").includes(keyword));
        count.textContent = `${items.length} dịch vụ`;
        if (!items.length) return message("Không có dịch vụ phù hợp.");
        rows.replaceChildren(...items.map((item) => {
            const row = document.createElement("tr");
            [value(item, "id"), value(item, "name"), value(item, "specialty") || "Dùng chung", value(item, "group") || "—",
                `${Number(value(item, "price")).toLocaleString("vi-VN")} đ`].forEach((text) => {
                const cell = document.createElement("td");
                cell.textContent = text;
                row.append(cell);
            });
            return row;
        }));
    };

    search.addEventListener("input", render);
    try {
        const data = await requestApi("/services");
        services = data.filter((item) => value(item, "isActive") !== false);
        render();
    } catch (error) {
        message(error.message || "Không tải được bảng giá.");
    }
});
