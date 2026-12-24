const prescriptionValue = (item, name) => item?.[name] ?? item?.[name[0].toUpperCase() + name.slice(1)] ?? "";
async function initializePrescriptionPage() {
    try { await loadCurrentSession(); } catch { /* Keep cached role data if the session endpoint is unavailable. */ }
    mountPage("Đơn thuốc điện tử", "prescriptions");
    try {
        await loadPrescriptionPage();
        const encounterId = new URLSearchParams(location.search).get("encounterId");
        if (encounterId) await openPrescriptionForm(encounterId);
    } catch (error) {
        showPrescriptionTableMessage("Không tải được đơn thuốc. Kiểm tra API/kết nối rồi tải lại trang.");
        showApiError(error);
    }
}

if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initializePrescriptionPage, { once: true });
else
    void initializePrescriptionPage();

function showPrescriptionTableMessage(message) {
    const table = document.querySelector("#prescriptionsTable");
    const headers = ["Mã đơn", "Bệnh nhân", "Mã BN", "Thuốc", "Ngày kê", "Bác sĩ", "Chẩn đoán", "Trạng thái", "Tổng tiền tạm tính", "Thao tác"];
    fillTable(table, headers, []);
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = headers.length;
    cell.className = "empty";
    cell.textContent = message;
    row.append(cell);
    table.querySelector("tbody").replaceChildren(row);
}

