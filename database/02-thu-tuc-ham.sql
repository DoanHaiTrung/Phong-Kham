USE PhongKhamm;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TimBenhNhan
    @TuKhoa NVARCHAR(150) = NULL,
    @Trang INT = 1,
    @KichThuocTrang INT = 20
AS
BEGIN
    SET NOCOUNT ON;
    SET @Trang = IIF(@Trang < 1, 1, @Trang);
    SET @KichThuocTrang = IIF(@KichThuocTrang BETWEEN 1 AND 100, @KichThuocTrang, 20);
    SELECT MaBenhNhan, HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng, NgayTao
    FROM dbo.BenhNhan
    WHERE DaXoa = 0 AND (@TuKhoa IS NULL OR HoTen LIKE N'%' + @TuKhoa + N'%' OR SoDienThoai LIKE '%' + @TuKhoa + '%')
    ORDER BY MaBenhNhan DESC
    OFFSET (@Trang - 1) * @KichThuocTrang ROWS FETCH NEXT @KichThuocTrang ROWS ONLY;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaoThongBaoCapLaiMatKhau
    @MaTaiKhoan INT = NULL,
    @Kenh NVARCHAR(20),
    @DiaChiNhan NVARCHAR(150),
    @MaMatKhauMoi VARCHAR(120)
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.ThongBao (MaTaiKhoan, Kenh, DiaChiNhan, TieuDe, NoiDung, TrangThai)
    VALUES (@MaTaiKhoan, @Kenh, @DiaChiNhan, N'Cáº¥p láº¡i máº­t kháº©u', N'Máº­t kháº©u má»›i Ä‘Ã£ Ä‘Æ°á»£c táº¡o vÃ  Ä‘ang chá» gá»­i.', N'Chá» gá»­i');
    SELECT CAST(SCOPE_IDENTITY() AS BIGINT) AS MaThongBao;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BaoCaoDoanhThu
    @TuNgay DATE,
    @DenNgay DATE
AS
BEGIN
    SET NOCOUNT ON;
    SELECT CAST(NgayLap AS DATE) AS NgayLap, SUM(TienKham) AS TienKham, SUM(TienThuoc) AS TienThuoc, SUM(TienDichVu) AS TienDichVu, SUM(TongTien) AS TongTien
    FROM dbo.HoaDon
    WHERE DaXoa = 0 AND CAST(NgayLap AS DATE) BETWEEN @TuNgay AND @DenNgay
    GROUP BY CAST(NgayLap AS DATE)
    ORDER BY NgayLap;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BaoCaoDoanhThuTheoBacSi
    @TuNgay DATE,
    @DenNgay DATE
AS
BEGIN
    SET NOCOUNT ON;
    SELECT ISNULL(k.BacSi, N'Chưa xác định') AS BacSi,
           COUNT_BIG(h.MaHoaDon) AS SoHoaDon,
           SUM(h.TienKham) AS TienKham,
           SUM(h.TienThuoc) AS TienThuoc,
           SUM(h.TienDichVu) AS TienDichVu,
           SUM(h.TongTien) AS TongTien
    FROM dbo.HoaDon h
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
    WHERE h.DaXoa = 0
      AND CAST(h.NgayLap AS DATE) BETWEEN @TuNgay AND @DenNgay
    GROUP BY ISNULL(k.BacSi, N'Chưa xác định')
    ORDER BY TongTien DESC, BacSi;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LichHen_DanhSach
    @MaBenhNhan NVARCHAR(30) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT h.MaLichHen AS Id,
           h.MaLichHen AS Code,
           b.HoTen AS PatientName,
           h.ThoiGianHen AS StartAt,
           ISNULL(h.ChuyenKhoa, N'ChÆ°a phÃ¢n loáº¡i') AS Specialty,
           h.BacSi AS Doctor,
           h.TrangThai AS Status
    FROM dbo.LichHen h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    WHERE h.DaXoa = 0 AND b.DaXoa = 0
      AND (@MaBenhNhan IS NULL OR h.MaBenhNhan = @MaBenhNhan)
    ORDER BY h.ThoiGianHen ASC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LichHen_ChiTiet
    @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT h.MaLichHen AS Id,
           h.MaLichHen AS Code,
           h.MaBenhNhan AS PatientId,
           b.MaBenhNhan AS PatientCode,
           b.HoTen AS PatientName,
           b.SoDienThoai AS PatientPhone,
           b.Email AS PatientEmail,
           h.ThoiGianHen AS StartAt,
           ISNULL(h.ChuyenKhoa, N'') AS Specialty,
           h.BacSi AS Doctor,
           ISNULL(h.LyDoKham, N'') AS Reason,
           h.TrangThai AS Status
    FROM dbo.LichHen h
    INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    WHERE h.MaLichHen = @MaLichHen AND h.DaXoa = 0 AND b.DaXoa = 0;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BenhNhan_DanhSach
    @Trang INT = 1,
    @KichThuocTrang INT = 100
