-- Repairs prescription API compatibility and adds a compact daily report query.
-- Safe to rerun: these statements only create or alter stored procedures.
USE PhongKhamm;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_DanhSachTrang
    @BacSi NVARCHAR(150) = NULL,
    @TuKhoa NVARCHAR(150) = NULL,
    @TrangThai NVARCHAR(40) = NULL,
    @TuNgay DATE = NULL,
    @DenNgay DATE = NULL,
    @GiaTu DECIMAL(18, 2) = NULL,
    @GiaDen DECIMAL(18, 2) = NULL,
    @Trang INT = 1,
    @KichThuocTrang INT = 25,
    @SapXep NVARCHAR(30) = N'prescribedAt',
    @Chieu NVARCHAR(4) = N'desc'
AS
BEGIN
    SET NOCOUNT ON;
    SET @BacSi = NULLIF(LTRIM(RTRIM(@BacSi)), N'');
    SET @TuKhoa = NULLIF(LTRIM(RTRIM(@TuKhoa)), N'');
    SET @TrangThai = NULLIF(LTRIM(RTRIM(@TrangThai)), N'');
    SET @SapXep = COALESCE(NULLIF(@SapXep, N''), N'prescribedAt');
    SET @Chieu = LOWER(COALESCE(NULLIF(@Chieu, N''), N'desc'));

    IF @Trang < 1 OR @KichThuocTrang < 1 OR @KichThuocTrang > 100
        THROW 50130, N'Trang đơn thuốc không hợp lệ.', 1;
    IF @TuNgay IS NOT NULL AND @DenNgay IS NOT NULL AND @TuNgay > @DenNgay
        THROW 50131, N'Khoảng ngày lọc đơn thuốc không hợp lệ.', 1;
    IF @GiaTu < 0 OR @GiaDen < 0 OR (@GiaTu IS NOT NULL AND @GiaDen IS NOT NULL AND @GiaTu > @GiaDen)
        THROW 50132, N'Khoảng giá đơn thuốc không hợp lệ.', 1;
    IF @Chieu NOT IN (N'asc', N'desc')
        THROW 50133, N'Chiều sắp xếp đơn thuốc không hợp lệ.', 1;

    DECLARE @BoQua BIGINT = CONVERT(BIGINT, @Trang - 1) * @KichThuocTrang;

    -- Fast path for the initial/default list: seek the date index, page before joining
    -- patient, invoice, and medication details, then aggregate only the 25 visible rows.
    IF @TuKhoa IS NULL AND @TrangThai IS NULL AND @TuNgay IS NULL AND @DenNgay IS NULL
       AND @GiaTu IS NULL AND @GiaDen IS NULL AND @SapXep = N'prescribedAt' AND @Chieu = N'desc'
    BEGIN
        DECLARE @TotalItems BIGINT;
        SELECT @TotalItems = COUNT_BIG(*)
        FROM dbo.DonThuoc d
        WHERE d.DaXoa = 0
          AND (@BacSi IS NULL OR d.BacSi = @BacSi OR d.BacSi = N'BS. ' + @BacSi);

        ;WITH DonThuocTrang AS
        (
            SELECT d.MaDonThuoc, d.MaBenhNhan, d.MaLanKham, d.NgayKe,
                   d.BacSi, d.ChanDoan, d.LoiDan, d.TrangThai
            FROM dbo.DonThuoc d
            WHERE d.DaXoa = 0
              AND (@BacSi IS NULL OR d.BacSi = @BacSi OR d.BacSi = N'BS. ' + @BacSi)
            ORDER BY d.NgayKe DESC, d.MaDonThuoc DESC
            OFFSET @BoQua ROWS FETCH NEXT @KichThuocTrang ROWS ONLY
        )
        SELECT d.MaDonThuoc AS Id, d.MaDonThuoc AS Code, b.HoTen AS PatientName,
               d.NgayKe AS PrescribedAt, d.BacSi AS Doctor,
               ISNULL(d.ChanDoan, N'') AS Diagnosis, ISNULL(d.LoiDan, N'') AS Instructions,
               CASE WHEN d.TrangThai = N'Đã cấp phát' THEN d.TrangThai
                    WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham = d.MaLanKham AND h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán') THEN N'Đã thanh toán'
                    WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham = d.MaLanKham AND h.DaXoa = 0) THEN N'Đã lập hóa đơn'
                    ELSE d.TrangThai END AS Status,
               d.MaBenhNhan AS PatientId, d.MaLanKham AS EncounterId,
               b.MaBenhNhan AS PatientCode, b.NgaySinh AS PatientDateOfBirth,
               b.GioiTinh AS PatientGender, b.SoDienThoai AS PatientPhone,
               ISNULL(prices.TotalPrice, 0) AS TotalPrice,
               ISNULL(med.MedicationSummary, N'') AS MedicationSummary,
               @TotalItems AS TotalItems
        FROM DonThuocTrang d
        INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan = d.MaBenhNhan
        OUTER APPLY
        (
            SELECT SUM(c.SoLuong * t.DonGia) AS TotalPrice
            FROM dbo.ChiTietDonThuoc c
            INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
            WHERE c.MaDonThuoc = d.MaDonThuoc
        ) prices
        OUTER APPLY
        (
            SELECT STUFF((
                SELECT N', ' + CONCAT(t.TenThuoc, N' ', ISNULL(t.HamLuong, N''), N' [', t.MaThuoc, N'] ', c.LieuDung, N' ', c.DuongDung)
                FROM dbo.ChiTietDonThuoc c
                INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
                WHERE c.MaDonThuoc = d.MaDonThuoc
                ORDER BY t.TenThuoc, t.MaThuoc
                FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(4000)'), 1, 2, N'') AS MedicationSummary
        ) med
        ORDER BY d.NgayKe DESC, d.MaDonThuoc DESC
        OPTION (RECOMPILE, MAX_GRANT_PERCENT = 0.25);
        RETURN;
    END;

    ;WITH DonThuocCoBan AS
    (
        SELECT d.MaDonThuoc AS Id,
               d.MaDonThuoc AS Code,
               b.HoTen AS PatientName,
               d.NgayKe AS PrescribedAt,
               d.BacSi AS Doctor,
               ISNULL(d.ChanDoan, N'') AS Diagnosis,
               ISNULL(d.LoiDan, N'') AS Instructions,
               CASE WHEN d.TrangThai = N'Đã cấp phát' THEN d.TrangThai
                    WHEN EXISTS
                    (
                        SELECT 1 FROM dbo.HoaDon h
                        WHERE h.MaLanKham = d.MaLanKham AND h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
                    ) THEN N'Đã thanh toán'
                    WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham = d.MaLanKham AND h.DaXoa = 0)
                        THEN N'Đã lập hóa đơn'
                    ELSE d.TrangThai END AS Status,
               d.MaBenhNhan AS PatientId,
               d.MaLanKham AS EncounterId,
               b.MaBenhNhan AS PatientCode,
               b.NgaySinh AS PatientDateOfBirth,
               b.GioiTinh AS PatientGender,
               b.SoDienThoai AS PatientPhone,
               ISNULL(prices.TotalPrice, 0) AS TotalPrice
        FROM dbo.DonThuoc d
        INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan = d.MaBenhNhan
        OUTER APPLY
        (
            SELECT SUM(c.SoLuong * t.DonGia) AS TotalPrice
            FROM dbo.ChiTietDonThuoc c
            INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
            WHERE c.MaDonThuoc = d.MaDonThuoc
              AND (@GiaTu IS NOT NULL OR @GiaDen IS NOT NULL OR @SapXep = N'totalPrice')
        ) prices
        WHERE d.DaXoa = 0
          AND (@BacSi IS NULL OR d.BacSi = @BacSi OR d.BacSi = N'BS. ' + @BacSi)
          AND (@TuNgay IS NULL OR d.NgayKe >= @TuNgay)
          AND (@DenNgay IS NULL OR d.NgayKe < DATEADD(DAY, 1, @DenNgay))
    ),
    DonThuocDaLoc AS
    (
        SELECT p.*
        FROM DonThuocCoBan p
        WHERE (@TrangThai IS NULL OR p.Status = @TrangThai)
          AND (@GiaTu IS NULL OR p.TotalPrice >= @GiaTu)
          AND (@GiaDen IS NULL OR p.TotalPrice <= @GiaDen)
          AND
          (
              @TuKhoa IS NULL
              OR p.Id COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              OR p.PatientName COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              OR p.PatientCode COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              OR p.PatientPhone COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              OR p.Doctor COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              OR p.Diagnosis COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              OR p.Instructions COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              OR p.Status COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              OR EXISTS
              (
                  SELECT 1
                  FROM dbo.ChiTietDonThuoc c
                  INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
                  WHERE c.MaDonThuoc = p.Id
                    AND CONCAT(t.TenThuoc, N' ', t.HamLuong, N' ', t.MaThuoc, N' ', c.LieuDung, N' ', c.DuongDung)
                        COLLATE Latin1_General_100_CI_AI LIKE N'%' + @TuKhoa + N'%'
              )
          )
    ),
    DonThuocCoThuTu AS
    (
        SELECT p.*,
               COUNT_BIG(*) OVER() AS TotalItems,
               CASE WHEN @SapXep = N'medicationSummary' THEN
                    ISNULL(med.MedicationSort, N'') END AS MedicationSort,
               ROW_NUMBER() OVER
               (
                    ORDER BY
                        CASE WHEN @SapXep = N'id' AND @Chieu = N'asc' THEN p.Id END ASC,
                        CASE WHEN @SapXep = N'id' AND @Chieu = N'desc' THEN p.Id END DESC,
                        CASE WHEN @SapXep = N'patientName' AND @Chieu = N'asc' THEN p.PatientName END ASC,
                        CASE WHEN @SapXep = N'patientName' AND @Chieu = N'desc' THEN p.PatientName END DESC,
                        CASE WHEN @SapXep = N'patientCode' AND @Chieu = N'asc' THEN p.PatientCode END ASC,
                        CASE WHEN @SapXep = N'patientCode' AND @Chieu = N'desc' THEN p.PatientCode END DESC,
                        CASE WHEN @SapXep = N'medicationSummary' AND @Chieu = N'asc' THEN ISNULL(med.MedicationSort, N'') END ASC,
                        CASE WHEN @SapXep = N'medicationSummary' AND @Chieu = N'desc' THEN ISNULL(med.MedicationSort, N'') END DESC,
                        CASE WHEN @SapXep = N'prescribedAt' AND @Chieu = N'asc' THEN p.PrescribedAt END ASC,
                        CASE WHEN @SapXep = N'prescribedAt' AND @Chieu = N'desc' THEN p.PrescribedAt END DESC,
                        CASE WHEN @SapXep = N'doctor' AND @Chieu = N'asc' THEN p.Doctor END ASC,
                        CASE WHEN @SapXep = N'doctor' AND @Chieu = N'desc' THEN p.Doctor END DESC,
                        CASE WHEN @SapXep = N'diagnosis' AND @Chieu = N'asc' THEN p.Diagnosis END ASC,
                        CASE WHEN @SapXep = N'diagnosis' AND @Chieu = N'desc' THEN p.Diagnosis END DESC,
                        CASE WHEN @SapXep = N'status' AND @Chieu = N'asc' THEN p.Status END ASC,
                        CASE WHEN @SapXep = N'status' AND @Chieu = N'desc' THEN p.Status END DESC,
                        CASE WHEN @SapXep = N'totalPrice' AND @Chieu = N'asc' THEN p.TotalPrice END ASC,
                        CASE WHEN @SapXep = N'totalPrice' AND @Chieu = N'desc' THEN p.TotalPrice END DESC,
                        p.PrescribedAt DESC, p.Id DESC
               ) AS RowNumber
        FROM DonThuocDaLoc p
        OUTER APPLY
        (
            SELECT STUFF((
                SELECT N', ' + CONCAT(t.TenThuoc, N' ', ISNULL(t.HamLuong, N''), N' [', t.MaThuoc, N'] ', c.LieuDung, N' ', c.DuongDung)
                FROM dbo.ChiTietDonThuoc c
                INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
                WHERE c.MaDonThuoc = p.Id
                  AND @SapXep = N'medicationSummary'
                ORDER BY t.TenThuoc, t.MaThuoc
                FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(4000)'), 1, 2, N'') AS MedicationSort
        ) med
    ),
    DonThuocTrang AS
    (
        SELECT p.*
        FROM DonThuocCoThuTu p
        WHERE p.RowNumber > @BoQua AND p.RowNumber <= @BoQua + @KichThuocTrang
    )
    SELECT p.Id, p.Code, p.PatientName, p.PrescribedAt, p.Doctor, p.Diagnosis,
           p.Instructions, p.Status, p.PatientId, p.EncounterId, p.PatientCode,
           p.PatientDateOfBirth, p.PatientGender, p.PatientPhone, ISNULL(pagePrices.TotalPrice, 0) AS TotalPrice,
           ISNULL(med.MedicationSummary, N'') AS MedicationSummary, p.TotalItems
    FROM DonThuocTrang p
    OUTER APPLY
    (
        SELECT SUM(c.SoLuong * t.DonGia) AS TotalPrice
        FROM dbo.ChiTietDonThuoc c
        INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
        WHERE c.MaDonThuoc = p.Id
    ) pagePrices
    OUTER APPLY
    (
        SELECT STUFF((
            SELECT N', ' + CONCAT(t.TenThuoc, N' ', ISNULL(t.HamLuong, N''), N' [', t.MaThuoc, N'] ', c.LieuDung, N' ', c.DuongDung)
            FROM dbo.ChiTietDonThuoc c
            INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
            WHERE c.MaDonThuoc = p.Id
            ORDER BY t.TenThuoc, t.MaThuoc
            FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(4000)'), 1, 2, N'') AS MedicationSummary
    ) med
    ORDER BY p.RowNumber
    -- The wide prescription fields and optional search/sort branches can otherwise request a
    -- large workspace grant and leave the API waiting on RESOURCE_SEMAPHORE on memory-constrained
    -- developer machines. This result is page-bounded, so a small grant (with tempdb spill if
    -- needed) is preferable to starving all other clinic requests.
    OPTION (RECOMPILE, MAX_GRANT_PERCENT = 0.25);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_Dem
    @BacSi NVARCHAR(150) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @BacSi = NULLIF(LTRIM(RTRIM(@BacSi)), N'');
    SELECT COUNT_BIG(*) AS Total
    FROM dbo.DonThuoc d
    WHERE d.DaXoa = 0
      AND (@BacSi IS NULL OR d.BacSi = @BacSi OR d.BacSi = N'BS. ' + @BacSi);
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
        SELECT CONVERT(DATE, h.NgayLap) AS Ngay,
               SUM(h.TongTien) AS DoanhThu,
               SUM(CASE WHEN h.TrangThai = N'Đã thanh toán' THEN h.TongTien ELSE 0 END) AS DaThanhToan
        FROM dbo.HoaDon h
        WHERE h.DaXoa = 0
          AND (@TuNgay IS NULL OR h.NgayLap >= @TuNgay)
          AND (@DenNgay IS NULL OR h.NgayLap < DATEADD(DAY, 1, @DenNgay))
        GROUP BY CONVERT(DATE, h.NgayLap)
    ),
    LuotKhamTheoNgay AS
    (
        SELECT CONVERT(DATE, k.NgayKham) AS Ngay, COUNT_BIG(*) AS SoLuotKham
        FROM dbo.LanKham k
        WHERE k.DaXoa = 0
          AND (@TuNgay IS NULL OR k.NgayKham >= @TuNgay)
          AND (@DenNgay IS NULL OR k.NgayKham < DATEADD(DAY, 1, @DenNgay))
        GROUP BY CONVERT(DATE, k.NgayKham)
    ),
    DonThuocTheoNgay AS
    (
        SELECT CONVERT(DATE, d.NgayKe) AS Ngay, COUNT_BIG(*) AS SoDonThuoc
        FROM dbo.DonThuoc d
        WHERE d.DaXoa = 0
          AND (@TuNgay IS NULL OR d.NgayKe >= @TuNgay)
          AND (@DenNgay IS NULL OR d.NgayKe < DATEADD(DAY, 1, @DenNgay))
        GROUP BY CONVERT(DATE, d.NgayKe)
    ),
    CacNgay AS
    (
        SELECT Ngay FROM HoaDonTheoNgay
        UNION SELECT Ngay FROM LuotKhamTheoNgay
        UNION SELECT Ngay FROM DonThuocTheoNgay
    )
    SELECT n.Ngay AS [Day],
           COALESCE(h.DoanhThu, 0) AS Revenue,
           COALESCE(h.DaThanhToan, 0) AS Paid,
           COALESCE(k.SoLuotKham, 0) AS Encounters,
           COALESCE(d.SoDonThuoc, 0) AS Prescriptions
    FROM CacNgay n
    LEFT JOIN HoaDonTheoNgay h ON h.Ngay = n.Ngay
    LEFT JOIN LuotKhamTheoNgay k ON k.Ngay = n.Ngay
    LEFT JOIN DonThuocTheoNgay d ON d.Ngay = n.Ngay
    ORDER BY n.Ngay;
END;
GO
