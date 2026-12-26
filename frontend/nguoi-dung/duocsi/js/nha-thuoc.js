let pharmacyDrugs = [];
let editingDrug = null;
let activeMovementType = "NHAP";
let activePharmacyView = "stock";

document.addEventListener("DOMContentLoaded", async () => {
    try { await loadCurrentSession(); } catch { /* Keep cached role data if the session endpoint is unavailable. */ }
    mountPage("Nhà thuốc & kho thuốc", "pharmacy");
    const role = getPharmacyRole();
    document.querySelector("#newDrugButton").hidden = role !== "Admin";
    document.querySelector("#stockInButton").hidden = !["Admin", "Dược sĩ"].includes(role);
    document.querySelector("#stockOutButton").hidden = role !== "Admin";

    document.querySelectorAll("[data-pharmacy-view]").forEach((button) => button.addEventListener("click", () => setPharmacyView(button.dataset.pharmacyView)));
    document.querySelector("#exportDrugsButton").addEventListener("click", () => {
        const query = document.querySelector("#drugSearch").value.trim().toLocaleLowerCase("vi");
        const stockStatus = document.querySelector("#drugStockFilter").value;
        const filtered = pharmacyDrugs.filter((item) => {
            const text = [item.code, item.id, item.name, item.activeIngredient, item.strength, item.unit, item.stock, item.expiryDate, item.price].join(" ").toLocaleLowerCase("vi");
            const isLow = Number(item.stock ?? 0) < 20;
            return (!query || text.includes(query)) && (activePharmacyView !== "stock" || !stockStatus || (stockStatus === "low" ? isLow : !isLow));
        });
        const rows = activePharmacyView === "stock"
            ? filtered.map((item) => [businessCode("TH", item.id, item.code, 6), item.name, item.unit, Number(item.stock ?? 0), item.expiryDate ? new Date(item.expiryDate).toLocaleDateString("vi-VN") : "", item.isActive ? "Đang bán" : "Ngừng bán"])
            : filtered.map((item) => [businessCode("TH", item.id, item.code, 6), item.name, item.activeIngredient, item.strength, item.unit, Number(item.price ?? 0), item.isActive ? "Đang bán" : "Ngừng bán"]);
        const headers = activePharmacyView === "stock"
            ? ["Mã thuốc", "Tên thuốc", "Đơn vị", "Tồn kho", "Hạn dùng", "Trạng thái"]
            : ["Mã thuốc", "Tên thuốc", "Hoạt chất", "Hàm lượng", "Đơn vị", "Giá/đơn vị", "Trạng thái"];
        exportExcelFile(headers, rows, `${activePharmacyView === "stock" ? "ton-kho" : "danh-muc-thuoc"}-${new Date().toISOString().slice(0, 10)}.xls`, "Nhà thuốc");
    });
    document.querySelector("#drugSearch").addEventListener("input", renderDrugs);
    document.querySelector("#drugStockFilter").addEventListener("change", renderDrugs);
    document.querySelector("#stockInButton").addEventListener("click", () => openStockMovement("NHAP"));
    document.querySelector("#stockOutButton").addEventListener("click", () => openStockMovement("XUAT"));
    setupDialogs();
    setPharmacyView("stock");
    await loadDrugs();
});

function getPharmacyRole() {
    try { return JSON.parse(localStorage.getItem("currentUser") || "null")?.role ?? ""; }
    catch { return ""; }
}

async function loadDrugs() {
    const loading = document.querySelector("#drugsLoading");
    const catalogLoading = document.querySelector(".catalog-loading");
    loading.hidden = false;
    catalogLoading.hidden = false;
    loading.textContent = "Đang tải tồn kho…";
    document.querySelector("#drugsTable").hidden = true;
    document.querySelector("#drugCatalogTable").hidden = true;
    try {
        pharmacyDrugs = await requestApi("/drugs");
        renderDrugs();
    } catch (error) {
        loading.textContent = "Không tải được danh mục thuốc. Kiểm tra API/quyền truy cập rồi thử tải lại trang.";
        showApiError(error);
    }
}

