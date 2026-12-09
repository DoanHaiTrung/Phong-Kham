SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE PhongKhamm;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.VaiTro)
BEGIN
    INSERT dbo.VaiTro (TenVaiTro, MoTa)
    VALUES (N'Admin', N'Quản trị toàn hệ thống'), (N'Lễ tân', N'Tiếp nhận bệnh nhân và lịch hẹn'),
           (N'Bác sĩ', N'Khám bệnh và kê đơn'), (N'Dược sĩ', N'Quản lý thuốc và cấp phát'),
           (N'Bệnh nhân', N'Đặt lịch và xem thông tin cá nhân');
END;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Thuoc)
BEGIN
    INSERT dbo.Thuoc (TenThuoc, HoatChat, HamLuong, DonViTinh, SoLuongTon, HanSuDung, DonGia)
    VALUES (N'Paracetamol', N'Paracetamol', N'500mg', N'Viên', 850, '2028-12-31', 1500),
           (N'Amoxicillin', N'Amoxicillin', N'500mg', N'Viên', 42, '2027-05-31', 2500),
           (N'Loratadine', N'Loratadine', N'10mg', N'Viên', 18, '2027-01-31', 3000);
END;
GO

;WITH SoThuTu AS
(
    SELECT TOP (2000) ROW_NUMBER() OVER (ORDER BY a.object_id, b.object_id) AS So
    FROM sys.all_objects a CROSS JOIN sys.all_objects b
)
INSERT dbo.BenhNhan (HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng)
SELECT CONCAT(N'Bệnh nhân demo ', So), DATEADD(DAY, -((So * 37) % 18000), CAST('2025-01-01' AS DATE)),
       IIF(So % 2 = 0, N'Nữ', N'Nam'), CONCAT('0999', RIGHT(CONCAT('000000', So), 6)),
       CONCAT('demo', So, '@phongkham.local'), CONCAT(N'Địa chỉ demo số ', So),
       IIF(So % 5 = 0, N'Tiền sử tăng huyết áp', N'Không có'), IIF(So % 7 = 0, N'Dị ứng thuốc', N'Không có')
FROM SoThuTu
WHERE NOT EXISTS (SELECT 1 FROM dbo.BenhNhan b WHERE b.SoDienThoai = CONCAT('0999', RIGHT(CONCAT('000000', So), 6)));
GO

;WITH BenhNhanDemo AS
(
    SELECT TOP (2000) MaBenhNhan, ROW_NUMBER() OVER (ORDER BY MaBenhNhan) AS So
    FROM dbo.BenhNhan WHERE SoDienThoai LIKE '0999%'
)
INSERT dbo.LichHen (MaBenhNhan, BacSi, ChuyenKhoa, ThoiGianHen, LyDoKham, TrangThai)
SELECT MaBenhNhan, IIF(So % 2 = 0, N'BS. Trần Thu', N'BS. Nguyễn Minh'), IIF(So % 2 = 0, N'Nội tổng quát', N'Tai mũi họng'),
       DATEADD(DAY, So % 30, SYSUTCDATETIME()), N'Khám định kỳ demo', IIF(So % 3 = 0, N'Đã xác nhận', N'Chờ xác nhận')
FROM BenhNhanDemo p
WHERE NOT EXISTS (SELECT 1 FROM dbo.LichHen h WHERE h.MaBenhNhan = p.MaBenhNhan);
GO

;WITH HenDemo AS
(
    SELECT TOP (2000) h.MaLichHen, h.MaBenhNhan, h.BacSi, ROW_NUMBER() OVER (ORDER BY h.MaLichHen) AS So
    FROM dbo.LichHen h WHERE h.LyDoKham = N'Khám định kỳ demo'
)
INSERT dbo.LanKham (MaBenhNhan, MaLichHen, BacSi, TrieuChung, ChanDoan, Mach, HuyetAp, NhietDo, LoiDan, TrangThai)
SELECT MaBenhNhan, MaLichHen, BacSi, N'Đau đầu, mệt mỏi nhẹ', IIF(So % 2 = 0, N'Cảm cúm thông thường', N'Viêm họng cấp'),
       70 + (So % 15), N'120/80', 36.5 + (So % 4) * 0.1, N'Nghỉ ngơi và uống đủ nước', N'Hoàn thành'