async function loadPrescriptionPage() {
    const currentRole = getCurrentRole();
    const canManage = ["Bác sĩ", "Admin"].includes(currentRole);
    const table = document.querySelector("#prescriptionsTable");
    const statusFilter = document.querySelector("#prescriptionStatusFilter");
    const searchInput = document.querySelector("#prescriptionSearch");
    const dateFrom = document.querySelector("#prescriptionDateFrom");
    const dateTo = document.querySelector("#prescriptionDateTo");
    const priceMin = document.querySelector("#prescriptionPriceMin");
    const priceMax = document.querySelector("#prescriptionPriceMax");
    const pageSummary = document.querySelector("#prescriptionPageSummary");
    const pagination = document.querySelector("#prescriptionPagination");
    const pageSizeSelect = document.querySelector("#prescriptionPageSize");
    const previousPageButton = document.querySelector("#prescriptionPreviousPage");
    const nextPageButton = document.querySelector("#prescriptionNextPage");
    const headers = ["Mã đơn", "Bệnh nhân", "Mã BN", "Thuốc", "Ngày kê", "Bác sĩ", "Chẩn đoán", "Trạng thái", "Tổng tiền tạm tính", "Thao tác"];
    const sortFields = ["id", "patientName", "patientCode", "medicationSummary", "prescribedAt", "doctor", "diagnosis", "status", "totalPrice", null];
    let prescriptions = [];
    let currentPage = 1;
    let pageSize = Number(pageSizeSelect.value) || 25;
    let totalItems = 0;
    let requestVersion = 0;
    let isLoading = false;
    let loadFailed = false;
    let sortBy = "prescribedAt";
    let sortDirection = "desc";
    let searchTimer;

    function filteredPrescriptions() {
        if ((dateFrom.value && dateTo.value && dateFrom.value > dateTo.value)
            || (priceMin.value !== "" && priceMax.value !== "" && Number(priceMin.value) > Number(priceMax.value)))
            return [];

        const minPrice = priceMin.value === "" ? null : Number(priceMin.value);
        const maxPrice = priceMax.value === "" ? null : Number(priceMax.value);
        const keyword = searchInput.value.trim().toLocaleLowerCase("vi");
        const filtered = prescriptions.filter((item) => {
            const status = prescriptionValue(item, "status");
            const prescribedAt = new Date(prescriptionValue(item, "prescribedAt"));
            const dateKey = Number.isNaN(prescribedAt.getTime()) ? "" : [
                prescribedAt.getFullYear(), String(prescribedAt.getMonth() + 1).padStart(2, "0"),
                String(prescribedAt.getDate()).padStart(2, "0")
            ].join("-");
            const total = totalPriceForPrescription(item);
            return (!statusFilter.value || status === statusFilter.value)
                && (!keyword || [prescriptionValue(item, "id"), prescriptionValue(item, "code"), prescriptionValue(item, "patientName"), prescriptionValue(item, "patientCode"), prescriptionValue(item, "doctor"), prescriptionValue(item, "diagnosis")]
                    .join(" ").toLocaleLowerCase("vi").includes(keyword))
                && (!dateFrom.value || dateKey >= dateFrom.value)
                && (!dateTo.value || dateKey <= dateTo.value)
                && (minPrice === null || total >= minPrice)
                && (maxPrice === null || total <= maxPrice);
        });

        const sortValue = (item) => {
            if (sortBy === "totalPrice") return totalPriceForPrescription(item);
            if (sortBy === "prescribedAt") return new Date(prescriptionValue(item, "prescribedAt")).getTime() || 0;
            return String(prescriptionValue(item, sortBy));
        };
        filtered.sort((left, right) => {
            const a = sortValue(left);
            const b = sortValue(right);
            const comparison = typeof a === "number" && typeof b === "number"
                ? a - b
                : a.localeCompare(b, "vi", { sensitivity: "base", numeric: true });
            if (comparison) return sortDirection === "asc" ? comparison : -comparison;
            return String(prescriptionValue(right, "id")).localeCompare(String(prescriptionValue(left, "id")), "vi", { numeric: true });
        });
        return filtered;
    }

    function renderPagination() {
        const pageCount = Math.max(1, Math.ceil(totalItems / pageSize));
        const first = totalItems ? (currentPage - 1) * pageSize + 1 : 0;
        const last = Math.min(currentPage * pageSize, totalItems);
        pageSummary.textContent = totalItems ? `${first}–${last} / ${totalItems.toLocaleString("vi-VN")} đơn thuốc` : "0 đơn thuốc";
        previousPageButton.disabled = currentPage <= 1 || isLoading;
        nextPageButton.disabled = currentPage >= pageCount || isLoading;
        pagination.hidden = totalItems === 0;
    }

    async function editPrescriptionFromList(item) {
        try {
            const prescription = await requestApi(`/prescriptions/${encodeURIComponent(prescriptionValue(item, "id"))}`);
            await openPrescriptionForm(prescriptionValue(prescription, "encounterId"), prescription);
        } catch (error) { showToast(error.message); }
    }

    async function deletePrescriptionFromList(item, button) {
        const id = prescriptionValue(item, "id");
        if (!window.confirm(`Bạn có chắc muốn xóa đơn thuốc ${businessCode("DT", id, prescriptionValue(item, "code"), 6)}?`)) return;
        button.disabled = true;
        try {
            throw new Error("Tính năng xóa đã bị tắt.");
            showToast("Đã xóa đơn thuốc.");
            await loadPage(true);
        } catch (error) {
            button.disabled = false;
            showToast(error.message);
        }
    }

    function renderRows() {
        const filtered = filteredPrescriptions();
        totalItems = filtered.length;
        const startIndex = (currentPage - 1) * pageSize;
        const rows = filtered.slice(startIndex, startIndex + pageSize).map((item) => {
            const action = document.createElement("div");
            action.className = "prescription-actions";
            const detailButton = document.createElement("button");
            detailButton.type = "button";
            detailButton.className = "btn btn-outline btn-sm";
            detailButton.dataset.detailId = item.id;
            detailButton.textContent = "Xem chi tiết";
            setActionButtonIcon(detailButton, "view", "Xem chi tiết đơn thuốc");
            action.append(detailButton);
            if (canManage) {
                const editButton = document.createElement("button");
                editButton.type = "button";
                editButton.className = "btn btn-edit btn-sm";
                editButton.textContent = "Sửa";
                editButton.addEventListener("click", () => void editPrescriptionFromList(item));
                action.append(editButton);
                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.className = "btn btn-danger btn-sm";
                deleteButton.textContent = "Xóa";
                deleteButton.addEventListener("click", () => void deletePrescriptionFromList(item, deleteButton));
            }
            const row = document.createElement("tr");
            row.append(
                createCell(businessCode("DT", prescriptionValue(item, "id"), prescriptionValue(item, "code"), 6), { bold: true }),
                createCell(prescriptionValue(item, "patientName")), createCell(prescriptionValue(item, "patientCode")),
                createCell(prescriptionValue(item, "medicationSummary") || "—"),
                createCell(new Date(prescriptionValue(item, "prescribedAt")).toLocaleDateString("vi-VN")),
                createCell(prescriptionValue(item, "doctor")),
                createCell(prescriptionValue(item, "diagnosis") || "-"),
                createCell(null, { node: statusBadge(prescriptionValue(item, "status")) }),
                createCell(`${totalPriceForPrescription(item).toLocaleString("vi-VN")} ₫`),
                createCell(null, { node: action })
            );
            detailButton.addEventListener("click", () => openPrescriptionDetail(prescriptionValue(item, "id")));
            return row;
        });

        fillTable(table, headers, rows);
        table.querySelectorAll("thead th").forEach((cell, index) => {
            const field = sortFields[index];
            if (!field) return;
            const button = document.createElement("button");
            button.type = "button";
            button.className = "table-sort-button";
            button.textContent = headers[index];
            button.setAttribute("aria-label", `Sắp xếp theo ${headers[index]}`);
            button.setAttribute("aria-sort", sortBy === field ? (sortDirection === "asc" ? "ascending" : "descending") : "none");
            button.addEventListener("click", () => {
                if (sortBy === field) sortDirection = sortDirection === "asc" ? "desc" : "asc";
                else { sortBy = field; sortDirection = "asc"; }
                currentPage = 1;
                renderRows();
            });
            cell.replaceChildren(button);
        });

        if (!rows.length) {
            const emptyRow = document.createElement("tr");
            const emptyCell = document.createElement("td");
            emptyCell.colSpan = headers.length;
            emptyCell.className = "empty";
            emptyCell.textContent = isLoading ? "Đang tải đơn thuốc…"
                : loadFailed ? "Không tải được đơn thuốc. Kiểm tra API/kết nối rồi tải lại trang."
                    : totalItems ? "Không có đơn thuốc khớp bộ lọc." : "Chưa có đơn thuốc.";
            emptyRow.append(emptyCell);
            table.querySelector("tbody").replaceChildren(emptyRow);
        }
        renderPagination();
    }

    async function loadPage(resetPage = false) {
        if (resetPage) currentPage = 1;
        const thisRequest = ++requestVersion;
        isLoading = true;
        loadFailed = false;
        renderRows();
        try {
            const response = await requestApi("/prescriptions");
            if (thisRequest !== requestVersion) return;
            prescriptions = Array.isArray(response) ? response : [];
            isLoading = false;
            renderRows();
        } catch (error) {
            if (thisRequest !== requestVersion) return;
            prescriptions = [];
            totalItems = 0;
            isLoading = false;
            loadFailed = true;
            showApiError(error);
            renderRows();
        }
    }

    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => void loadPage(true), 250);
    });
    [statusFilter, dateFrom, dateTo, priceMin, priceMax].forEach((control) =>
        control.addEventListener("change", () => { currentPage = 1; renderRows(); }));
    pageSizeSelect.addEventListener("change", () => {
        pageSize = Number(pageSizeSelect.value) || 25;
        currentPage = 1;
        renderRows();
    });
    previousPageButton.addEventListener("click", () => {
        if (currentPage > 1) { currentPage--; renderRows(); }
    });
    nextPageButton.addEventListener("click", () => {
        if (currentPage * pageSize < totalItems) { currentPage++; renderRows(); }
    });

    const createButton = document.querySelector("#newPrescription");
    createButton.hidden = getCurrentRole() !== "Admin";
    createButton.onclick = () => { if (getCurrentRole() === "Admin") void openPrescriptionForm(); };
    await loadPage();
}