AS
BEGIN
    SET NOCOUNT ON;
    SET @Trang = IIF(@Trang < 1, 1, @Trang);
    SET @KichThuocTrang = IIF(@KichThuocTrang BETWEEN 1 AND 1000, @KichThuocTrang, 100);

    SELECT MaBenhNhan AS Id,
           MaBenhNhan AS Code,
           HoTen AS Name,
           NgaySinh AS DateOfBirth,
           GioiTinh AS Gender,
           SoDienThoai AS Phone,
           ISNULL(Email, N'') AS Email,
           ISNULL(DiaChi, N'') AS Address,
           ISNULL(TienSu, N'KhÃ´ng cÃ³') AS History,
           ISNULL(DiUng, N'KhÃ´ng cÃ³') AS Allergy,
           COUNT_BIG(*) OVER() AS TotalItems
    FROM dbo.BenhNhan
    WHERE DaXoa = 0
    ORDER BY MaBenhNhan
    OFFSET (@Trang - 1) * @KichThuocTrang ROWS FETCH NEXT @KichThuocTrang ROWS ONLY;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BenhNhan_ChiTiet
    @MaBenhNhan NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT MaBenhNhan AS Id,
           MaBenhNhan AS Code,
           HoTen AS Name,
           NgaySinh AS DateOfBirth,
           GioiTinh AS Gender,
           SoDienThoai AS Phone,
           ISNULL(Email, N'') AS Email,
           ISNULL(DiaChi, N'') AS Address,
           ISNULL(TienSu, N'') AS History,
           ISNULL(DiUng, N'') AS Allergy
    FROM dbo.BenhNhan
    WHERE MaBenhNhan = @MaBenhNhan AND DaXoa = 0;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Thuoc_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT MaThuoc AS Id,
           MaThuoc AS Code,
           TenThuoc AS Name,
           ISNULL(HamLuong, N'') AS Strength,
           DonViTinh AS Unit,
           SoLuongTon AS Stock,
           HanSuDung AS ExpiryDate,
           DonGia AS Price
    FROM dbo.Thuoc
    WHERE DangHoatDong = 1
    ORDER BY TenThuoc;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Thuoc_ChiTiet
    @MaThuoc NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT MaThuoc AS Id,
           MaThuoc AS Code,
           TenThuoc AS Name,
           ISNULL(HoatChat, N'') AS ActiveIngredient,
           ISNULL(HamLuong, N'') AS Strength,
           DonViTinh AS Unit,
           SoLuongTon AS Stock,
           HanSuDung AS ExpiryDate,
           DonGia AS Price,
           DangHoatDong AS IsActive
    FROM dbo.Thuoc
    WHERE MaThuoc = @MaThuoc;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT d.MaDonThuoc AS Id,
           d.MaDonThuoc AS Code,
           b.HoTen AS PatientName,
           d.NgayKe AS PrescribedAt,
           d.BacSi AS Doctor,
           ISNULL(d.ChanDoan, N'') AS Diagnosis,
           ISNULL(d.LoiDan, N'') AS Instructions,
           d.TrangThai AS Status,
           d.MaBenhNhan AS PatientId,
           b.MaBenhNhan AS PatientCode,
           b.NgaySinh AS PatientDateOfBirth,
           b.GioiTinh AS PatientGender,
           b.SoDienThoai AS PatientPhone
    FROM dbo.DonThuoc d
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = d.MaBenhNhan
    WHERE d.DaXoa = 0
    ORDER BY d.NgayKe DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_ChiTiet
    @MaDonThuoc NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT d.MaDonThuoc AS Id,
           d.MaDonThuoc AS Code,
           b.HoTen AS PatientName,
           d.NgayKe AS PrescribedAt,
           d.BacSi AS Doctor,
           ISNULL(d.ChanDoan, N'') AS Diagnosis,
           ISNULL(d.LoiDan, N'') AS Instructions,
           d.TrangThai AS Status,
           d.MaBenhNhan AS PatientId,
           b.MaBenhNhan AS PatientCode,
           b.NgaySinh AS PatientDateOfBirth,
           b.GioiTinh AS PatientGender,
           b.SoDienThoai AS PatientPhone
    FROM dbo.DonThuoc d
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = d.MaBenhNhan
    WHERE d.MaDonThuoc = @MaDonThuoc AND d.DaXoa = 0;

    SELECT c.MaChiTiet AS Id,
           c.MaChiTiet AS Code,
           c.MaThuoc AS DrugId,
           t.MaThuoc AS DrugCode,
           t.TenThuoc AS DrugName,
           ISNULL(t.HamLuong, N'') AS Strength,
           t.DonViTinh AS Unit,
           c.SoLuong AS Quantity,
           c.LieuDung AS Dosage,
           c.DuongDung AS Route,
           c.SoNgayDung AS Days
    FROM dbo.ChiTietDonThuoc c
    LEFT JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
    WHERE c.MaDonThuoc = @MaDonThuoc;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_Tao
    @MaLanKham NVARCHAR(30),
    @MaBenhNhan NVARCHAR(30),
    @BacSi NVARCHAR(150),
    @ChanDoan NVARCHAR(500) = NULL,
    @LoiDan NVARCHAR(MAX) = NULL,
    @DanhSachThuocJson NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    INSERT dbo.DonThuoc (MaLanKham, MaBenhNhan, BacSi, ChanDoan, LoiDan, TrangThai)
    VALUES (@MaLanKham, @MaBenhNhan, @BacSi, @ChanDoan, @LoiDan, N'Chá» cáº¥p phÃ¡t');

    DECLARE @MaDonThuoc NVARCHAR(30);
    SELECT TOP (1) @MaDonThuoc = MaDonThuoc
    FROM dbo.DonThuoc
    WHERE MaLanKham = @MaLanKham AND MaBenhNhan = @MaBenhNhan
    ORDER BY NgayKe DESC;
    INSERT dbo.ChiTietDonThuoc (MaDonThuoc, MaThuoc, SoLuong, LieuDung, DuongDung, SoNgayDung)
    SELECT @MaDonThuoc, MaThuoc, SoLuong, LieuDung, DuongDung, SoNgayDung
    FROM OPENJSON(@DanhSachThuocJson)
    WITH
    (
        MaThuoc NVARCHAR(30) '$.drugId',
        SoLuong INT '$.quantity',
        LieuDung NVARCHAR(300) '$.dosage',
        DuongDung NVARCHAR(100) '$.route',
        SoNgayDung INT '$.days'
    );
    COMMIT TRANSACTION;
    SELECT @MaDonThuoc AS Id;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT h.MaHoaDon AS Id,
           h.MaHoaDon AS Code,
           b.HoTen AS PatientName,
           h.NgayLap AS CreatedAt,
           h.TongTien AS Total,
           h.TrangThai AS Status,
           h.MaBenhNhan AS PatientId,
           b.MaBenhNhan AS PatientCode,
           h.MaLanKham AS EncounterId,
           k.MaLanKham AS EncounterCode,
           h.TienKham AS ExaminationFee,
           h.TienThuoc AS MedicineFee,
           h.TienDichVu AS ServiceFee,
           ISNULL(h.PhuongThucThanhToan, N'ChÆ°a xÃ¡c Ä‘á»‹nh') AS PaymentMethod,
           ISNULL(k.ChanDoan, N'') AS Diagnosis
    FROM dbo.HoaDon h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
    WHERE h.DaXoa = 0
    ORDER BY h.NgayLap DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_ChiTiet
    @MaHoaDon NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT h.MaHoaDon AS Id,
           h.MaHoaDon AS Code,
           b.HoTen AS PatientName,
           h.NgayLap AS CreatedAt,
           h.TongTien AS Total,
           h.TrangThai AS Status,
           h.MaBenhNhan AS PatientId,
           b.MaBenhNhan AS PatientCode,
           h.MaLanKham AS EncounterId,
           k.MaLanKham AS EncounterCode,
           h.TienKham AS ExaminationFee,
           h.TienThuoc AS MedicineFee,
           h.TienDichVu AS ServiceFee,
           ISNULL(h.PhuongThucThanhToan, N'ChÆ°a xÃ¡c Ä‘á»‹nh') AS PaymentMethod,
           ISNULL(k.ChanDoan, N'') AS Diagnosis
    FROM dbo.HoaDon h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
    WHERE h.MaHoaDon = @MaHoaDon AND h.DaXoa = 0;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_KiemTra
    @Identity NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT COUNT(1)
    FROM dbo.TaiKhoan
    WHERE DangHoatDong = 1
      AND (Email = @Identity OR SoDienThoai = @Identity OR HoTen = @Identity);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_PhanQuyen_DanhSachTaiKhoan
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.MaTaiKhoan AS Id,
           t.MaTaiKhoan AS Code,
           t.HoTen AS Name,
           ISNULL(t.Email, N'') AS Email,
           ISNULL(t.SoDienThoai, N'') AS Phone,
           t.DangHoatDong AS IsActive,
           ISNULL(v.TenVaiTro, N'ChÆ°a gÃ¡n vai trÃ²') AS Role
    FROM dbo.TaiKhoan t
    LEFT JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
    ORDER BY t.MaTaiKhoan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_PhanQuyen_ChiTiet
    @MaTaiKhoan INT