function renderDrugs() {
    const query = document.querySelector("#drugSearch").value.trim().toLocaleLowerCase("vi");
    const stockFilter = document.querySelector("#drugStockFilter").value;
    const filtered = pharmacyDrugs.filter((item) => {
        const searchable = [item.code, item.id, item.name, item.activeIngredient, item.strength, item.unit,
            item.stock, item.expiryDate, item.price, item.isActive ? "Đang hoạt động" : "Ngừng hoạt động"]
            .join(" ").toLocaleLowerCase("vi");
        const isLow = Number(item.stock ?? 0) < 20;
        return (!query || searchable.includes(query))
            && (activePharmacyView !== "stock" || !stockFilter || (stockFilter === "low" ? isLow : !isLow));
    });
    const catalogRows = filtered.map((item) => {
        const detailButton = document.createElement("button");
        detailButton.type = "button";
        detailButton.className = "btn btn-outline btn-sm";
        detailButton.textContent = "Chi tiết";
        setActionButtonIcon(detailButton, "view", "Xem chi tiết thuốc");
        detailButton.addEventListener("click", () => showDrugDetail(item));
        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "btn btn-edit btn-sm";
        editButton.textContent = "Sửa thông tin";
        setActionButtonIcon(editButton, "edit", "Sửa thông tin thuốc");
        editButton.hidden = getPharmacyRole() !== "Admin";
        editButton.addEventListener("click", () => openDrugEditor(item));
        const actions = document.createElement("div");
        actions.className = "stock-actions";
        actions.append(detailButton, editButton);
        if (getPharmacyRole() === "Admin") {
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "btn btn-danger btn-sm";
            deleteButton.textContent = "Xóa";
            setActionButtonIcon(deleteButton, "delete", "Xóa thuốc khỏi danh mục");
            deleteButton.addEventListener("click", () => deleteDrug(item, deleteButton));
            actions.append(deleteButton);
        }
        return makeDrugRow([
            createCell(businessCode("TH", item.id, item.code, 6), { bold: true }), createCell(item.name),
            createCell(item.activeIngredient || "—"), createCell(item.strength || "—"), createCell(item.unit),
            createCell(`${Number(item.price ?? 0).toLocaleString("vi-VN")} ₫`),
            createCell("", { node: statusBadge(item.isActive ? "Đang bán" : "Ngừng bán") }),
            createCell("", { node: actions })
        ]);
    });
    const stockRows = filtered.map((item) => {
        const detailButton = document.createElement("button");
        detailButton.type = "button";
        detailButton.className = "btn btn-outline btn-sm";
        detailButton.textContent = "Chi tiết";
        setActionButtonIcon(detailButton, "view", "Xem chi tiết thuốc");
        detailButton.addEventListener("click", () => showDrugDetail(item));
        const actions = document.createElement("div");
        actions.className = "stock-actions";
        actions.append(detailButton);
        if (getPharmacyRole() === "Admin") {
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "btn btn-edit btn-sm";
            editButton.textContent = "Sá»­a";
            setActionButtonIcon(editButton, "edit", "Sá»­a thÃ´ng tin thuá»‘c");
            editButton.addEventListener("click", () => openDrugEditor(item));
            actions.append(editButton);
        }
        if (getPharmacyRole() === "Admin") {
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "btn btn-danger btn-sm";
            deleteButton.textContent = "XÃ³a";
            setActionButtonIcon(deleteButton, "delete", "XÃ³a thuá»‘c khá»i danh má»¥c");
            deleteButton.addEventListener("click", () => deleteDrug(item, deleteButton));
            actions.append(deleteButton);
        }
        const stock = document.createElement("b");
        stock.textContent = Number(item.stock ?? 0).toLocaleString("vi-VN");
        if (Number(item.stock ?? 0) < 20) stock.className = "danger-text";
        return makeDrugRow([
            createCell(businessCode("TH", item.id, item.code, 6), { bold: true }), createCell(item.name),
            createCell(item.unit), createCell(null, { node: stock }),
            createCell(item.expiryDate ? new Date(item.expiryDate).toLocaleDateString("vi-VN") : "—"),
            createCell("", { node: statusBadge(item.isActive ? (Number(item.stock ?? 0) < 20 ? "Sắp hết" : "Còn hàng") : "Ngừng bán") }),
            createCell("", { node: actions })
        ]);
    });
    fillDrugTable("#drugCatalogTable", ["Mã thuốc", "Tên thuốc", "Hoạt chất", "Hàm lượng", "Đơn vị", "Giá/đơn vị", "Trạng thái", "Thao tác"], catalogRows, 8);
    fillDrugTable("#drugsTable", ["Mã thuốc", "Tên thuốc", "Đơn vị", "Tồn kho", "Hạn dùng", "Tình trạng", "Thao tác"], stockRows, 7);
    document.querySelector("#drugCatalogTable").hidden = activePharmacyView !== "catalog";
    document.querySelector("#drugsTable").hidden = activePharmacyView !== "stock";
    document.querySelector("#drugsLoading").hidden = true;
    document.querySelector(".catalog-loading").hidden = true;
}