function totalPriceForPrescription(item) { return Number(prescriptionValue(item, "totalPrice") ?? 0); }

function getCurrentRole() {
    try { return JSON.parse(localStorage.getItem("currentUser") || "null")?.role ?? ""; }
    catch { return ""; }
}

async function openPrescriptionForm(selectedEncounterId = "", existingPrescription = null) {
    if (!["Bác sĩ", "Admin"].includes(getCurrentRole())) {
        showToast("Chỉ bác sĩ mới được kê hoặc sửa đơn thuốc.");
        return;
    }
    const drugCatalogPath = getCurrentRole() === "Bác sĩ" ? "/bac-si/thuoc" : "/drugs";
    const [encounters, drugs] = await Promise.all([
        requestApi("/encounters"),
        requestApi(drugCatalogPath)
    ]);
    const editableExistingId = prescriptionValue(existingPrescription, "encounterId");
    const usableEncounters = encounters
        .filter((item) => {
            const status = String(prescriptionValue(item, "status")).trim().toLocaleLowerCase("vi");
            const isClosed = ["hoàn thành", "đã hoàn thành", "đã hủy", "đã huỷ", "đã hủy bỏ"].includes(status);
            return !isClosed || (editableExistingId && String(prescriptionValue(item, "id")) === String(editableExistingId));
        })
        .sort((left, right) => new Date(prescriptionValue(right, "examinedAt")) - new Date(prescriptionValue(left, "examinedAt")));
    if (usableEncounters.length === 0) {
        showToast("Chưa có lượt khám để kê đơn. Hãy mở lượt khám trước.");
        return;
    }
    if (selectedEncounterId && !usableEncounters.some((item) => String(prescriptionValue(item, "id")) === String(selectedEncounterId))) {
        showToast("Lượt khám đã hoàn tất hoặc không còn hoạt động; không thể kê thêm đơn thuốc.");
        return;
    }

    const modal = document.querySelector("#prescriptionModalTemplate").content.firstElementChild.cloneNode(true);
    modal.querySelector(".panel-head h2").textContent = existingPrescription ? "Sửa đơn thuốc" : "Kê đơn thuốc mới";
    const encounterSelect = modal.querySelector("[name=encounterId]");
    const patientSelect = modal.querySelector("[name=patientId]");
    const diagnosisInput = modal.querySelector("[name=diagnosis]");
    const doctorInput = modal.querySelector("[name=doctor]");
    let currentUser = null;
    try { currentUser = JSON.parse(localStorage.getItem("currentUser") || "null"); } catch { currentUser = null; }
    doctorInput.value = currentUser?.displayName || currentUser?.username || "";

    const patients = new Map();
    usableEncounters.forEach((encounter) => {
        const patientId = prescriptionValue(encounter, "patientCode");
        if (patientId && !patients.has(patientId)) {
            patients.set(patientId, prescriptionValue(encounter, "patientName"));
        }
    });
    patientSelect.replaceChildren(...[...patients.entries()].map(([patientId, patientName]) =>
        new Option(`${patientName} (${patientId})`, patientId)));

    const fillPatientEncounters = (preferredEncounterId = "") => {
        const patientId = patientSelect.value;
        const patientEncounters = usableEncounters.filter((item) => prescriptionValue(item, "patientCode") === patientId);
        encounterSelect.replaceChildren(...patientEncounters.map((encounter) => {
            const id = prescriptionValue(encounter, "id");
            const date = new Date(prescriptionValue(encounter, "examinedAt"));
            const status = prescriptionValue(encounter, "status");
            const option = new Option(
                `${Number.isNaN(date.getTime()) ? "" : `Khám ngày ${date.toLocaleDateString("vi-VN")}`} · ${prescriptionValue(encounter, "diagnosis") || "Chưa có chẩn đoán"} · ${status}`,
                id);
            option.dataset.diagnosis = prescriptionValue(encounter, "diagnosis");
            return option;
        }));
        if (patientEncounters.some((item) => String(prescriptionValue(item, "id")) === String(preferredEncounterId)))
            encounterSelect.value = preferredEncounterId;
        diagnosisInput.value = encounterSelect.selectedOptions[0]?.dataset.diagnosis ?? "";
    };
    selectedEncounterId = prescriptionValue(existingPrescription, "encounterId") || selectedEncounterId;
    const preferredEncounter = usableEncounters.find((item) =>
        String(prescriptionValue(item, "id")) === String(selectedEncounterId));
    const initialPatientId = prescriptionValue(existingPrescription, "patientCode")
        || prescriptionValue(preferredEncounter, "patientCode")
        || patientSelect.options[0]?.value
        || "";
    patientSelect.value = initialPatientId;
    fillPatientEncounters(selectedEncounterId);
    patientSelect.addEventListener("change", () => fillPatientEncounters());
    encounterSelect.addEventListener("change", () => {
        diagnosisInput.value = encounterSelect.selectedOptions[0]?.dataset.diagnosis ?? "";
    });
    if (existingPrescription) {
        patientSelect.disabled = true;
        encounterSelect.disabled = true;
        diagnosisInput.value = prescriptionValue(existingPrescription, "diagnosis");
        modal.querySelector("[name=instructions]").value = prescriptionValue(existingPrescription, "instructions");
    } else if (getCurrentRole() === "Bác sĩ" && selectedEncounterId && encounterSelect.value === selectedEncounterId) {
        patientSelect.disabled = true;
        encounterSelect.disabled = true;
        modal.dataset.lockedEncounterId = selectedEncounterId;
        modal.dataset.lockedPatientId = initialPatientId;
    }

    document.body.append(modal);
    if (existingPrescription?.items?.length) existingPrescription.items.forEach((item) => addPrescriptionRow(modal, drugs, item));
    else addPrescriptionRow(modal, drugs);
    modal.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => modal.remove()));
    modal.querySelector("#addDrug").addEventListener("click", () => addPrescriptionRow(modal, drugs));
    modal.addEventListener("click", (event) => {
        if (event.target.classList.contains("remove-drug")) event.target.closest(".prescription-row").remove();
    });
    modal.querySelector("#prescriptionForm").addEventListener("submit", (event) => savePrescription(event, modal, existingPrescription));
}