FROM HenDemo h
WHERE NOT EXISTS (SELECT 1 FROM dbo.LanKham k WHERE k.MaLichHen = h.MaLichHen);
GO

;WITH KhamDemo AS
(
    SELECT TOP (2000) k.MaLanKham, k.MaBenhNhan, k.ChanDoan, ROW_NUMBER() OVER (ORDER BY k.MaLanKham) AS So
    FROM dbo.LanKham k JOIN dbo.LichHen h ON h.MaLichHen = k.MaLichHen WHERE h.LyDoKham = N'Khám định kỳ demo'
)
INSERT dbo.DonThuoc (MaLanKham, MaBenhNhan, BacSi, ChanDoan, LoiDan, TrangThai)
SELECT MaLanKham, MaBenhNhan, N'BS. Nguyễn Minh', ChanDoan, N'Dùng thuốc đúng liều, tái khám khi cần', N'Chờ cấp phát'
FROM KhamDemo k
WHERE NOT EXISTS (SELECT 1 FROM dbo.DonThuoc d WHERE d.MaLanKham = k.MaLanKham);
GO

;WITH DonDemo AS
(
    SELECT TOP (2000) d.MaDonThuoc, ROW_NUMBER() OVER (ORDER BY d.MaDonThuoc) AS So
    FROM dbo.DonThuoc d JOIN dbo.LanKham k ON k.MaLanKham = d.MaLanKham JOIN dbo.LichHen h ON h.MaLichHen = k.MaLichHen WHERE h.LyDoKham = N'Khám định kỳ demo'
)
INSERT dbo.ChiTietDonThuoc (MaDonThuoc, MaThuoc, SoLuong, LieuDung, DuongDung, SoNgayDung)
SELECT MaDonThuoc, IIF(So % 2 = 0, 1, 2), 10, N'1 viên x 2 lần/ngày', N'Uống sau ăn', 5
FROM DonDemo d
WHERE NOT EXISTS (SELECT 1 FROM dbo.ChiTietDonThuoc c WHERE c.MaDonThuoc = d.MaDonThuoc);
GO

;WITH KhamDemo AS
(
    SELECT TOP (2000) k.MaLanKham, k.MaBenhNhan, ROW_NUMBER() OVER (ORDER BY k.MaLanKham) AS So
    FROM dbo.LanKham k JOIN dbo.LichHen h ON h.MaLichHen = k.MaLichHen WHERE h.LyDoKham = N'Khám định kỳ demo'
)
INSERT dbo.HoaDon (MaBenhNhan, MaLanKham, TienKham, TienThuoc, TienDichVu, PhuongThucThanhToan, TrangThai)
SELECT MaBenhNhan, MaLanKham, 150000, 25000, IIF(So % 3 = 0, 50000, 0), IIF(So % 2 = 0, N'Tiền mặt', N'Chuyển khoản'), IIF(So % 4 = 0, N'Đã thanh toán', N'Chưa thanh toán')
FROM KhamDemo k
WHERE NOT EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham = k.MaLanKham);
GO

/* Sửa dữ liệu tiếng Việt bị lưu sai mã hóa trong tài khoản mẫu. */
UPDATE dbo.TaiKhoan
SET HoTen = N'Nguyễn Văn An'
WHERE MaTaiKhoan = 1
  AND HoTen LIKE N'Nguy%';
GO

