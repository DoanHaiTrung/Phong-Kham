document.addEventListener("DOMContentLoaded", () => {
    const modal = document.querySelector("#encounterModal");
    const bookingModal = document.querySelector("#bookingModal");
    const bookingForm = document.querySelector("#bookingForm");
    const apiError = document.querySelector("#portalError");
    let encounters = [];

    document.querySelectorAll("[data-section]").forEach((link) => link.addEventListener("click", () => showSection(link.dataset.section)));
    window.addEventListener("hashchange", () => showSection(location.hash.slice(1)));
    document.querySelector("#retryPortal")?.addEventListener("click", loadPortal);
    document.querySelector("[data-logout]")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        localStorage.removeItem("currentUser");
    });
    document.querySelector("#closeEncounterModal")?.addEventListener("click", () => { modal.hidden = true; });
    modal?.addEventListener("click", (event) => { if (event.target === modal) modal.hidden = true; });
    document.querySelector("#openBooking")?.addEventListener("click", openBooking);
    document.querySelector("#closeBooking")?.addEventListener("click", () => { bookingModal.hidden = true; });
    document.querySelector("#cancelBooking")?.addEventListener("click", () => { bookingModal.hidden = true; });
    bookingModal?.addEventListener("click", (event) => { if (event.target === bookingModal) bookingModal.hidden = true; });
    bookingForm?.addEventListener("submit", submitBooking);

    showSection(location.hash.slice(1) || "overview");
    loadPortal();

    function showSection(name) {
        const section = document.querySelector(`[data-panel="${CSS.escape(name)}"]`) ? name : "overview";
        document.querySelectorAll("[data-panel]").forEach((panel) => { panel.hidden = panel.dataset.panel !== section; });
        document.querySelectorAll("[data-section]").forEach((link) => {
            const active = link.dataset.section === section;
            link.classList.toggle("active", active);
            if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
        });
    }

    async function loadPortal() {
        apiError.hidden = true;
        try {
            const [profile, appointments, loadedEncounters, prescriptions, invoices] = await Promise.all([
                patientApi("/portal/profile"), patientApi("/portal/appointments"), patientApi("/portal/encounters"),
                patientApi("/portal/prescriptions"), patientApi("/portal/invoices")
            ]);
            encounters = loadedEncounters || [];
            renderProfile(profile);
            renderAppointments(appointments || []);
            renderEncounters(encounters);
            renderPrescriptions(prescriptions || []);
            renderInvoices(invoices || []);
        } catch (error) {
            apiError.hidden = false;
            apiError.querySelector("p").textContent = error.message;
            document.querySelector("#recentEncounters").replaceChildren(emptyMessage("Chưa thể tải dữ liệu lịch sử khám."));
        }
    }

    function renderProfile(profile) {
        const name = value(profile, "name", "Name") || "Bệnh nhân";
        document.querySelector("#patientGreeting").textContent = `Xin chào, ${name}`;
        document.querySelector("#patientAvatar").textContent = initials(name);
        setProfile("name", name);
        setProfile("birthDate", formatDate(value(profile, "dateOfBirth", "DateOfBirth")));
        setProfile("phone", value(profile, "phone", "Phone"));
        setProfile("email", value(profile, "email", "Email"));
        setProfile("history", value(profile, "history", "History"));
        setProfile("allergy", value(profile, "allergy", "Allergy"));
    }

    function renderAppointments(items) {
        const now = Date.now();
        const upcoming = items.filter((item) => {
            const status = String(value(item, "status", "Status")).toLowerCase();
            return new Date(value(item, "startAt", "StartAt")).getTime() >= now
                && !isCancelled(status) && !isCompleted(status);
        })
            .sort((a, b) => new Date(value(a, "startAt", "StartAt")) - new Date(value(b, "startAt", "StartAt")));
        metric("appointments", upcoming.length);
        document.querySelector('[data-subtitle="appointments"]').textContent = upcoming.length ? "Lịch đã được đặt" : "Chưa có lịch sắp tới";
        const next = upcoming[0];
        document.querySelector("#upcomingNotice")?.remove();
        if (next) {
            const notice = document.createElement("section");
            notice.className = "notice";
            notice.textContent = `Lịch khám tiếp theo: ${formatDateTime(value(next, "startAt", "StartAt"))} · ${value(next, "doctor", "Doctor") || "Đang chờ phân công"}.`;
            document.querySelector("#patientMetrics").after(notice);
            notice.id = "upcomingNotice";
        }
        const list = document.querySelector("#appointmentList");
        list.replaceChildren(...(items.length ? items.map((item) => {
            const entry = listItem(formatDateTime(value(item, "startAt", "StartAt")),
                `${value(item, "specialty", "Specialty") || "Lịch khám"} · ${value(item, "doctor", "Doctor") || "Chưa phân công"}`,
                `${value(item, "status", "Status") || "Chờ xác nhận"}${value(item, "reason", "Reason") ? ` · ${value(item, "reason", "Reason")}` : ""}`);
            const startAt = new Date(value(item, "startAt", "StartAt"));
            const status = String(value(item, "status", "Status")).toLowerCase();
            if (!Number.isNaN(startAt.getTime()) && startAt > new Date() && !isCancelled(status) && !isCompleted(status)) {
                const cancel = document.createElement("button");
                cancel.type = "button"; cancel.className = "btn btn-danger-outline btn-sm appointment-cancel"; cancel.textContent = "Hủy lịch";
                setActionButtonIcon(cancel, "close", "Hủy lịch hẹn");
                cancel.addEventListener("click", () => cancelAppointment(item, cancel));
                entry.querySelector(".timeline-content").append(cancel);
            }
            return entry;
        }) : [emptyMessage("Bạn chưa có lịch hẹn.") ]));
    }

    function openBooking() {
        const startInput = bookingForm.elements.startAt;
        const soon = new Date(Date.now() + 60 * 60 * 1000);
        soon.setMinutes(Math.ceil(soon.getMinutes() / 30) * 30, 0, 0);
        const local = new Date(soon.getTime() - soon.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        startInput.min = local;
        startInput.value = local;
        bookingForm.querySelector("[data-feedback]")?.remove();
        bookingModal.hidden = false;
    }

    async function submitBooking(event) {
        event.preventDefault();
        const submit = bookingForm.querySelector('[type="submit"]');
        const data = new FormData(bookingForm);
        submit.disabled = true;
        try {
            await patientApi("/portal/appointments", { method: "POST", body: JSON.stringify({
                specialty: String(data.get("specialty")).trim(),
                startAt: new Date(String(data.get("startAt"))).toISOString(),
                reason: String(data.get("reason") || "").trim()
            }) });
            bookingModal.hidden = true;
            bookingForm.reset();
            await loadPortal();
        } catch (error) {
            showBookingFeedback(error.message);
        } finally { submit.disabled = false; }
    }

    async function cancelAppointment(item, button) {
        const id = value(item, "id", "Id");
        if (!id) return;
        button.disabled = true;
        try {
            await patientApi(`/portal/appointments/${encodeURIComponent(id)}`, { method: "DELETE" });
            await loadPortal();
        } catch (error) {
            button.disabled = false;
            window.alert(error.message);
        }
    }

    function showBookingFeedback(message) {
        let feedback = bookingForm.querySelector("[data-feedback]");
        if (!feedback) { feedback = document.createElement("p"); feedback.dataset.feedback = ""; feedback.className = "booking-feedback"; feedback.setAttribute("role", "alert"); bookingForm.prepend(feedback); }
        feedback.textContent = message;
    }

    function renderEncounters(items) {
        metric("encounters", items.length);
        const recent = [...items].sort((a, b) => new Date(value(b, "examinedAt", "ExaminedAt")) - new Date(value(a, "examinedAt", "ExaminedAt"))).slice(0, 6);
        const list = document.querySelector("#recentEncounters");
        list.replaceChildren(...(recent.length ? recent.map((item) => {
            const entry = listItem(formatDate(value(item, "examinedAt", "ExaminedAt")), value(item, "diagnosis", "Diagnosis") || "Chưa có chẩn đoán",
                `${value(item, "doctor", "Doctor") || ""} · ${value(item, "status", "Status") || ""}`);
            const button = document.createElement("button");
            button.type = "button"; button.className = "btn btn-outline btn-sm timeline-detail"; button.textContent = "Xem chi tiết";
            setActionButtonIcon(button, "view", "Xem chi tiết hồ sơ");
            button.addEventListener("click", () => showEncounter(item));
            entry.querySelector(".timeline-content").append(button);
            return entry;
        }) : [emptyMessage("Chưa có lịch sử khám.")]));
    }

    function renderPrescriptions(items) {
        metric("prescriptions", items.length);
        const list = document.querySelector("#prescriptionList");
        list.replaceChildren(...(items.length ? items.map((item) => listItem(
            formatDate(value(item, "prescribedAt", "PrescribedAt")),
            value(item, "diagnosis", "Diagnosis") || "Đơn thuốc",
            `${value(item, "doctor", "Doctor") || ""} · ${value(item, "status", "Status") || ""}`
        )) : [emptyMessage("Bạn chưa có đơn thuốc.")]));
    }

    function renderInvoices(items) {
        const body = document.querySelector("#invoiceList");
        const unpaid = items.filter((item) => /chưa|nợ|pending/i.test(value(item, "status", "Status") || ""));
        const balance = unpaid.reduce((sum, item) => sum + Number(value(item, "total", "Total") || 0), 0);
        metric("balance", formatMoney(balance));
        if (!items.length) {
            const row = document.createElement("tr"); row.append(cell("Bạn chưa có hóa đơn.", true)); body.replaceChildren(row); return;
        }
        body.replaceChildren(...items.map((item) => {
            const row = document.createElement("tr");
            row.append(cell(value(item, "code", "Code") || value(item, "id", "Id")),
                cell(formatDate(value(item, "createdAt", "CreatedAt"))),
                cell(value(item, "diagnosis", "Diagnosis") || "Dịch vụ khám"),
                cell(formatMoney(value(item, "total", "Total"))), cell(value(item, "status", "Status") || "Chưa xác định"));
            return row;
        }));
    }

    function showEncounter(item) {
        const fields = {
            date: formatDate(value(item, "examinedAt", "ExaminedAt")), doctor: value(item, "doctor", "Doctor"),
            diagnosis: value(item, "diagnosis", "Diagnosis"), symptoms: value(item, "symptoms", "Symptoms"),
            status: value(item, "status", "Status"), advice: value(item, "advice", "Advice")
        };
        Object.entries(fields).forEach(([key, text]) => { modal.querySelector(`[data-detail="${key}"]`).textContent = text || "—"; });
        modal.hidden = false;
    }

    function setProfile(field, text) { document.querySelector(`[data-profile="${field}"]`).textContent = text || "Chưa cập nhật"; }
    function metric(name, number) { document.querySelector(`[data-metric="${name}"]`).textContent = String(number).padStart(name === "balance" ? 1 : 2, "0"); }
    function cell(text, empty = false) { const node = document.createElement("td"); node.textContent = text || "—"; if (empty) node.className = "empty"; return node; }
    function listItem(when, title, detail) {
        const article = document.createElement("article"); article.className = "timeline-item";
        const time = document.createElement("time"); time.className = "timeline-time"; time.textContent = when || "—";
        const content = document.createElement("div"); content.className = "timeline-content";
        const heading = document.createElement("b"); heading.textContent = title || "—";
        const subtitle = document.createElement("span"); subtitle.className = "muted"; subtitle.textContent = detail || "";
        content.append(heading, subtitle); article.append(time, content); return article;
    }
    function emptyMessage(message) { const p = document.createElement("p"); p.className = "empty"; p.textContent = message; return p; }
    function value(record, lower, upper) { return record?.[lower] ?? record?.[upper] ?? ""; }
    function isCancelled(status) { return status.includes("hủy") || status.includes("huỷ") || status.includes("cancel"); }
    function isCompleted(status) { return status.includes("hoàn thành") || status.includes("completed"); }
    function formatDate(raw) { const date = raw ? new Date(raw) : null; return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("vi-VN") : "—"; }
    function formatDateTime(raw) { const date = raw ? new Date(raw) : null; return date && !Number.isNaN(date.getTime()) ? date.toLocaleString("vi-VN", { dateStyle: "medium", timeStyle: "short" }) : "—"; }
    function formatMoney(raw) { return `${new Intl.NumberFormat("vi-VN").format(Number(raw) || 0)} ₫`; }
    function initials(name) { return name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("").toUpperCase() || "BN"; }
});