AS
BEGIN
    SET NOCOUNT ON;
    WITH ChucNang AS
    (
        SELECT MaChucNang FROM (VALUES
            (N'Tá»•ng quan'), (N'Lá»‹ch háº¹n'), (N'Bá»‡nh nhÃ¢n'), (N'KhÃ¡m bá»‡nh'),
            (N'ÄÆ¡n thuá»‘c'), (N'Kho thuá»‘c'), (N'HÃ³a Ä‘Æ¡n'), (N'BÃ¡o cÃ¡o'),
            (N'TÃ i khoáº£n & phÃ¢n quyá»n'), (N'Nháº­t kÃ½ há»‡ thá»‘ng')
        ) AS DanhSach(MaChucNang)
    )
    SELECT c.MaChucNang AS Feature,
           ISNULL(q.DuocXem, 0) AS CanView,
           ISNULL(q.DuocThem, 0) AS CanCreate,
           ISNULL(q.DuocSua, 0) AS CanEdit,
           ISNULL(q.DuocXoa, 0) AS CanDelete
    FROM ChucNang c
    LEFT JOIN dbo.TaiKhoanQuyen q ON q.MaTaiKhoan = @MaTaiKhoan AND q.MaChucNang = c.MaChucNang
    ORDER BY c.MaChucNang;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_PhanQuyen_CapNhat
    @MaTaiKhoan INT,
    @MaChucNang NVARCHAR(50),
    @DuocXem BIT,
    @DuocThem BIT,
    @DuocSua BIT,
    @DuocXoa BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE MaTaiKhoan = @MaTaiKhoan)
        THROW 51001, N'TÃ i khoáº£n khÃ´ng tá»“n táº¡i.', 1;

    UPDATE dbo.TaiKhoanQuyen
    SET DuocXem = @DuocXem, DuocThem = @DuocThem, DuocSua = @DuocSua,
        DuocXoa = @DuocXoa, NgayCapNhat = SYSUTCDATETIME()
    WHERE MaTaiKhoan = @MaTaiKhoan AND MaChucNang = @MaChucNang;

    IF @@ROWCOUNT = 0
        INSERT dbo.TaiKhoanQuyen (MaTaiKhoan, MaChucNang, DuocXem, DuocThem, DuocSua, DuocXoa)
        VALUES (@MaTaiKhoan, @MaChucNang, @DuocXem, @DuocThem, @DuocSua, @DuocXoa);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LanKham_DanhSach
    @TuKhoa NVARCHAR(150) = NULL,
    @TrangThai NVARCHAR(40) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT k.MaLanKham AS Id,
           k.MaLanKham AS Code,
           b.MaBenhNhan AS PatientCode,
           b.HoTen AS PatientName,
           k.NgayKham AS ExaminedAt,
           k.BacSi AS Doctor,
           ISNULL(k.TrieuChung, N'') AS Symptoms,
           ISNULL(k.ChanDoan, N'') AS Diagnosis,
           ISNULL(k.HuyetAp, N'') AS BloodPressure,
           ISNULL(k.TrangThai, N'Äang khÃ¡m') AS Status
    FROM dbo.LanKham k
    INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan = k.MaBenhNhan
    WHERE k.DaXoa = 0
      AND (@TrangThai IS NULL OR @TrangThai = N'' OR k.TrangThai = @TrangThai)
      AND (@TuKhoa IS NULL OR @TuKhoa = N'' OR b.HoTen LIKE N'%' + @TuKhoa + N'%'
           OR b.MaBenhNhan LIKE N'%' + @TuKhoa + N'%'
           OR k.BacSi LIKE N'%' + @TuKhoa + N'%'
           OR k.ChanDoan LIKE N'%' + @TuKhoa + N'%')
    ORDER BY k.NgayKham DESC, k.MaLanKham DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LanKham_ChiTiet
    @MaLanKham NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT k.MaLanKham AS Id,
           k.MaLanKham AS Code,
           k.MaBenhNhan AS PatientCode,
           b.HoTen AS PatientName,
           k.MaLichHen AS AppointmentId,
           k.NgayKham AS ExaminedAt,
           k.BacSi AS Doctor,
           ISNULL(k.TrieuChung, N'') AS Symptoms,
           ISNULL(k.ChanDoan, N'') AS Diagnosis,
           k.Mach AS Pulse,
           ISNULL(k.HuyetAp, N'') AS BloodPressure,
           k.NhietDo AS Temperature,
           ISNULL(k.LoiDan, N'') AS Advice,
           ISNULL(k.TrangThai, N'') AS Status
    FROM dbo.LanKham k
    INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan = k.MaBenhNhan
    WHERE k.MaLanKham = @MaLanKham AND k.DaXoa = 0;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BenhNhan_LichSu
    @MaBenhNhan NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT MaLichSu AS Id,
           MaBenhNhan AS PatientId,
           HanhDong AS Action,
           HoTen,
           NgaySinh,
           GioiTinh,
           SoDienThoai AS Phone,
           Email,
           DiaChi,
           TienSu,
           DiUng,
           NguoiThayDoi AS ChangedBy,
           ThoiGian AS ChangedAt
    FROM dbo.BenhNhanLichSu
    WHERE MaBenhNhan = @MaBenhNhan
    ORDER BY ThoiGian DESC, MaLichSu DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_AuditLog_DanhSach
    @TuKhoa NVARCHAR(150) = NULL,
    @HanhDong NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (500)
           a.MaAudit AS Id,
           a.NguoiThucHien AS Actor,
           a.HanhDong AS Action,
           a.DoiTuong AS ObjectName,
           ISNULL(a.MaBanGhi, N'') AS RecordCode,
           a.ThoiGian AS CreatedAt
    FROM dbo.AuditLog a
    WHERE (@HanhDong IS NULL OR @HanhDong = N'' OR a.HanhDong = @HanhDong)
      AND (@TuKhoa IS NULL OR @TuKhoa = N'' OR a.NguoiThucHien LIKE N'%' + @TuKhoa + N'%'
           OR a.DoiTuong LIKE N'%' + @TuKhoa + N'%'
           OR a.MaBanGhi LIKE N'%' + @TuKhoa + N'%')
    ORDER BY a.ThoiGian DESC, a.MaAudit DESC;
END;
GO