function addPrescriptionRow(modal, drugs, existingItem = null) {
    const row = document.querySelector("#prescriptionRowTemplate").content.firstElementChild.cloneNode(true);
    const drugSearch = row.querySelector(".drug-search");
    const drugIdInput = row.querySelector('[name="drugId"]');
    const suggestions = row.querySelector(".drug-suggestions");
    const drugLabel = (drug) => {
        const name = prescriptionValue(drug, "name") || prescriptionValue(drug, "drugName");
        const strength = prescriptionValue(drug, "strength");
        const code = prescriptionValue(drug, "code") || prescriptionValue(drug, "id");
        const stock = prescriptionValue(drug, "stock");
        return `${name}${strength ? ` ${strength}` : ""}${code ? ` · ${code}` : ""}${stock !== "" ? ` · tồn ${stock}` : ""}`;
    };
    const chooseDrug = (drug) => {
        drugIdInput.value = prescriptionValue(drug, "id") || prescriptionValue(drug, "drugId");
        drugSearch.value = drugLabel(drug);
        suggestions.replaceChildren();
        suggestions.hidden = true;
    };
    const renderSuggestions = () => {
        const query = normalizePrescriptionSearch(drugSearch.value.trim());
        suggestions.replaceChildren();
        if (!query) {
            suggestions.hidden = true;
            return;
        }
        const matches = drugs.filter((drug) => normalizePrescriptionSearch([
            prescriptionValue(drug, "id"), prescriptionValue(drug, "code"),
            prescriptionValue(drug, "name"), prescriptionValue(drug, "activeIngredient"),
            prescriptionValue(drug, "strength"), prescriptionValue(drug, "unit")
        ].join(" ")).includes(query)).slice(0, 10);
        if (!matches.length) {
            const empty = document.createElement("div");
            empty.className = "drug-suggestion-empty";
            empty.textContent = "Không tìm thấy thuốc trong danh mục.";
            suggestions.append(empty);
            suggestions.hidden = false;
            return;
        }
        matches.forEach((drug) => {
            const option = document.createElement("button");
            option.type = "button";
            option.className = "drug-suggestion";
            option.setAttribute("role", "option");
            option.textContent = drugLabel(drug);
            option.addEventListener("click", () => chooseDrug(drug));
            suggestions.append(option);
        });
        suggestions.hidden = false;
    };

    drugSearch.addEventListener("input", () => {
        drugIdInput.value = "";
        renderSuggestions();
    });
    drugSearch.addEventListener("focus", renderSuggestions);
    drugSearch.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || suggestions.hidden) return;
        const firstOption = suggestions.querySelector(".drug-suggestion");
        if (firstOption) {
            event.preventDefault();
            firstOption.click();
        }
    });
    suggestions.addEventListener("mousedown", (event) => event.preventDefault());
    drugSearch.addEventListener("blur", () => setTimeout(() => { suggestions.hidden = true; }, 140));

    if (existingItem) {
        const existingDrugId = prescriptionValue(existingItem, "drugId");
        const existingDrug = drugs.find((drug) => String(prescriptionValue(drug, "id")) === String(existingDrugId));
        if (existingDrug) chooseDrug(existingDrug);
        else {
            drugIdInput.value = existingDrugId;
            drugSearch.value = `${prescriptionValue(existingItem, "drugName")}${prescriptionValue(existingItem, "strength") ? ` ${prescriptionValue(existingItem, "strength")}` : ""} (thuốc hiện tại)`;
        }
        row.querySelector('[name="quantity"]').value = prescriptionValue(existingItem, "quantity");
        row.querySelector('[name="dosage"]').value = prescriptionValue(existingItem, "dosage");
        const routeSelect = row.querySelector("[name=route]");
        const existingRoute = prescriptionValue(existingItem, "route");
        if (![...routeSelect.options].some((option) => option.value === existingRoute))
            routeSelect.add(new Option(existingRoute, existingRoute));
        routeSelect.value = existingRoute;
        row.querySelector('[name="days"]').value = prescriptionValue(existingItem, "days");
    } else {
        row.querySelector("[name=route]").value = "Uống sau ăn";
    }
    modal.querySelector("#prescriptionItems").append(row);
}