/* Bổ sung tài khoản mẫu để kiểm tra phân quyền và giao diện. */
DECLARE @MatKhauDemo VARCHAR(255) = CONVERT(VARCHAR(255), HASHBYTES('SHA2_256', 'MedCare@123'), 2);
DECLARE @TaiKhoanDemo TABLE
(
    HoTen NVARCHAR(150) NOT NULL,
    Email VARCHAR(150) NOT NULL,
    SoDienThoai VARCHAR(20) NOT NULL,
    TenVaiTro NVARCHAR(50) NOT NULL
);

INSERT @TaiKhoanDemo (HoTen, Email, SoDienThoai, TenVaiTro)
VALUES
    (N'Trần Thu Hà', 'ha.tran@phongkham.local', '0900000002', N'Lễ tân'),
    (N'Nguyễn Minh', 'minh.nguyen@phongkham.local', '0900000003', N'Bác sĩ'),
    (N'Lê Hoàng Nam', 'nam.le@phongkham.local', '0900000004', N'Bác sĩ'),
    (N'Phạm Thị Lan', 'lan.pham@phongkham.local', '0900000005', N'Dược sĩ'),
    (N'Đỗ Quang Huy', 'huy.do@phongkham.local', '0900000006', N'Bệnh nhân'),
    (N'Vũ Ngọc Mai', 'mai.vu@phongkham.local', '0900000007', N'Bệnh nhân'),
    (N'Hoàng Đức Anh', 'anh.hoang@phongkham.local', '0900000008', N'Bệnh nhân'),
    (N'Bùi Khánh Linh', 'linh.bui@phongkham.local', '0900000009', N'Bệnh nhân');

INSERT dbo.TaiKhoan (MaBenhNhan, HoTen, Email, SoDienThoai, MatKhauBam)
SELECT NULL, d.HoTen, d.Email, d.SoDienThoai, @MatKhauDemo
FROM @TaiKhoanDemo d
WHERE NOT EXISTS
(
    SELECT 1
    FROM dbo.TaiKhoan t
    WHERE t.Email = d.Email OR t.SoDienThoai = d.SoDienThoai
);

INSERT dbo.TaiKhoanVaiTro (MaTaiKhoan, MaVaiTro)
SELECT t.MaTaiKhoan, v.MaVaiTro
FROM dbo.TaiKhoan t
JOIN @TaiKhoanDemo d ON d.Email = t.Email
JOIN dbo.VaiTro v ON v.TenVaiTro = d.TenVaiTro
WHERE NOT EXISTS
(
    SELECT 1
    FROM dbo.TaiKhoanVaiTro tv
    WHERE tv.MaTaiKhoan = t.MaTaiKhoan AND tv.MaVaiTro = v.MaVaiTro
);
GO

/* Chuẩn hóa tài khoản demo để màn hình quản trị không còn NULL ngoài ý muốn. */
UPDATE t
SET MaBenhNhan = t.MaTaiKhoan,
    Email = CONCAT(N'taikhoan', t.MaTaiKhoan, N'@phongkham.local'),
    MaDatLaiMatKhau = 'CHUA_YEU_CAU',
    HanDatLaiMatKhau = CONVERT(DATETIME2, '2099-12-31')
FROM dbo.TaiKhoan t
WHERE t.MaTaiKhoan = 1 AND t.Email IS NULL;

UPDATE t
SET MaBenhNhan = t.MaTaiKhoan,
    MaDatLaiMatKhau = CASE WHEN NULLIF(t.MaDatLaiMatKhau, '') IS NULL THEN 'CHUA_YEU_CAU' ELSE t.MaDatLaiMatKhau END,
    HanDatLaiMatKhau = CASE WHEN t.HanDatLaiMatKhau IS NULL THEN CONVERT(DATETIME2, '2099-12-31') ELSE t.HanDatLaiMatKhau END
FROM dbo.TaiKhoan t
WHERE t.Email LIKE '%@phongkham.local';
GO

