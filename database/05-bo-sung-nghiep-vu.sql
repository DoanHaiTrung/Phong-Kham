/* Mở rộng báo cáo quản trị; chạy sau 04-sua-loi-tai-va-tang-toc-bao-cao.sql. */
USE PhongKhamm;
GO

IF COL_LENGTH(N'dbo.HoaDon', N'NgayThanhToan') IS NULL
    ALTER TABLE dbo.HoaDon ADD NgayThanhToan DATETIME2 NULL;
GO

/* Dữ liệu cũ không lưu ngày thu; dùng ngày lập làm mốc tương thích lịch sử. */
UPDATE dbo.HoaDon
SET NgayThanhToan = NgayLap
WHERE TrangThai = N'Đã thanh toán' AND NgayThanhToan IS NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.HoaDon') AND name = N'IX_HoaDon_Active_NgayThanhToan')
    CREATE INDEX IX_HoaDon_Active_NgayThanhToan
        ON dbo.HoaDon(NgayThanhToan) INCLUDE (MaLanKham, TongTien, TienKham, TienThuoc, TienDichVu)
        WHERE DaXoa = 0 AND TrangThai = N'Đã thanh toán';
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_ThanhToan
    @MaHoaDon NVARCHAR(30),
    @PhuongThucThanhToan NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NULLIF(LTRIM(RTRIM(@PhuongThucThanhToan)), N'') IS NULL
        THROW 50114, N'Phương thức thanh toán là bắt buộc.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;
        UPDATE dbo.HoaDon WITH (UPDLOCK, ROWLOCK)
        SET TrangThai = N'Đã thanh toán',
            PhuongThucThanhToan = @PhuongThucThanhToan,
            NgayThanhToan = SYSUTCDATETIME()
        WHERE MaHoaDon = @MaHoaDon AND DaXoa = 0 AND TrangThai = N'Chưa thanh toán';
        IF @@ROWCOUNT = 0
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM dbo.HoaDon WHERE MaHoaDon = @MaHoaDon AND DaXoa = 0)
                THROW 50115, N'Hóa đơn không tồn tại.', 1;
            THROW 50116, N'Hóa đơn đã được thanh toán hoặc không thể thanh toán.', 1;
        END;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BaoCao_TongHopTheoNgay
    @TuNgay DATE = NULL,
    @DenNgay DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @TuNgay IS NOT NULL AND @DenNgay IS NOT NULL AND @TuNgay > @DenNgay
        THROW 50140, N'Khoảng ngày báo cáo không hợp lệ.', 1;

    ;WITH HoaDonTheoNgay AS
    (
        SELECT CONVERT(DATE, COALESCE(h.NgayThanhToan, h.NgayLap)) AS Ngay,
               SUM(h.TongTien) AS DoanhThu
        FROM dbo.HoaDon h
        WHERE h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
          AND (@TuNgay IS NULL OR COALESCE(h.NgayThanhToan, h.NgayLap) >= @TuNgay)
          AND (@DenNgay IS NULL OR COALESCE(h.NgayThanhToan, h.NgayLap) < DATEADD(DAY, 1, @DenNgay))
        GROUP BY CONVERT(DATE, COALESCE(h.NgayThanhToan, h.NgayLap))
    ),
    LuotKhamTheoNgay AS
    (
        SELECT CONVERT(DATE, k.NgayKham) AS Ngay, COUNT_BIG(*) AS SoLuotKham
        FROM dbo.LanKham k
        WHERE k.DaXoa = 0 AND (@TuNgay IS NULL OR k.NgayKham >= @TuNgay)
          AND (@DenNgay IS NULL OR k.NgayKham < DATEADD(DAY, 1, @DenNgay))
        GROUP BY CONVERT(DATE, k.NgayKham)
    ),
    DonThuocTheoNgay AS
    (
        SELECT CONVERT(DATE, d.NgayKe) AS Ngay, COUNT_BIG(*) AS SoDonThuoc
        FROM dbo.DonThuoc d
        WHERE d.DaXoa = 0 AND (@TuNgay IS NULL OR d.NgayKe >= @TuNgay)
          AND (@DenNgay IS NULL OR d.NgayKe < DATEADD(DAY, 1, @DenNgay))
        GROUP BY CONVERT(DATE, d.NgayKe)
    ),
    CacNgay AS
    (
        SELECT Ngay FROM HoaDonTheoNgay
        UNION SELECT Ngay FROM LuotKhamTheoNgay
        UNION SELECT Ngay FROM DonThuocTheoNgay
    )
    SELECT n.Ngay AS [Day], COALESCE(h.DoanhThu, 0) AS Revenue,
           COALESCE(h.DoanhThu, 0) AS Paid,
           COALESCE(k.SoLuotKham, 0) AS Encounters,
           COALESCE(d.SoDonThuoc, 0) AS Prescriptions
    FROM CacNgay n
    LEFT JOIN HoaDonTheoNgay h ON h.Ngay = n.Ngay
    LEFT JOIN LuotKhamTheoNgay k ON k.Ngay = n.Ngay
    LEFT JOIN DonThuocTheoNgay d ON d.Ngay = n.Ngay
    ORDER BY n.Ngay;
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
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham AND k.DaXoa = 0
    WHERE h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
      AND COALESCE(h.NgayThanhToan, h.NgayLap) >= @TuNgay
      AND COALESCE(h.NgayThanhToan, h.NgayLap) < DATEADD(DAY, 1, @DenNgay)
    GROUP BY ISNULL(k.BacSi, N'Chưa xác định')
    ORDER BY TongTien DESC, BacSi;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BaoCao_DuLieuPhanTich
    @LoaiBaoCao NVARCHAR(40),
    @TuNgay DATE,
    @DenNgay DATE