async function savePrescription(event, modal, existingPrescription = null) {
    event.preventDefault();
    const form = new FormData(event.target);
    const encounterId = prescriptionValue(existingPrescription, "encounterId") || modal.dataset.lockedEncounterId || form.get("encounterId");
    const patientId = prescriptionValue(existingPrescription, "patientCode") || modal.dataset.lockedPatientId || form.get("patientId");
    const rows = [...modal.querySelectorAll(".prescription-row")];
    const unselectedDrug = rows.find((row) => !row.querySelector('[name="drugId"]').value);
    if (unselectedDrug) {
        showToast("Gõ tên thuốc rồi chọn một thuốc trong danh sách gợi ý.");
        unselectedDrug.querySelector(".drug-search").focus();
        return;
    }
    const items = rows.map((row) => ({
        drugId: row.querySelector('[name="drugId"]').value,
        quantity: Number(row.querySelector("[name=quantity]").value),
        dosage: row.querySelector("[name=dosage]").value,
        route: row.querySelector("[name=route]").value,
        days: Number(row.querySelector("[name=days]").value)
    }));
    if (!encounterId || !patientId || items.length === 0) {
        showToast("Chọn lượt khám và thêm ít nhất một thuốc.");
        return;
    }
    try {
        await requestApi(existingPrescription ? `/prescriptions/${encodeURIComponent(existingPrescription.id)}` : "/prescriptions", {
            method: existingPrescription ? "PUT" : "POST",
            body: JSON.stringify({
                encounterId,
                patientId,
                diagnosis: form.get("diagnosis"),
                instructions: form.get("instructions"),
                items
            })
        });
        modal.remove();
        showToast("Đã lưu đơn thuốc.");
        const query = new URLSearchParams(location.search);
        if (getCurrentRole() === "Bác sĩ" && query.get("encounterId")) {
            const encounter = await requestApi(`/encounters/${encodeURIComponent(encounterId)}`);
            const returnParams = new URLSearchParams({ patientId: String(patientId) });
            const appointmentId = prescriptionValue(encounter, "appointmentId");
            if (appointmentId) returnParams.set("appointmentId", appointmentId);
            window.location.href = `kham-benh.html?${returnParams}`;
            return;
        }
        await loadPrescriptionPage();
    } catch (error) {
        showToast(error.message);
    }
}