/* Chuẩn hóa lại các bản ghi demo cũ từng được chạy bằng sai encoding. */
UPDATE dbo.BenhNhan
SET HoTen = N'Nguyễn Văn An', TienSu = N'Tăng huyết áp nhẹ'
WHERE MaBenhNhan = 1;

UPDATE dbo.BenhNhan
SET HoTen = N'Trần Thị Bình', DiUng = N'Dị ứng penicillin'
WHERE MaBenhNhan = 2;

UPDATE b
SET HoTen = CONCAT(N'Bệnh nhân demo ', CONVERT(INT, RIGHT(b.SoDienThoai, 6))),
    DiaChi = CONCAT(N'Địa chỉ demo số ', CONVERT(INT, RIGHT(b.SoDienThoai, 6))),
    TienSu = IIF(CONVERT(INT, RIGHT(b.SoDienThoai, 6)) % 5 = 0, N'Tiền sử tăng huyết áp', N'Không có'),
    DiUng = IIF(CONVERT(INT, RIGHT(b.SoDienThoai, 6)) % 7 = 0, N'Dị ứng thuốc', N'Không có')
FROM dbo.BenhNhan b
WHERE b.SoDienThoai LIKE '0999%';

UPDATE dbo.Thuoc
SET DonViTinh = CASE MaThuoc WHEN 1 THEN N'Viên' WHEN 2 THEN N'Viên' WHEN 3 THEN N'Viên' ELSE DonViTinh END;

UPDATE h
SET BacSi = IIF(h.MaLichHen % 2 = 0, N'BS. Trần Thu', N'BS. Nguyễn Minh'),
    ChuyenKhoa = IIF(h.MaLichHen % 2 = 0, N'Nội tổng quát', N'Tai mũi họng'),
    LyDoKham = N'Khám định kỳ demo',
    TrangThai = IIF(h.MaLichHen % 3 = 0, N'Đã xác nhận', N'Chờ xác nhận')
FROM dbo.LichHen h
JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
WHERE b.SoDienThoai LIKE '0999%';

UPDATE k
SET BacSi = IIF(k.MaLanKham % 2 = 0, N'BS. Trần Thu', N'BS. Nguyễn Minh'),
    TrieuChung = N'Đau đầu, mệt mỏi nhẹ',
    ChanDoan = IIF(k.MaLanKham % 2 = 0, N'Cảm cúm thông thường', N'Viêm họng cấp'),
    HuyetAp = N'120/80',
    LoiDan = N'Nghỉ ngơi và uống đủ nước',
    TrangThai = N'Hoàn thành'
FROM dbo.LanKham k
JOIN dbo.BenhNhan b ON b.MaBenhNhan = k.MaBenhNhan
WHERE b.SoDienThoai LIKE '0999%';

UPDATE d
SET BacSi = N'BS. Nguyễn Minh',
    ChanDoan = IIF(d.MaDonThuoc % 2 = 0, N'Cảm cúm thông thường', N'Viêm họng cấp'),
    LoiDan = N'Dùng thuốc đúng liều, tái khám khi cần',
    TrangThai = N'Chờ cấp phát'
FROM dbo.DonThuoc d
JOIN dbo.BenhNhan b ON b.MaBenhNhan = d.MaBenhNhan
WHERE b.SoDienThoai LIKE '0999%';

UPDATE dbo.HoaDon
SET PhuongThucThanhToan = IIF(MaHoaDon % 2 = 0, N'Tiền mặt', N'Chuyển khoản'),
    TrangThai = IIF(MaHoaDon % 4 = 0, N'Đã thanh toán', N'Chưa thanh toán');
GO

/* Dọn các lịch demo bị tạo trùng bởi phiên bản script cũ. */
IF OBJECT_ID('tempdb..#LichHenTrung') IS NOT NULL DROP TABLE #LichHenTrung;
SELECT MaLichHen
INTO #LichHenTrung
FROM
(
    SELECT h.MaLichHen,
           ROW_NUMBER() OVER (PARTITION BY h.MaBenhNhan ORDER BY h.MaLichHen) AS ThuTu
    FROM dbo.LichHen h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    WHERE b.SoDienThoai LIKE '0999%'
) x
WHERE x.ThuTu > 1;

