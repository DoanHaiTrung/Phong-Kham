document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".patient-portal-page .side-nav a").forEach((link) => {
        link.addEventListener("click", () => sessionStorage.setItem("patientPortalVisited", "true"));
    });

    const modal = document.querySelector("#encounterModal");
    const closeButton = document.querySelector("#closeEncounterModal");
    const details = {
        1: { date: "09/12/2026", doctor: "BS. Nguyễn Minh", diagnosis: "Viêm họng cấp", symptoms: "Đau họng, sốt nhẹ", conclusion: "Theo dõi viêm họng cấp", advice: "Uống thuốc đúng liều, tái khám khi cần." },
        2: { date: "22/11/2026", doctor: "BS. Trần Thu", diagnosis: "Khám sức khỏe định kỳ", symptoms: "Không ghi nhận bất thường", conclusion: "Sức khỏe ổn định", advice: "Duy trì chế độ ăn uống và vận động hợp lý." },
        3: { date: "05/10/2026", doctor: "BS. Nguyễn Minh", diagnosis: "Tăng huyết áp nhẹ", symptoms: "Đau đầu nhẹ", conclusion: "Cần theo dõi huyết áp", advice: "Đo huyết áp mỗi ngày và dùng thuốc theo hướng dẫn." },
        4: { date: "18/08/2026", doctor: "BS. Trần Thu", diagnosis: "Khám tổng quát", symptoms: "Không ghi nhận bất thường", conclusion: "Kết quả ổn định", advice: "Tái khám định kỳ sau 6 tháng." }
    };

    function closeEncounterDetails() {
        modal.hidden = true;
    }

    document.querySelectorAll(".timeline-detail").forEach((button) => {
        button.addEventListener("click", () => {
            const item = button.closest("[data-encounter]");
            const data = details[item.dataset.encounter];
            if (!data) return;
            Object.entries(data).forEach(([key, value]) => {
                modal.querySelector(`[data-detail="${key}"]`).textContent = value;
            });
            modal.hidden = false;
        });
    });

    closeButton.addEventListener("click", closeEncounterDetails);
    modal.addEventListener("click", (event) => {
        if (event.target === modal) closeEncounterDetails();
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !modal.hidden) closeEncounterDetails();
    });
});