async function openPrescriptionDetail(id) {
    const prescription = await requestApi(`/prescriptions/${id}`);
    const modal = document.querySelector("#detailModalTemplate").content.firstElementChild.cloneNode(true);
    modal.querySelector("[data-detail-title]").textContent = `Chi tiết đơn thuốc ${businessCode("DT", id, prescription.code ?? prescription.maDonThuocCode, 6)}`;
    modal.querySelector("[data-patient]").textContent = prescription.patientName;
    modal.querySelector("[data-birth]").textContent = prescription.patientDateOfBirth ?? "";
    modal.querySelector("[data-gender]").textContent = prescription.patientGender ?? "";
    modal.querySelector("[data-diagnosis]").textContent = prescription.diagnosis ?? "-";
    modal.querySelector("[data-doctor]").textContent = prescription.doctor;
    modal.querySelector("[data-instructions]").textContent = prescription.instructions ?? "-";
    fillTable(modal.querySelector("[data-detail-table]"), ["STT", "Tên thuốc", "ĐVT", "SL", "Liều dùng", "Đường dùng", "Số ngày"], prescription.items.map((item, index) => {
        const row = document.createElement("tr");
        row.append(
            createCell(index + 1),
            createCell(`${item.drugName} ${item.strength ?? ""}`),
            createCell(item.unit),
            createCell(item.quantity),
            createCell(item.dosage),
            createCell(item.route),
            createCell(item.days)
        );
        return row;
    }));
    document.body.append(modal);
    modal.querySelector("[data-close]").addEventListener("click", () => modal.remove());
    modal.querySelector("#printPrescription").addEventListener("click", () => printPrescription(prescription));
    const currentRole = getCurrentRole();
    const canManage = ["Bác sĩ", "Admin"].includes(currentRole);
    const canPay = ["Chờ thanh toán", "Chờ cấp phát", "Đã lập hóa đơn"].includes(prescription.status);
    const canEdit = true;
    if (["Dược sĩ", "Admin"].includes(currentRole) && canPay) {
        const paymentButton = document.createElement("button");
        paymentButton.type = "button";
        paymentButton.className = "btn btn-success btn-sm";
        paymentButton.textContent = "Thanh toán & cấp phát";
        paymentButton.addEventListener("click", () => settlePrescriptionForPharmacist(prescription.id, modal));
        modal.querySelector(".actions").prepend(paymentButton);
    }
    if (canManage && canEdit) {
        const actions = modal.querySelector(".actions");
        const editButton = document.createElement("button");
        editButton.type = "button"; editButton.className = "btn btn-edit btn-sm"; editButton.textContent = "Sửa đơn";
        editButton.addEventListener("click", async () => {
            modal.remove();
            await openPrescriptionForm(prescription.encounterId, prescription);
        });
        actions.prepend(editButton);
        if (canManage) {
            const deleteButton = document.createElement("button");
            deleteButton.type = "button"; deleteButton.className = "btn btn-danger btn-sm"; deleteButton.textContent = "Xóa đơn";
            deleteButton.addEventListener("click", async () => {
                if (!window.confirm("Xác nhận xóa đơn thuốc này?")) return;
                try {
                    throw new Error("Tính năng xóa đã bị tắt.");
                    modal.remove();
                    showToast("Đã xóa đơn thuốc.");
                    await loadPrescriptionPage();
                } catch (error) { showToast(error.message); }
            });
        }
    }
}