function makeDrugRow(cells) {
    const row = document.createElement("tr");
    row.append(...cells);
    return row;
}

function fillDrugTable(selector, headers, rows, columnCount) {
    if (!rows.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = columnCount;
        cell.className = "empty";
        cell.textContent = pharmacyDrugs.length ? "Không có thuốc khớp bộ lọc." : "Danh mục thuốc chưa có dữ liệu.";
        row.append(cell);
        rows.push(row);
    }
    fillTable(document.querySelector(selector), headers, rows);
}

function setPharmacyView(view) {
    activePharmacyView = view === "catalog" ? "catalog" : "stock";
    document.querySelectorAll("[data-pharmacy-view]").forEach((button) => {
        const active = button.dataset.pharmacyView === activePharmacyView;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-pharmacy-panel]").forEach((panel) => panel.hidden = panel.dataset.pharmacyPanel !== activePharmacyView);
    const canManage = ["Admin", "Dược sĩ"].includes(getPharmacyRole());
    document.querySelector("#drugStockFilter").hidden = activePharmacyView !== "stock";
    document.querySelector("#stockInButton").hidden = activePharmacyView !== "stock" || !canManage;
    document.querySelector("#stockOutButton").hidden = activePharmacyView !== "stock" || !canManage;
    document.querySelector("#newDrugButton").hidden = activePharmacyView !== "catalog" || !canManage;
    renderDrugs();
}
function showDrugDetail(item) {
    showDetailModal(`Thuốc ${businessCode("TH", item.id, item.code, 6)}`, [
        ["Tên thuốc", item.name], ["Hoạt chất", item.activeIngredient], ["Hàm lượng/quy cách", item.strength],
        ["Đơn vị quản lý", item.unit], ["Tồn kho", item.stock],
        ["Hạn sử dụng", item.expiryDate ? new Date(item.expiryDate).toLocaleDateString("vi-VN") : "Chưa cập nhật"],
        ["Giá tham khảo/đơn vị", `${Number(item.price ?? 0).toLocaleString("vi-VN")} ₫`],
        ["Trạng thái", item.isActive ? "Đang bán" : "Ngừng bán"]
    ]);
}

async function deleteDrug(item, button) {
    if (!window.confirm(`Bạn có chắc muốn xóa thuốc ${item.name || item.id}?`)) return;
    button.disabled = true;
    try {
        await requestApi(`/duoc-si/thuoc/${encodeURIComponent(item.id)}`, { method: "DELETE" });
        showToast("Đã xóa thuốc khỏi database.");
        await loadDrugs();
    } catch (error) {
        button.disabled = false;
        showToast(error.message || "Không thể xóa thuốc.");
    }
}

function setupDialogs() {
    const stockDialog = document.querySelector("#stockMovementDialog");
    const stockForm = document.querySelector("#stockMovementForm");
    const stockMessage = stockForm.querySelector(".stock-form-message");
    const drugSelect = stockForm.elements.drugId;

    stockDialog.querySelector(".dialog-close").addEventListener("click", () => stockDialog.close());
    stockForm.querySelector("[data-cancel]").addEventListener("click", () => stockDialog.close());
    stockForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submit = stockForm.querySelector("[type=submit]");
        const reason = [stockForm.elements.reasonType.value, stockForm.elements.note.value.trim()].filter(Boolean).join(" — ");
        submit.disabled = true;
        stockMessage.textContent = "Đang lưu giao dịch kho…";
        stockMessage.classList.remove("error");
        try {
            await requestApi("/duoc-si/kho/giao-dich", {
                method: "POST",
                body: JSON.stringify({ drugId: drugSelect.value, type: activeMovementType, quantity: Number(stockForm.elements.quantity.value), reason })
            });
            stockDialog.close();
            stockForm.reset();
            showToast(activeMovementType === "NHAP" ? "Đã nhập kho và cập nhật số lượng." : "Đã xuất kho và cập nhật số lượng.");
            await loadDrugs();
        } catch (error) {
            stockMessage.textContent = error.message;
            stockMessage.classList.add("error");
        } finally { submit.disabled = false; }
    });

    const editorDialog = document.querySelector("#drugEditorDialog");
    const editorForm = document.querySelector("#drugEditorForm");
    const editorMessage = editorForm.querySelector(".stock-form-message");
    editorDialog.querySelector(".dialog-close").addEventListener("click", () => editorDialog.close());
    editorForm.querySelector("[data-cancel]").addEventListener("click", () => editorDialog.close());
    editorForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submit = editorForm.querySelector("[type=submit]");
        const payload = {
            name: editorForm.elements.name.value.trim(), activeIngredient: editorForm.elements.activeIngredient.value.trim(),
            strength: editorForm.elements.strength.value.trim(), unit: editorForm.elements.unit.value,
            stock: editingDrug?.stock ?? 0, expiryDate: editorForm.elements.expiryDate.value || null,
            price: Number(editorForm.elements.price.value), isActive: editorForm.elements.isActive.value === "true"
        };
        submit.disabled = true;
        editorMessage.textContent = "Đang lưu thuốc…";
        editorMessage.classList.remove("error");
        try {
            if (editingDrug) await requestApi(`/duoc-si/thuoc/${encodeURIComponent(editingDrug.id)}`, { method: "PUT", body: JSON.stringify(payload) });
            else await requestApi("/duoc-si/thuoc", { method: "POST", body: JSON.stringify(payload) });
            editorDialog.close();
            showToast(editingDrug ? "Đã cập nhật thông tin thuốc." : "Đã thêm thuốc vào danh mục.");
            await loadDrugs();
        } catch (error) {
            editorMessage.textContent = error.message;
            editorMessage.classList.add("error");
        } finally { submit.disabled = false; }
    });
    document.querySelector("#newDrugButton").addEventListener("click", () => openDrugEditor());
}