DELETE c
FROM dbo.ChiTietDonThuoc c
JOIN dbo.DonThuoc d ON d.MaDonThuoc = c.MaDonThuoc
JOIN dbo.LanKham k ON k.MaLanKham = d.MaLanKham
JOIN #LichHenTrung x ON x.MaLichHen = k.MaLichHen;

DELETE h
FROM dbo.HoaDon h
JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
JOIN #LichHenTrung x ON x.MaLichHen = k.MaLichHen;

DELETE d
FROM dbo.DonThuoc d
JOIN dbo.LanKham k ON k.MaLanKham = d.MaLanKham
JOIN #LichHenTrung x ON x.MaLichHen = k.MaLichHen;

DELETE k
FROM dbo.LanKham k
JOIN #LichHenTrung x ON x.MaLichHen = k.MaLichHen;

DELETE h
FROM dbo.LichHen h
JOIN #LichHenTrung x ON x.MaLichHen = h.MaLichHen;

DROP TABLE #LichHenTrung;
GO

/* Chuẩn hóa hai bản ghi mẫu ban đầu và chi tiết đơn thuốc. */
UPDATE dbo.LichHen
SET BacSi = N'BS. Nguyễn Minh', ChuyenKhoa = N'Nội tổng quát', LyDoKham = N'Đau họng', TrangThai = N'Đã xác nhận'
WHERE MaLichHen = 1;
UPDATE dbo.LichHen
SET BacSi = N'BS. Trần Thu', ChuyenKhoa = N'Tai mũi họng', LyDoKham = N'Khám lại', TrangThai = N'Chờ xác nhận'
WHERE MaLichHen = 2;

UPDATE dbo.LanKham
SET BacSi = N'BS. Nguyễn Minh', TrieuChung = N'Đau họng, sốt nhẹ', ChanDoan = N'Viêm họng cấp', LoiDan = N'Uống đủ nước, tái khám khi bất thường'
WHERE MaLanKham = 1;
UPDATE dbo.LanKham
SET BacSi = N'BS. Nguyễn Minh', TrieuChung = N'Đau đầu, mệt mỏi nhẹ', ChanDoan = N'Viêm họng cấp', LoiDan = N'Nghỉ ngơi và uống đủ nước'
WHERE MaLanKham = 2;

UPDATE dbo.DonThuoc
SET BacSi = N'BS. Nguyễn Minh', ChanDoan = N'Viêm họng cấp', LoiDan = N'Dùng thuốc đúng liều, tái khám nếu không giảm', TrangThai = N'Chờ cấp phát'
WHERE MaDonThuoc = 1;

UPDATE dbo.ChiTietDonThuoc
SET LieuDung = N'1 viên x 2 lần/ngày', DuongDung = N'Uống sau ăn';
GO

/* Không để dữ liệu demo bệnh nhân bị NULL ở các cột hiển thị trên màn hình. */
UPDATE dbo.BenhNhan
SET Email = CONCAT(N'benhnhan', MaBenhNhan, N'@phongkham.local'),
    DiaChi = CASE MaBenhNhan WHEN 1 THEN N'Hà Nội' WHEN 2 THEN N'Hải Phòng' ELSE N'Chưa cập nhật' END,
    TienSu = CASE WHEN NULLIF(TienSu, N'') IS NULL THEN N'Không có' ELSE TienSu END,
    DiUng = CASE WHEN NULLIF(DiUng, N'') IS NULL THEN N'Không có' ELSE DiUng END
WHERE Email IS NULL OR DiaChi IS NULL OR TienSu IS NULL OR DiUng IS NULL;
GO