async function settlePrescriptionForPharmacist(id, modal) {
    let printWindow = null;
    try {
        const paymentMethod = await choosePaymentMethod("Tiền mặt", () => { printWindow = window.open("", "_blank"); });
        if (!paymentMethod) return;
        const result = await requestApi(`/prescriptions/${encodeURIComponent(id)}/payment`, {
            method: "POST", body: JSON.stringify({ paymentMethod })
        });
        const invoice = result.invoice ?? await requestApi(`/invoices/${encodeURIComponent(result.invoiceId)}`);
        const money = (value) => `${Number(value ?? 0).toLocaleString("vi-VN")} đ`;
        const items = invoice.items ?? invoice.Items ?? [];
        const invoiceId = invoice.code ?? invoice.Code ?? invoice.id ?? invoice.Id ?? result.invoiceId;
        const rows = (items.length ? items : [null]).map((item) => [
            invoiceId, invoice.patientName ?? invoice.PatientName, invoice.patientCode ?? invoice.PatientCode ?? invoice.patientId ?? invoice.PatientId,
            invoice.createdAt ?? invoice.CreatedAt ? new Date(invoice.createdAt ?? invoice.CreatedAt).toLocaleString("vi-VN") : "",
            invoice.paymentMethod ?? invoice.PaymentMethod ?? paymentMethod, invoice.status ?? invoice.Status,
            Number(invoice.examinationFee ?? invoice.ExaminationFee ?? 0), Number(invoice.medicineFee ?? invoice.MedicineFee ?? 0),
            Number(invoice.serviceFee ?? invoice.ServiceFee ?? 0), item?.description ?? item?.Description ?? "Tổng hóa đơn",
            item?.quantity ?? item?.Quantity ?? "", Number(item?.unitPrice ?? item?.UnitPrice ?? 0),
            Number(item?.lineTotal ?? item?.LineTotal ?? invoice.total ?? invoice.Total ?? 0)
        ]);
        exportExcelFile(["Mã hóa đơn", "Bệnh nhân", "Mã bệnh nhân", "Ngày lập", "Phương thức", "Trạng thái", "Phí khám", "Tiền thuốc", "Dịch vụ", "Khoản thu", "SL", "Đơn giá", "Thành tiền"],
            rows, `${invoiceId}.xls`, "Hóa đơn");
        const summary = [
            ["Mã hóa đơn", invoiceId], ["Bệnh nhân", invoice.patientName ?? invoice.PatientName],
            ["Mã bệnh nhân", invoice.patientCode ?? invoice.PatientCode ?? invoice.patientId ?? invoice.PatientId],
            ["Ngày lập", invoice.createdAt ?? invoice.CreatedAt ? new Date(invoice.createdAt ?? invoice.CreatedAt).toLocaleString("vi-VN") : "—"],
            ["Phương thức / trạng thái", `${invoice.paymentMethod ?? invoice.PaymentMethod ?? paymentMethod} · ${invoice.status ?? invoice.Status ?? "Đã thanh toán"}`],
            ["Tiền khám / thuốc / dịch vụ", `${money(invoice.examinationFee ?? invoice.ExaminationFee)} / ${money(invoice.medicineFee ?? invoice.MedicineFee)} / ${money(invoice.serviceFee ?? invoice.ServiceFee)}`],
            ["Tổng cộng", money(invoice.total ?? invoice.Total)]
        ];
        const printableRows = (items.length ? items : [null]).map((item) => [
            item?.description ?? item?.Description ?? "Tổng hóa đơn", item?.quantity ?? item?.Quantity ?? "",
            money(item?.unitPrice ?? item?.UnitPrice), money(item?.lineTotal ?? item?.LineTotal ?? invoice.total ?? invoice.Total)
        ]);
        printTableAsPdf("Hóa đơn thanh toán", "Yuna Clinic · Bản in hóa đơn",
            ["Khoản thu", "SL", "Đơn giá", "Thành tiền"], printableRows, String(invoiceId), summary, printWindow);
        modal.remove();
        showToast("Đã thanh toán, cấp phát; Excel đã tải và tab xem trước đã mở.");
        await loadPrescriptionPage();
    } catch (error) { printWindow?.close(); showToast(error.message); }
}

