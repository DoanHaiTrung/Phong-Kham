document.addEventListener("DOMContentLoaded", async () => {
    const query = new URLSearchParams(window.location.search);
    const isPatientView = query.get("view") === "mine";
    const patientId = Number(query.get("patientId"));
    mountPage(isPatientView ? "Lịch hẹn của tôi" : "Quản lý lịch hẹn", "appointments");
    document.querySelector("#appointmentCreateButton").hidden = isPatientView;
    try {
        const path = isPatientView && patientId > 0 ? `/appointments?patientId=${patientId}` : "/appointments";
        const appointments = await requestApi(path);
        renderAppointments(appointments);
        document.querySelector("#appointmentSource").textContent = isPatientView
            ? "Đây là các lịch hẹn của bệnh nhân đang đăng nhập."
            : "Bạn đang xem toàn bộ lịch hẹn để quản lý và điều phối cho phòng khám.";
    } catch (error) {
        renderAppointments(createDemoAppointments());
        document.querySelector("#appointmentSource").textContent = "Đang hiển thị dữ liệu lịch hẹn mẫu. Khi API PhongKhamm chạy, trang sẽ tự đọc dữ liệu từ SQL Server.";
    }
});

function renderAppointments(appointments) {
    const rows = appointments.map((item) => {
        const action = document.createElement("button");
        action.className = "btn light";
        action.textContent = "Xem chi tiết";
        const row = document.createElement("tr");
        row.append(
            createCell(businessCode("LH", item.id, item.code ?? item.maLichHenCode, 6), { bold: true }),
            createCell(item.patientName),
            createCell(new Date(item.startAt).toLocaleString("vi-VN")),
            createCell(item.specialty),
            createCell(item.doctor),
            createCell(null, { node: statusBadge(item.status) }),
            createCell(null, { node: action })
        );
        return row;
    });
    fillTable(document.querySelector("#appointmentsTable"), ["Mã lịch", "Bệnh nhân", "Thời gian", "Chuyên khoa", "Bác sĩ", "Trạng thái", "Thao tác"], rows);
    setupSearch();
}

function createDemoAppointments() {
    const patients = [
        "Nguyễn Văn An", "Trần Thị Bích", "Lê Minh Quân", "Phạm Ngọc Mai", "Đỗ Hoàng Nam",
        "Vũ Thu Hà", "Hoàng Đức Anh", "Bùi Khánh Linh", "Đặng Quốc Huy", "Nguyễn Thùy Dương",
        "Trịnh Minh Châu", "Phan Gia Bảo", "Lý Thanh Tâm", "Cao Mỹ Linh", "Dương Hải Yến"
    ];
    const specialties = ["Nội tổng quát", "Tai mũi họng", "Tim mạch", "Da liễu", "Nhi khoa"];
    const doctors = ["BS. Nguyễn Minh", "BS. Trần Thu", "BS. Lê Hoàng Nam"];
    const statuses = ["Đã xác nhận", "Chờ xác nhận", "Đang khám", "Đã xác nhận", "Đã hủy"];
    const start = new Date();
    start.setHours(8, 0, 0, 0);
    return patients.map((patientName, index) => {
        const date = new Date(start);
        date.setDate(start.getDate() + Math.floor(index / 5));
        date.setMinutes((index % 5) * 30);
        return {
            id: index + 1,
            patientName,
            startAt: date.toISOString(),
            specialty: specialties[index % specialties.length],
            doctor: doctors[index % doctors.length],
            status: statuses[index % statuses.length]
        };
    });
}