function openStockMovement(type) {
    if (!pharmacyDrugs.some((drug) => drug.isActive)) {
        showToast("Chưa có thuốc đang hoạt động để ghi giao dịch.");
        return;
    }
    const dialog = document.querySelector("#stockMovementDialog");
    const form = document.querySelector("#stockMovementForm");
    activeMovementType = type;
    document.querySelector("#stockMovementTitle").textContent = activeMovementType === "NHAP" ? "Nhập kho" : "Xuất kho";
    document.querySelector("#stockMovementDescription").textContent = activeMovementType === "NHAP"
        ? "Chọn thuốc và số lượng nhập. Tồn kho sẽ được ghi nhận cùng lý do."
        : "Chọn thuốc và số lượng xuất. Không thể xuất vượt quá tồn kho hiện có.";
    form.elements.drugId.replaceChildren(...pharmacyDrugs.filter((item) => item.isActive).map((item) =>
        new Option(`${item.name} ${item.strength || ""} · tồn ${item.stock} ${item.unit}`, item.id)));
    const reasons = activeMovementType === "NHAP"
        ? ["Nhập hàng từ nhà cung cấp", "Trả hàng", "Điều chỉnh sau kiểm kê"]
        : ["Xuất sử dụng nội bộ", "Hư hỏng/hết hạn", "Điều chỉnh sau kiểm kê"];
    form.elements.reasonType.replaceChildren(...reasons.map((reason) => new Option(reason, reason)));
    form.reset();
    form.elements.reasonType.selectedIndex = 0;
    form.elements.quantity.value = "1";
    document.querySelector(".stock-form-message").textContent = "";
    dialog.showModal();
}

function openDrugEditor(drug = null) {
    editingDrug = drug;
    const dialog = document.querySelector("#drugEditorDialog");
    const form = document.querySelector("#drugEditorForm");
    form.reset();
    form.elements.isActive.value = "true";
    document.querySelector("#drugEditorTitle").textContent = drug ? "Sửa thông tin thuốc" : "Thêm thuốc vào danh mục";
    if (drug) {
        form.elements.name.value = drug.name;
        form.elements.activeIngredient.value = drug.activeIngredient;
        form.elements.strength.value = drug.strength;
        form.elements.unit.value = drug.unit;
        form.elements.expiryDate.value = drug.expiryDate?.slice(0, 10) || "";
        form.elements.price.value = drug.price;
        form.elements.isActive.value = String(drug.isActive);
    }
    form.querySelector(".stock-form-message").textContent = "";
    dialog.showModal();
}