function printPrescription(prescription) {
    const printWindow = window.open("", "_blank", "width=900,height=900");
    if (!printWindow) return;
    const documentElement = printWindow.document.documentElement;
    documentElement.lang = "vi";
    const meta = document.createElement("meta");
    meta.charset = "utf-8";
    const title = document.createElement("title");
    title.textContent = "Đơn thuốc BM-03";
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = new URL("../css/don-thuoc.css", window.location.href).href;
    printWindow.document.head.append(meta, title, stylesheet);

    const printDocument = document.querySelector("#printTemplate").content.cloneNode(true);
    printDocument.querySelector("[data-print-patient]").textContent = prescription.patientName;
    printDocument.querySelector("[data-print-birth]").textContent = prescription.patientDateOfBirth ?? "........";
    printDocument.querySelector("[data-print-gender]").textContent = prescription.patientGender ?? "........";
    printDocument.querySelector("[data-print-phone]").textContent = prescription.patientPhone ?? "........";
    printDocument.querySelector("[data-print-diagnosis]").textContent = prescription.diagnosis ?? "................................";
    printDocument.querySelector("[data-print-instructions]").textContent = prescription.instructions ?? "................................";
    printDocument.querySelector("[data-print-doctor]").textContent = prescription.doctor;
    fillTable(printDocument.querySelector("[data-print-table]"), ["STT", "Tên thuốc, hàm lượng", "ĐVT", "Số lượng", "Liều dùng", "Đường dùng", "Số ngày"], prescription.items.map((item, index) => {
        const row = document.createElement("tr");
        row.append(
            createCell(index + 1),
            createCell(`${item.drugName} ${item.strength ?? ""}`),
            createCell(item.unit),
            createCell(item.quantity),
            createCell(item.dosage),
            createCell(item.route),
            createCell(item.days)
        );
        return row;
    }));
    printWindow.document.body.append(printDocument);
    const actions = printWindow.document.createElement("div");
    actions.className = "document-actions";
    actions.innerHTML = '<button type="button">In / Lưu PDF</button><button type="button">Tải Word</button>';
    printWindow.document.body.prepend(actions);
    const [printButton, wordButton] = actions.querySelectorAll("button");
    printButton.addEventListener("click", () => printWindow.print());
    wordButton.addEventListener("click", () => {
        const blob = new Blob([printWindow.document.documentElement.outerHTML], { type: "application/msword" });
        const link = printWindow.document.createElement("a");
        link.href = URL.createObjectURL(blob); link.download = "don-thuoc.doc"; link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    const style = printWindow.document.createElement("style");
    style.textContent = ".document-actions{display:flex;gap:8px;margin:16px auto;max-width:900px}.document-actions button{padding:8px 12px;border:1px solid #d45f3a;border-radius:6px;background:#fff0e9;color:#b94d2d;cursor:pointer}@media print{.document-actions{display:none}}";
    printWindow.document.head.append(style);
}
