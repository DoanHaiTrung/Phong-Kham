let pharmacyDrugs = [];
let editingDrug = null;
let activeMovementType = "NHAP";
let activePharmacyView = "stock";
let pharmacyApi;

document.addEventListener("DOMContentLoaded", async () => {
    pharmacyApi = window.MedCareAngular.service("PharmacyApi");
    try { await loadCurrentSession(); } catch { /* Keep cached role data if the session endpoint is unavailable. */ }
    mountPage("Nhà thuốc & kho thuốc", "pharmacy");
    document.querySelector("#newDrugButton").hidden = !getPharmacyPermission("create");
    document.querySelectorAll("#stockInButton, #stockOutButton, #stockAdjustButton").forEach((button) => { button.hidden = !getPharmacyPermission("edit"); });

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
    document.querySelector("#stockAdjustButton").addEventListener("click", () => openStockMovement("DIEU_CHINH"));
    setupDialogs();
    setPharmacyView("stock");
    await Promise.all([loadDrugs(), loadPrescriptionQueue()]);
});

async function loadPrescriptionQueue() {
    const table = document.querySelector("#dispenseQueueTable");
    const loading = document.querySelector("#dispenseQueueLoading");
    const feedback = document.querySelector("#dispenseQueueFeedback");
    loading.hidden = false;
    feedback.hidden = true;
    try {
        const response = await pharmacyApi.prescriptions();
        const items = Array.isArray(response) ? response : response?.items ?? response?.Items ?? [];
        const actionsTemplate = document.querySelector("#dispenseActionsTemplate");
        const pending = items.filter((item) => (item.status ?? item.Status) === "Ch\u1EDD c\u1EA5p ph\u00E1t");
        const rows = pending.map((item) => {
            const id = item.id ?? item.Id;
            const actions = actionsTemplate.content.firstElementChild.cloneNode(true);
            const button = actions.querySelector('[data-action="dispense"]');
            const returnButton = actions.querySelector('[data-action="return"]');

            button.addEventListener("click", async () => {
                button.disabled = true;
                try {
                    await pharmacyApi.dispense(id);
                    showToast("\u0110\u00E3 c\u1EA5p ph\u00E1t thu\u1ED1c th\u00E0nh c\u00F4ng. T\u1ED3n kho \u0111\u00E3 \u0111\u01B0\u1EE3c c\u1EADp nh\u1EADt.");
                    await Promise.all([loadDrugs(), loadPrescriptionQueue()]);
                } catch (error) {
                    button.disabled = false;
                    showToast(error.message || "Kh\u00F4ng th\u1EC3 c\u1EA5p ph\u00E1t \u0111\u01A1n.");
                }
            });

            returnButton.addEventListener("click", async () => {
                const reason = window.prompt("Nh\u1EADp l\u00FD do tr\u1EA3 l\u1EA1i b\u00E1c s\u0129:");
                if (!reason || !reason.trim()) return;
                returnButton.disabled = true;
                try {
                    await requestApi(`/api/donthuoc/${encodeURIComponent(id)}/tralai`, {
                        method: "POST",
                        body: JSON.stringify({ reason: reason.trim() })
                    });
                    showToast("\u0110\u00E3 tr\u1EA3 l\u1EA1i \u0111\u01A1n thu\u1ED1c cho b\u00E1c s\u0129.");
                    await loadPrescriptionQueue();
                } catch (error) {
                    returnButton.disabled = false;
                    showToast(error.message || "Kh\u00F4ng th\u1EC3 tr\u1EA3 l\u1EA1i \u0111\u01A1n thu\u1ED1c.");
                }
            });

            const row = document.createElement("tr");
            row.append(createCell(businessCode("DT", id, item.code ?? item.Code, 6), { bold: true }),
                createCell(item.patientName ?? item.PatientName), createCell(item.status ?? item.Status),
                createCell(item.medicationSummary ?? item.MedicationSummary ?? ""), createCell(null, { node: actions }));
            return row;
        });
        if (!pending.length) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");
            cell.colSpan = 5;
            cell.className = "empty";
            cell.textContent = "Kh\u00F4ng c\u00F3 \u0111\u01A1n \u0111\u00E3 x\u00E1c nh\u1EADn \u0111ang ch\u1EDD c\u1EA5p ph\u00E1t.";
            row.append(cell);
            rows.push(row);
        }
        fillTable(table, ["M\u00E3 \u0111\u01A1n", "B\u1EC7nh nh\u00E2n", "Tr\u1EA1ng th\u00E1i", "Thu\u1ED1c", "Thao t\u00E1c"], rows);
    } catch (error) {
        feedback.textContent = error.message;
        feedback.hidden = false;
    } finally { loading.hidden = true; }
}

function getPharmacyRole() {
    try { const user = JSON.parse(localStorage.getItem("currentUser") || "null"); return String(user?.role ?? user?.Role ?? "").trim(); }
    catch { return ""; }
}