/* Chuẩn hóa lại các giá trị đã bị lỗi bảng mã ở những lần seed cũ. */
UPDATE dbo.BenhNhan
SET GioiTinh = CASE WHEN MaBenhNhan % 2 = 0 THEN NCHAR(78) + NCHAR(7919) ELSE N'Nam' END,
    DiaChi = CASE MaBenhNhan
        WHEN 1 THEN N'H' + NCHAR(224) + N' N' + NCHAR(7897) + N'i'
        WHEN 2 THEN N'H' + NCHAR(7843) + N'i Ph' + NCHAR(242) + N'ng'
        ELSE DiaChi
    END,
    TienSu = CASE WHEN MaBenhNhan = 1 THEN N'T' + NCHAR(259) + N'ng huy' + NCHAR(7871) + N't ' + NCHAR(225) + N'p nh' + NCHAR(7865) ELSE TienSu END,
    DiUng = CASE WHEN MaBenhNhan = 2 THEN N'D' + NCHAR(7883) + N' ' + NCHAR(7913) + N'ng penicillin' ELSE DiUng END;

UPDATE dbo.LanKham
SET BacSi = N'BS. Nguy' + NCHAR(7877) + N'n Minh',
    TrieuChung = N'N' + NCHAR(7879) + N' ' + NCHAR(273) + N' ' + NCHAR(7847) + N'u, s' + NCHAR(7889) + N't nh' + NCHAR(7865),
    ChanDoan = N'Vi' + NCHAR(7879) + N'm h' + NCHAR(7885) + N'ng c' + NCHAR(7845) + N'p',
    LoiDan = N'U' + NCHAR(7889) + N'ng ' + NCHAR(273) + N'N' + NCHAR(7911) + N' n' + NCHAR(432) + NCHAR(7899) + N'c, t' + NCHAR(225) + N'i kh' + NCHAR(225) + N'm khi c' + NCHAR(7847) + N'n'
WHERE MaLanKham = 1;
GO

/* Chuẩn hóa tên vai trò đã bị lỗi bảng mã từ lần seed cũ. */
UPDATE dbo.VaiTro
SET TenVaiTro = CASE MaVaiTro
    WHEN 1 THEN N'Admin'
    WHEN 2 THEN N'L' + NCHAR(7877) + N' t' + NCHAR(226) + N'n'
    WHEN 3 THEN N'B' + NCHAR(225) + N'c s' + NCHAR(297)
    WHEN 4 THEN N'D' + NCHAR(432) + NCHAR(7907) + N'c s' + NCHAR(297)
    WHEN 5 THEN N'B' + NCHAR(7879) + N'nh nh' + NCHAR(226) + N'n'
END;
GO

/* Gán vai trò mẫu và quyền mặc định để kiểm thử RBAC trên giao diện. */
INSERT dbo.TaiKhoanVaiTro (MaTaiKhoan, MaVaiTro)
SELECT t.MaTaiKhoan, v.MaVaiTro
FROM dbo.TaiKhoan t
JOIN dbo.VaiTro v ON v.TenVaiTro = CASE
    WHEN t.MaTaiKhoan = 1 THEN N'Bệnh nhân'
    WHEN t.Email = 'ha.tran@phongkham.local' THEN N'Lễ tân'
    WHEN t.Email IN ('minh.nguyen@phongkham.local', 'nam.le@phongkham.local') THEN N'Bác sĩ'
    WHEN t.Email = 'lan.pham@phongkham.local' THEN N'Dược sĩ'
    WHEN t.Email IN ('huy.do@phongkham.local', 'mai.vu@phongkham.local', 'anh.hoang@phongkham.local', 'linh.bui@phongkham.local') THEN N'Bệnh nhân'
END
WHERE NOT EXISTS
(
    SELECT 1 FROM dbo.TaiKhoanVaiTro tv
    WHERE tv.MaTaiKhoan = t.MaTaiKhoan AND tv.MaVaiTro = v.MaVaiTro
);
GO