AS
BEGIN
    SET NOCOUNT ON;
    IF @TuNgay IS NULL OR @DenNgay IS NULL OR @TuNgay > @DenNgay
        THROW 50140, N'Khoảng ngày báo cáo không hợp lệ.', 1;

    IF @LoaiBaoCao = N'revenue-by-service'
    BEGIN
        SELECT c.LoaiXetNghiem AS [Label],
               COUNT(DISTINCT h.MaHoaDon) AS [Count],
               CAST(0 AS DECIMAL(9,2)) AS [Amount], CAST(0 AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               SUM(c.Gia) AS Total
        FROM dbo.CanLamSang c
        JOIN dbo.HoaDon h ON h.MaLanKham = c.MaLanKham
        WHERE c.DaXoa = 0 AND h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
          AND COALESCE(h.NgayThanhToan, h.NgayLap) >= @TuNgay
          AND COALESCE(h.NgayThanhToan, h.NgayLap) < DATEADD(DAY, 1, @DenNgay)
        GROUP BY c.LoaiXetNghiem
        ORDER BY Total DESC, [Label];
        RETURN;
    END;

    IF @LoaiBaoCao = N'revenue-by-doctor'
    BEGIN
        SELECT ISNULL(k.BacSi, N'Chưa xác định') AS [Label],
               COUNT_BIG(h.MaHoaDon) AS [Count],
               CAST(0 AS DECIMAL(18,2)) AS [Amount], CAST(0 AS DECIMAL(9,2)) AS [Rate],
               SUM(h.TienKham) AS ExaminationFee, SUM(h.TienThuoc) AS MedicineFee,
               SUM(h.TienDichVu) AS ServiceFee, SUM(h.TongTien) AS Total
        FROM dbo.HoaDon h
        LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham AND k.DaXoa = 0
        WHERE h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
          AND COALESCE(h.NgayThanhToan, h.NgayLap) >= @TuNgay
          AND COALESCE(h.NgayThanhToan, h.NgayLap) < DATEADD(DAY, 1, @DenNgay)
        GROUP BY ISNULL(k.BacSi, N'Chưa xác định')
        ORDER BY Total DESC, [Label];
        RETURN;
    END;

    IF @LoaiBaoCao = N'no-show-rate'
    BEGIN
        SELECT CONVERT(NVARCHAR(10), CONVERT(DATE, h.ThoiGianHen), 23) AS [Label],
               COUNT_BIG(*) AS [Count],
               SUM(CASE WHEN h.TrangThai = N'Không đến' THEN 1 ELSE 0 END) AS [Amount],
               CAST(100.0 * SUM(CASE WHEN h.TrangThai = N'Không đến' THEN 1 ELSE 0 END) /
                   NULLIF(COUNT_BIG(*), 0) AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               CAST(0 AS DECIMAL(18,2)) AS Total
        FROM dbo.LichHen h
        WHERE h.DaXoa = 0 AND h.ThoiGianHen < SYSUTCDATETIME()
          AND h.ThoiGianHen >= @TuNgay AND h.ThoiGianHen < DATEADD(DAY, 1, @DenNgay)
          AND h.TrangThai IN (N'Đã đến', N'Đang khám', N'Hoàn thành', N'Không đến')
        GROUP BY CONVERT(DATE, h.ThoiGianHen)
        ORDER BY CONVERT(DATE, h.ThoiGianHen);
        RETURN;
    END;

    IF @LoaiBaoCao = N'top-drugs'
    BEGIN
        SELECT t.TenThuoc AS [Label], SUM(ct.SoLuong) AS [Count],
               COUNT(DISTINCT d.MaDonThuoc) AS [Amount], CAST(0 AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               CAST(0 AS DECIMAL(18,2)) AS Total
        FROM dbo.ChiTietDonThuoc ct
        JOIN dbo.DonThuoc d ON d.MaDonThuoc = ct.MaDonThuoc AND d.DaXoa = 0
        JOIN dbo.Thuoc t ON t.MaThuoc = ct.MaThuoc
        WHERE d.NgayKe >= @TuNgay AND d.NgayKe < DATEADD(DAY, 1, @DenNgay)
        GROUP BY t.TenThuoc
        ORDER BY [Count] DESC, [Label];
        RETURN;
    END;

    THROW 50141, N'Loại báo cáo không được hỗ trợ.', 1;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BaoCao_HoaDonTheoNgayThanhToan
    @TuNgay DATE,
    @DenNgay DATE
AS
BEGIN
    SET NOCOUNT ON;
    IF @TuNgay IS NULL OR @DenNgay IS NULL OR @TuNgay > @DenNgay
        THROW 50140, N'Khoảng ngày báo cáo không hợp lệ.', 1;

    SELECT h.MaHoaDon AS Id, h.MaHoaDon AS Code,
           b.HoTen AS PatientName,
           COALESCE(h.NgayThanhToan, h.NgayLap) AS CreatedAt,
           h.TongTien AS Total, h.TrangThai AS Status,
           h.MaBenhNhan AS PatientId, b.MaBenhNhan AS PatientCode,
           h.MaLanKham AS EncounterId, k.MaLanKham AS EncounterCode,
           h.TienKham AS ExaminationFee, h.TienThuoc AS MedicineFee,
           h.TienDichVu AS ServiceFee,
           ISNULL(h.PhuongThucThanhToan, N'Chưa xác định') AS PaymentMethod,
           ISNULL(k.ChanDoan, N'') AS Diagnosis
    FROM dbo.HoaDon h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
    WHERE h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
      AND COALESCE(h.NgayThanhToan, h.NgayLap) >= @TuNgay
      AND COALESCE(h.NgayThanhToan, h.NgayLap) < DATEADD(DAY, 1, @DenNgay)
    ORDER BY COALESCE(h.NgayThanhToan, h.NgayLap), h.MaHoaDon;
END;
GO