function getPharmacyPermission(action) {
    const role = getPharmacyRole();
    if (role === "Admin") return true;
    try {
        const user = JSON.parse(localStorage.getItem("currentUser") || "null");
        const permissions = user?.permissions ?? user?.Permissions;
        const permission = Array.isArray(permissions)
            ? permissions.find((item) => (item.feature ?? item.Feature) === "Kho thuốc")
            : null;
        const key = `can${action[0].toUpperCase()}${action.slice(1)}`;
        const upperKey = `Can${action[0].toUpperCase()}${action.slice(1)}`;
        if (permission) return Boolean(permission[key] ?? permission[upperKey]);
        return role === "Dược sĩ";
    } catch { return false; }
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
        pharmacyDrugs = await pharmacyApi.drugs();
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
        editButton.hidden = !getPharmacyPermission("edit");
        editButton.addEventListener("click", () => openDrugEditor(item));
        const actions = document.createElement("div");
        actions.className = "stock-actions";
        actions.append(detailButton, editButton);
        if (getPharmacyPermission("delete")) {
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
        if (getPharmacyPermission("edit")) {
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "btn btn-edit btn-sm";
            editButton.textContent = "Sửa";
            setActionButtonIcon(editButton, "edit", "Sửa thông tin thuốc");
            editButton.addEventListener("click", () => openDrugEditor(item));
            actions.append(editButton);
        }
        if (getPharmacyPermission("delete")) {
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "btn btn-danger btn-sm";
            deleteButton.textContent = "Xóa";
            setActionButtonIcon(deleteButton, "delete", "Xóa thuốc khỏi danh mục");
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
    const canEdit = getPharmacyPermission("edit");
    const canCreate = getPharmacyPermission("create");
    document.querySelector("#drugStockFilter").hidden = activePharmacyView !== "stock";
    document.querySelector("#stockInButton").hidden = activePharmacyView !== "stock" || !canEdit;
    document.querySelector("#stockOutButton").hidden = activePharmacyView !== "stock" || !canEdit;
    document.querySelector("#stockAdjustButton").hidden = activePharmacyView !== "stock" || !canEdit;
    document.querySelector("#newDrugButton").hidden = activePharmacyView !== "catalog" || !canCreate;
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
        await pharmacyApi.deleteDrug(item.id);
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
            await pharmacyApi.move({ drugId: drugSelect.value, type: activeMovementType, quantity: Number(stockForm.elements.quantity.value), reason, batchNumber: stockForm.elements.lotNumber.value.trim(), expiryDate: stockForm.elements.expiryDate.value || null, purchaseUnitPrice: 0 });
            stockDialog.close();
            stockForm.reset();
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
            if (editingDrug) await pharmacyApi.updateDrug(editingDrug.id, payload);
            else await pharmacyApi.createDrug(payload);
            editorDialog.close();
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
        showToast("Ch\u01B0a c\u00F3 thu\u1ED1c \u0111ang ho\u1EA1t \u0111\u1ED9ng \u0111\u1EC3 ghi giao d\u1ECBch.");
        return;
    }
    const dialog = document.querySelector("#stockMovementDialog");
    const form = document.querySelector("#stockMovementForm");
    activeMovementType = type;
    const isIn = type === "NHAP";
    const isAdjustment = type === "DIEU_CHINH";
    document.querySelector("#stockMovementTitle").textContent = isIn ? "Nh\u1EADp kho theo l\u00F4" : isAdjustment ? "\u0110i\u1EC1u ch\u1EC9nh ki\u1EC3m k\u00EA" : "Xu\u1EA5t kho theo FEFO";
    document.querySelector("#stockMovementDescription").textContent = isIn
        ? "Nh\u1EADp l\u00F4 m\u1EDBi v\u1EDBi s\u1ED1 l\u00F4, h\u1EA1n d\u00F9ng v\u00E0 l\u00FD do r\u00F5 r\u00E0ng."
        : isAdjustment ? "Nh\u1EADp s\u1ED1 d\u01B0\u01A1ng \u0111\u1EC3 t\u0103ng ho\u1EB7c s\u1ED1 \u00E2m \u0111\u1EC3 gi\u1EA3m t\u1ED3n c\u1EE7a l\u00F4."
            : "Kho t\u1EF1 l\u1EA5y l\u00F4 c\u00F2n h\u1EA1n theo FEFO; l\u00F4 h\u1EBFt h\u1EA1n b\u1ECB b\u1ECF qua.";
    form.elements.drugId.replaceChildren(...pharmacyDrugs.filter((item) => item.isActive).map((item) =>
        new Option(`${item.name} ${item.strength || ""} \u00B7 t\u1ED3n ${item.stock} ${item.unit}`, item.id)));
    const reasons = isIn ? ["Nh\u1EADp h\u00E0ng t\u1EEB nh\u00E0 cung c\u1EA5p", "Tr\u1EA3 h\u00E0ng", "B\u1ED5 sung t\u1ED3n theo l\u00F4"]
        : isAdjustment ? ["\u0110i\u1EC1u ch\u1EC9nh sau ki\u1EC3m k\u00EA", "H\u01B0 h\u1ECFng/h\u1EE7y b\u1ECF", "S\u1EEDa sai s\u1ED1 l\u01B0\u1EE3ng"]
            : ["C\u1EA5p ph\u00E1t n\u1ED9i b\u1ED9", "H\u01B0 h\u1ECFng/h\u1EBFt h\u1EA1n", "Xu\u1EA5t kho kh\u00E1c"];
    form.elements.reasonType.replaceChildren(...reasons.map((reason) => new Option(reason, reason)));
    form.reset();
    form.elements.reasonType.selectedIndex = 0;
    form.elements.quantity.value = "1";
    form.elements.quantity.min = isAdjustment ? "-1000000" : "1";
    form.elements.lotNumber.required = isIn || isAdjustment;
    form.elements.expiryDate.required = isIn || isAdjustment;
    form.querySelector(".lot-field").hidden = !isIn && !isAdjustment;
    form.querySelector(".expiry-field").hidden = !isIn && !isAdjustment;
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