;WITH ChucNang AS
(
    SELECT MaChucNang FROM (VALUES
        (N'Tổng quan'), (N'Lịch hẹn'), (N'Bệnh nhân'), (N'Khám bệnh'),
        (N'Đơn thuốc'), (N'Kho thuốc'), (N'Hóa đơn'), (N'Báo cáo'),
        (N'Tài khoản & phân quyền'), (N'Nhật ký hệ thống')
    ) AS DanhSach(MaChucNang)
), TaiKhoanVaiTroHienTai AS
(
    SELECT t.MaTaiKhoan, MAX(v.TenVaiTro) AS TenVaiTro
    FROM dbo.TaiKhoan t
    LEFT JOIN dbo.TaiKhoanVaiTro tv ON tv.MaTaiKhoan = t.MaTaiKhoan
    LEFT JOIN dbo.VaiTro v ON v.MaVaiTro = tv.MaVaiTro
    GROUP BY t.MaTaiKhoan
)
INSERT dbo.TaiKhoanQuyen (MaTaiKhoan, MaChucNang, DuocXem, DuocThem, DuocSua, DuocXoa)
SELECT t.MaTaiKhoan, c.MaChucNang,
       CONVERT(BIT, CASE WHEN t.TenVaiTro = N'Admin' OR c.MaChucNang IN (N'Lịch hẹn', N'Bệnh nhân', N'Đơn thuốc', N'Hóa đơn') THEN 1 ELSE 0 END),
       CONVERT(BIT, CASE WHEN t.TenVaiTro IN (N'Admin', N'Lễ tân', N'Bác sĩ', N'Dược sĩ') AND c.MaChucNang IN (N'Lịch hẹn', N'Bệnh nhân', N'Khám bệnh', N'Đơn thuốc', N'Kho thuốc', N'Hóa đơn') THEN 1 ELSE 0 END),
       CONVERT(BIT, CASE WHEN t.TenVaiTro IN (N'Admin', N'Bác sĩ', N'Dược sĩ') AND c.MaChucNang IN (N'Khám bệnh', N'Đơn thuốc', N'Kho thuốc') THEN 1 ELSE 0 END),
       CONVERT(BIT, CASE WHEN t.TenVaiTro = N'Admin' THEN 1 ELSE 0 END)
FROM TaiKhoanVaiTroHienTai t
CROSS JOIN ChucNang c
WHERE NOT EXISTS
(
    SELECT 1 FROM dbo.TaiKhoanQuyen q
    WHERE q.MaTaiKhoan = t.MaTaiKhoan AND q.MaChucNang = c.MaChucNang
);
GO

/* Nhật ký mẫu để màn hình Audit log có dữ liệu kiểm thử ngay sau khi khởi tạo. */
IF NOT EXISTS (SELECT 1 FROM dbo.AuditLog)
BEGIN
    INSERT dbo.AuditLog (NguoiThucHien, HanhDong, DoiTuong, MaBanGhi, ThoiGian)
    VALUES
        (N'Nguyễn Minh', N'Tạo mới', N'Lần khám', N'LK000001', DATEADD(MINUTE, -18, SYSUTCDATETIME())),
        (N'Trần Thu Hà', N'Cập nhật', N'Lịch hẹn', N'LH000001', DATEADD(MINUTE, -35, SYSUTCDATETIME())),
        (N'Phạm Thị Lan', N'Nhập kho', N'Kho thuốc', N'THUOC0001', DATEADD(HOUR, -2, SYSUTCDATETIME())),
        (N'Admin', N'Cấp quyền', N'Tài khoản', N'TK000001', DATEADD(HOUR, -5, SYSUTCDATETIME())),
        (N'Nguyễn Minh', N'Tạo mới', N'Đơn thuốc', N'DT000001', DATEADD(DAY, -1, SYSUTCDATETIME()));
END;
GO
