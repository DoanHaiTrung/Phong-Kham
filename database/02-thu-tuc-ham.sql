SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
GO
USE PhongKhamm;
GO

IF COL_LENGTH(N'dbo.DonThuoc',N'DaXacNhan') IS NULL
    ALTER TABLE dbo.DonThuoc ADD DaXacNhan BIT NOT NULL
        CONSTRAINT DF_DonThuoc_DaXacNhan DEFAULT 0;
ELSE
BEGIN
    DECLARE @PrescriptionDefault sysname;
    SELECT @PrescriptionDefault=d.name
    FROM sys.default_constraints d
    JOIN sys.columns c ON c.default_object_id=d.object_id
    WHERE d.parent_object_id=OBJECT_ID(N'dbo.DonThuoc') AND c.name=N'DaXacNhan';
    IF @PrescriptionDefault IS NOT NULL
    BEGIN
        DECLARE @DropPrescriptionDefault NVARCHAR(400)=
            N'ALTER TABLE dbo.DonThuoc DROP CONSTRAINT '+QUOTENAME(@PrescriptionDefault);
        EXEC sys.sp_executesql @DropPrescriptionDefault;
    END;
    ALTER TABLE dbo.DonThuoc ADD CONSTRAINT DF_DonThuoc_DaXacNhan DEFAULT 0 FOR DaXacNhan;
END;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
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

CREATE OR ALTER PROCEDURE dbo.sp_NhanVien_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT nv.MaNhanVien AS Id, t.MaTaiKhoan AS AccountId,
           ISNULL(t.TenDangNhap, N'') AS Username, t.HoTen AS Name,
           ISNULL(t.Email, N'') AS Email, ISNULL(t.SoDienThoai, N'') AS Phone,
           t.DangHoatDong AS IsActive, v.TenVaiTro AS Role,
           nv.ChucDanh AS Position, ISNULL(nv.BoPhan, N'') AS Department,
           nv.NgayVaoLam AS StartDate, nv.DangLamViec AS IsWorking
    FROM dbo.NhanVien nv
    INNER JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=nv.MaTaiKhoan
    INNER JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
    WHERE v.TenVaiTro IN (N'Admin',N'Bác sĩ',N'Dược sĩ',N'Lễ tân')
    ORDER BY t.HoTen, nv.MaNhanVien;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_NhanVien_Them
    @MaTaiKhoan NVARCHAR(20), @HoTen NVARCHAR(150), @Email VARCHAR(150)=NULL,
    @SoDienThoai VARCHAR(20)=NULL, @ChucDanh NVARCHAR(80), @BoPhan NVARCHAR(120)=NULL,
    @NgayVaoLam DATE=NULL, @DangLamViec BIT=1
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan t JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
                   WHERE t.MaTaiKhoan=@MaTaiKhoan AND v.TenVaiTro IN (N'Admin',N'Bác sĩ',N'Dược sĩ',N'Lễ tân'))
        THROW 52001,N'Tài khoản không thuộc nhóm nhân sự hợp lệ.',1;
    IF EXISTS (SELECT 1 FROM dbo.NhanVien WHERE MaTaiKhoan=@MaTaiKhoan)
        THROW 52002,N'Tài khoản đã có hồ sơ nhân sự.',1;
    UPDATE dbo.TaiKhoan SET HoTen=@HoTen,Email=NULLIF(@Email,''),SoDienThoai=NULLIF(@SoDienThoai,'') WHERE MaTaiKhoan=@MaTaiKhoan;
    INSERT dbo.NhanVien(MaNhanVien,MaTaiKhoan,ChucDanh,BoPhan,NgayVaoLam,DangLamViec)
    VALUES(CONCAT(N'NV-',@MaTaiKhoan),@MaTaiKhoan,@ChucDanh,NULLIF(@BoPhan,N''),@NgayVaoLam,@DangLamViec);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_NhanVien_Sua
    @MaTaiKhoan NVARCHAR(20), @HoTen NVARCHAR(150), @Email VARCHAR(150)=NULL,
    @SoDienThoai VARCHAR(20)=NULL, @ChucDanh NVARCHAR(80), @BoPhan NVARCHAR(120)=NULL,
    @NgayVaoLam DATE=NULL, @DangLamViec BIT=1
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.NhanVien WHERE MaTaiKhoan=@MaTaiKhoan)
        THROW 52003,N'Không tìm thấy hồ sơ nhân sự.',1;
    UPDATE dbo.TaiKhoan SET HoTen=@HoTen,Email=NULLIF(@Email,''),SoDienThoai=NULLIF(@SoDienThoai,'') WHERE MaTaiKhoan=@MaTaiKhoan;
    UPDATE dbo.NhanVien SET ChucDanh=@ChucDanh,BoPhan=NULLIF(@BoPhan,N''),NgayVaoLam=@NgayVaoLam,DangLamViec=@DangLamViec WHERE MaTaiKhoan=@MaTaiKhoan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_NhanVien_Xoa @MaTaiKhoan NVARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        UPDATE dbo.NhanVien SET DangLamViec=0 WHERE MaTaiKhoan=@MaTaiKhoan AND DangLamViec=1;
        IF @@ROWCOUNT=0
        BEGIN
            IF NOT EXISTS(SELECT 1 FROM dbo.NhanVien WHERE MaTaiKhoan=@MaTaiKhoan)
                THROW 52004,N'Không tìm thấy hồ sơ nhân sự.',1;
        END;
        UPDATE dbo.TaiKhoan SET DangHoatDong=0 WHERE MaTaiKhoan=@MaTaiKhoan;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaoThongBaoCapLaiMatKhau
    @MaTaiKhoan NVARCHAR(20) = NULL,
    @Kenh NVARCHAR(20),
    @DiaChiNhan NVARCHAR(150),
    @MaMatKhauMoi VARCHAR(120)
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.ThongBao (MaTaiKhoan, Kenh, DiaChiNhan, TieuDe, NoiDung, TrangThai)
    VALUES (@MaTaiKhoan, @Kenh, @DiaChiNhan, N'Cấp lại mật khẩu', N'Mật khẩu mới đã được tạo và đang chờ gửi.', N'Chờ gửi');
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

CREATE OR ALTER PROCEDURE dbo.sp_BaoCaoDoanhThuTheoBacSi
    @TuNgay DATE,
    @DenNgay DATE
AS
BEGIN
    SET NOCOUNT ON;
    SELECT ISNULL(k.BacSi, N'Chưa xác định') AS Doctor,
           COUNT_BIG(h.MaHoaDon) AS InvoiceCount,
           ISNULL(SUM(h.TienKham), 0) AS ExaminationFee,
           ISNULL(SUM(h.TienThuoc), 0) AS MedicineFee,
           ISNULL(SUM(h.TienDichVu), 0) AS ServiceFee,
           ISNULL(SUM(h.TongTien), 0) AS Total
    FROM dbo.HoaDon h
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
    WHERE h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
      AND h.NgayLap >= @TuNgay AND h.NgayLap < DATEADD(DAY, 1, @DenNgay)
    GROUP BY ISNULL(k.BacSi, N'Chưa xác định')
    ORDER BY Total DESC, Doctor;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LichHen_DanhSach
    @MaBenhNhan NVARCHAR(30) = NULL,
    @TuNgay DATETIME2 = NULL,
    @DenNgay DATETIME2 = NULL,
    @BacSi NVARCHAR(150) = NULL,
    @Trang INT = NULL,
    @KichThuocTrang INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF (@Trang IS NULL AND @KichThuocTrang IS NOT NULL)
       OR (@Trang IS NOT NULL AND @KichThuocTrang IS NULL)
       OR (@Trang IS NOT NULL AND (@Trang < 1 OR @KichThuocTrang < 1 OR @KichThuocTrang > 100))
        THROW 50120, N'Trang lịch hẹn không hợp lệ.', 1;
    DECLARE @BoQua BIGINT = CASE WHEN @Trang IS NULL THEN 0 ELSE CONVERT(BIGINT, @Trang - 1) * @KichThuocTrang END;
    DECLARE @Lay INT = CASE WHEN @Trang IS NULL THEN 2147483647 ELSE @KichThuocTrang + 1 END;
    SELECT h.MaLichHen AS Id,
           h.MaLichHen AS Code,
           h.MaBenhNhan AS PatientId,
           b.MaBenhNhan AS PatientCode,
           b.HoTen AS PatientName,
           ISNULL(b.SoDienThoai, N'') AS PatientPhone,
           ISNULL(b.Email, N'') AS PatientEmail,
           h.ThoiGianHen AS StartAt,
           ISNULL(h.ChuyenKhoa, N'Chưa phân loại') AS Specialty,
           h.BacSi AS Doctor,
           ISNULL(h.LyDoKham, N'') AS Reason,
           h.TrangThai AS Status
    FROM dbo.LichHen h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    WHERE h.DaXoa = 0 AND b.DaXoa = 0
      AND (@MaBenhNhan IS NULL OR h.MaBenhNhan = @MaBenhNhan)
      AND (@TuNgay IS NULL OR h.ThoiGianHen >= @TuNgay)
      AND (@DenNgay IS NULL OR h.ThoiGianHen < @DenNgay)
      AND (@BacSi IS NULL OR h.BacSi = @BacSi OR h.BacSi = N'BS. ' + @BacSi)
    ORDER BY h.ThoiGianHen ASC, h.MaLichHen ASC
    OFFSET @BoQua ROWS FETCH NEXT @Lay ROWS ONLY
    OPTION (RECOMPILE);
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
           ISNULL(TienSu, N'Không có') AS History,
           ISNULL(DiUng, N'Không có') AS Allergy,
           ISNULL(Cccd, N'') AS GovernmentId,
           ISNULL(LienHeKhanCapHoTen, N'') AS EmergencyContactName,
           ISNULL(LienHeKhanCapSoDienThoai, N'') AS EmergencyContactPhone,
           ISNULL(DiUngMucDo, N'') AS AllergySeverity,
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
           ISNULL(DiUng, N'') AS Allergy,
           ISNULL(Cccd, N'') AS GovernmentId,
           ISNULL(LienHeKhanCapHoTen, N'') AS EmergencyContactName,
           ISNULL(LienHeKhanCapSoDienThoai, N'') AS EmergencyContactPhone,
           ISNULL(DiUngMucDo, N'') AS AllergySeverity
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
           ISNULL(HoatChat, N'') AS ActiveIngredient,
           ISNULL(HamLuong, N'') AS Strength,
           DonViTinh AS Unit,
           SoLuongTon AS Stock,
           HanSuDung AS ExpiryDate,
           DonGia AS Price,
           DangHoatDong AS IsActive
    FROM dbo.Thuoc
    WHERE DangHoatDong = 1
    ORDER BY TenThuoc;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Thuoc_Dem
AS
BEGIN
    SET NOCOUNT ON;
    SELECT COUNT_BIG(*) AS Total
    FROM dbo.Thuoc
    WHERE DangHoatDong = 1;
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
    @TuKhoa NVARCHAR(150) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @TuKhoa = NULLIF(LTRIM(RTRIM(@TuKhoa)), N'');
    SELECT d.MaDonThuoc AS Id,
           d.MaDonThuoc AS Code,
           b.HoTen AS PatientName,
           d.NgayKe AS PrescribedAt,
           d.BacSi AS Doctor,
           ISNULL(d.ChanDoan, N'') AS Diagnosis,
           ISNULL(d.LoiDan, N'') AS Instructions,
           CASE WHEN d.TrangThai=N'Đã cấp phát' THEN d.TrangThai
                WHEN EXISTS
                (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán')
                THEN N'Đã thanh toán'
                WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0)
                THEN N'Đã lập hóa đơn' ELSE d.TrangThai END AS Status,
           d.MaBenhNhan AS PatientId,
           d.MaLanKham AS EncounterId,
           b.MaBenhNhan AS PatientCode,
           b.NgaySinh AS PatientDateOfBirth,
           b.GioiTinh AS PatientGender,
           b.SoDienThoai AS PatientPhone,
           ISNULL(items.TotalPrice, 0) AS TotalPrice,
           ISNULL(med.MedicationSummary, N'') AS MedicationSummary
    FROM dbo.DonThuoc d
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = d.MaBenhNhan
    OUTER APPLY
    (
        SELECT SUM(c.SoLuong * t.DonGia) AS TotalPrice
        FROM dbo.ChiTietDonThuoc c
        JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
        WHERE c.MaDonThuoc = d.MaDonThuoc
    ) items
    OUTER APPLY
    (
        SELECT STUFF((
            SELECT N', ' + CONCAT(t2.TenThuoc,N' ',ISNULL(t2.HamLuong,N''),N' [',t2.MaThuoc,N'] ',c2.LieuDung,N' ',c2.DuongDung)
            FROM dbo.ChiTietDonThuoc c2
            JOIN dbo.Thuoc t2 ON t2.MaThuoc = c2.MaThuoc
            WHERE c2.MaDonThuoc = d.MaDonThuoc
            FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(4000)'), 1, 2, N'') AS MedicationSummary
    ) med
    WHERE d.DaXoa = 0
      AND (@TuKhoa IS NULL OR d.MaDonThuoc COLLATE Latin1_General_100_CI_AI LIKE
          N'%' + REPLACE(REPLACE(REPLACE(@TuKhoa, N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]') + N'%')
END;
GO

DROP PROCEDURE IF EXISTS dbo.sp_DonThuoc_DanhSachTrang;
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
           CASE WHEN d.TrangThai=N'Đã cấp phát' THEN d.TrangThai
                WHEN EXISTS
                (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán')
                THEN N'Đã thanh toán'
                WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0)
                THEN N'Đã lập hóa đơn' ELSE d.TrangThai END AS Status,
           d.MaBenhNhan AS PatientId,
           d.MaLanKham AS EncounterId,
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
           t.DonGia AS Price,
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
    BEGIN TRY
        BEGIN TRANSACTION;
        IF NOT EXISTS
        (
            SELECT 1 FROM dbo.LanKham WITH (UPDLOCK, HOLDLOCK)
            WHERE MaLanKham = @MaLanKham AND MaBenhNhan = @MaBenhNhan AND DaXoa = 0
        )
            THROW 50001, N'Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn.', 1;
        IF EXISTS (SELECT 1 FROM dbo.HoaDon WITH (UPDLOCK, HOLDLOCK) WHERE MaLanKham=@MaLanKham AND DaXoa=0)
            THROW 50003, N'Lượt khám đã lập hóa đơn; không thể thêm đơn thuốc sau khi chốt thu phí.', 1;
        IF ISJSON(@DanhSachThuocJson)<>1
            THROW 50002, N'Danh sách thuốc không phải JSON hợp lệ.', 1;
        IF EXISTS
        (
            SELECT 1 FROM OPENJSON(@DanhSachThuocJson) WITH
            (
                MaThuoc NVARCHAR(30) '$.DrugId', SoLuong INT '$.Quantity',
                LieuDung NVARCHAR(300) '$.Dosage', DuongDung NVARCHAR(100) '$.Route',
                SoNgayDung INT '$.Days'
            ) j
            WHERE j.MaThuoc IS NULL OR j.SoLuong<=0 OR j.SoNgayDung<=0
                OR NULLIF(j.LieuDung,N'') IS NULL OR NULLIF(j.DuongDung,N'') IS NULL
                OR NOT EXISTS (SELECT 1 FROM dbo.Thuoc t WHERE t.MaThuoc=j.MaThuoc AND t.DangHoatDong=1)
        )
            THROW 50002, N'Một hoặc nhiều dòng thuốc không hợp lệ hoặc thuốc đã ngừng hoạt động.', 1;

        DECLARE @DonThuocMoi TABLE (MaDonThuoc NVARCHAR(30));
        INSERT dbo.DonThuoc (MaLanKham, MaBenhNhan, BacSi, ChanDoan, LoiDan, TrangThai)
        OUTPUT inserted.MaDonThuoc INTO @DonThuocMoi
        VALUES (@MaLanKham, @MaBenhNhan, @BacSi, @ChanDoan, @LoiDan, N'Chờ xác nhận');

        DECLARE @MaDonThuoc NVARCHAR(30) = (SELECT TOP (1) MaDonThuoc FROM @DonThuocMoi);
        INSERT dbo.ChiTietDonThuoc (MaDonThuoc, MaThuoc, SoLuong, LieuDung, DuongDung, SoNgayDung)
        SELECT @MaDonThuoc, MaThuoc, SoLuong, LieuDung, DuongDung, SoNgayDung
        FROM OPENJSON(@DanhSachThuocJson)
        WITH
        (
            MaThuoc NVARCHAR(30) '$.DrugId',
            SoLuong INT '$.Quantity',
            LieuDung NVARCHAR(300) '$.Dosage',
            DuongDung NVARCHAR(100) '$.Route',
            SoNgayDung INT '$.Days'
        );
        IF @@ROWCOUNT = 0 THROW 50002, N'Đơn thuốc phải có ít nhất một dòng thuốc hợp lệ.', 1;
        COMMIT TRANSACTION;
        SELECT @MaDonThuoc AS Id;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_Sua
    @MaDonThuoc NVARCHAR(30), @ChanDoan NVARCHAR(500)=NULL,
    @LoiDan NVARCHAR(MAX)=NULL, @DanhSachThuocJson NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaLanKham NVARCHAR(30), @TrangThai NVARCHAR(40);
        SELECT @MaLanKham=MaLanKham, @TrangThai=TrangThai
        FROM dbo.DonThuoc WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonThuoc=@MaDonThuoc AND DaXoa=0;
        IF @MaLanKham IS NULL THROW 50001, N'Không tìm thấy đơn thuốc.', 1;
        IF EXISTS (SELECT 1 FROM dbo.HoaDon WHERE MaLanKham=@MaLanKham AND DaXoa=0)
            THROW 50003, N'Đơn thuốc đã có hóa đơn, không thể sửa.', 1;
        IF EXISTS (SELECT 1 FROM dbo.KhoGiaoDich g
                   JOIN dbo.ChiTietDonThuoc c ON c.MaChiTiet=g.MaChiTietDonThuoc
                   WHERE c.MaDonThuoc=@MaDonThuoc)
            THROW 50003, N'Đơn thuốc đã được cấp phát, không thể sửa.', 1;
        IF ISJSON(@DanhSachThuocJson)<>1 OR NOT EXISTS (SELECT 1 FROM OPENJSON(@DanhSachThuocJson))
            THROW 50002, N'Đơn thuốc phải có ít nhất một dòng thuốc hợp lệ.', 1;
        DECLARE @SoDong INT=(SELECT COUNT(*) FROM OPENJSON(@DanhSachThuocJson));
        IF EXISTS
        (
            SELECT 1 FROM OPENJSON(@DanhSachThuocJson) WITH
            (
                MaThuoc NVARCHAR(30) '$.DrugId', SoLuong INT '$.Quantity',
                LieuDung NVARCHAR(300) '$.Dosage', DuongDung NVARCHAR(100) '$.Route',
                SoNgayDung INT '$.Days'
            ) j
            WHERE j.MaThuoc IS NULL OR j.SoLuong<=0 OR j.SoNgayDung<=0
                OR NULLIF(j.LieuDung,N'') IS NULL OR NULLIF(j.DuongDung,N'') IS NULL
                OR NOT EXISTS (SELECT 1 FROM dbo.Thuoc t WHERE t.MaThuoc=j.MaThuoc AND t.DangHoatDong=1)
        )
            THROW 50002, N'Một hoặc nhiều dòng thuốc không hợp lệ hoặc thuốc đã ngừng hoạt động.', 1;

        UPDATE dbo.DonThuoc SET ChanDoan=@ChanDoan, LoiDan=@LoiDan,
               TrangThai=N'Chờ xác nhận', DaXacNhan=0
        WHERE MaDonThuoc=@MaDonThuoc;
        DELETE dbo.ChiTietDonThuoc WHERE MaDonThuoc=@MaDonThuoc;
        INSERT dbo.ChiTietDonThuoc (MaDonThuoc, MaThuoc, SoLuong, LieuDung, DuongDung, SoNgayDung)
        SELECT @MaDonThuoc, j.MaThuoc, j.SoLuong, j.LieuDung, j.DuongDung, j.SoNgayDung
        FROM OPENJSON(@DanhSachThuocJson) WITH
        (
            MaThuoc NVARCHAR(30) '$.DrugId', SoLuong INT '$.Quantity',
            LieuDung NVARCHAR(300) '$.Dosage', DuongDung NVARCHAR(100) '$.Route',
            SoNgayDung INT '$.Days'
        ) j
        IF @@ROWCOUNT<>@SoDong THROW 50002, N'Không thể lưu đầy đủ dòng thuốc.', 1;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_Xoa @MaDonThuoc NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaLanKham NVARCHAR(30), @TrangThai NVARCHAR(40);
        SELECT @MaLanKham=MaLanKham, @TrangThai=TrangThai
        FROM dbo.DonThuoc WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonThuoc=@MaDonThuoc AND DaXoa=0;
        IF @MaLanKham IS NULL THROW 50001, N'Không tìm thấy đơn thuốc.', 1;
        IF EXISTS (SELECT 1 FROM dbo.HoaDon WHERE MaLanKham=@MaLanKham AND DaXoa=0)
            THROW 50003, N'Đơn thuốc đã có hóa đơn, không thể xóa.', 1;
        IF EXISTS (SELECT 1 FROM dbo.KhoGiaoDich g
                   JOIN dbo.ChiTietDonThuoc c ON c.MaChiTiet=g.MaChiTietDonThuoc
                   WHERE c.MaDonThuoc=@MaDonThuoc)
            THROW 50003, N'Đơn thuốc đã được cấp phát, không thể xóa.', 1;
        UPDATE dbo.DonThuoc SET DaXoa=1,TrangThai=N'Đã hủy'
        WHERE MaDonThuoc=@MaDonThuoc;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* Kept as a compatibility guard: prescription processing never collects payment. */
CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_ThanhToan
    @MaDonThuoc NVARCHAR(30), @PhuongThucThanhToan NVARCHAR(50), @NguoiThucHien NVARCHAR(150)
AS
BEGIN
    THROW 50102,N'Dược sĩ chỉ cấp phát thuốc; lập hóa đơn và thu tiền tại quầy lễ tân.',1;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_CapPhat
    @MaDonThuoc NVARCHAR(30),
    @NguoiThucHien NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @TrangThai NVARCHAR(40),@Confirmed BIT,@Encounter NVARCHAR(30);
    SELECT @TrangThai=TrangThai,@Confirmed=DaXacNhan,@Encounter=MaLanKham
    FROM dbo.DonThuoc WITH (UPDLOCK, HOLDLOCK)
    WHERE MaDonThuoc = @MaDonThuoc AND DaXoa = 0;
    IF @TrangThai IS NULL THROW 50101, N'[50101] Đơn thuốc không tồn tại.', 1;
    IF @Confirmed<>1 THROW 50102, N'Dược sĩ chỉ được cấp phát đơn đã được bác sĩ xác nhận.', 1;
    IF EXISTS(SELECT 1 FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK) WHERE MaLanKham=@Encounter AND DaXoa=0)
        THROW 50116,N'Lượt khám đã lập hóa đơn; không thể cấp phát lại.',1;
    IF @TrangThai <> N'Chờ cấp phát' THROW 50102, N'[50102] Đơn thuốc không ở trạng thái chờ cấp phát.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc = @MaDonThuoc)
        THROW 50103, N'[50103] Đơn thuốc không có chi tiết để cấp phát.', 1;

    DECLARE @MaThuoc NVARCHAR(30), @MaChiTiet NVARCHAR(30), @SoLuong INT, @TonTruoc INT;
    DECLARE thuoc_cursor CURSOR LOCAL FAST_FORWARD FOR
        SELECT MaThuoc, MaChiTiet, SoLuong FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc = @MaDonThuoc;
    OPEN thuoc_cursor;
    FETCH NEXT FROM thuoc_cursor INTO @MaThuoc, @MaChiTiet, @SoLuong;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @TonTruoc = NULL;
        SELECT @TonTruoc = SoLuongTon FROM dbo.Thuoc WITH (UPDLOCK, HOLDLOCK)
        WHERE MaThuoc = @MaThuoc AND DangHoatDong = 1;
        IF @TonTruoc IS NULL THROW 50104, N'[50104] Thuốc không tồn tại hoặc đã ngừng hoạt động.', 1;
        IF @SoLuong <= 0 OR @TonTruoc < @SoLuong THROW 50105, N'[50105] Tồn kho không đủ để cấp phát đơn thuốc.', 1;

        DECLARE @Remaining INT=@SoLuong,@Take INT,@Batch BIGINT,@BatchQty INT;
        DECLARE lots CURSOR LOCAL FAST_FORWARD FOR
            SELECT MaLo,SoLuongTon FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK)
            WHERE MaThuoc=@MaThuoc AND SoLuongTon>0
              AND (HanSuDung IS NULL OR HanSuDung>=CONVERT(DATE,SYSUTCDATETIME()))
            ORDER BY CASE WHEN HanSuDung IS NULL THEN 1 ELSE 0 END,HanSuDung,MaLo;
        OPEN lots;
        FETCH NEXT FROM lots INTO @Batch,@BatchQty;
        WHILE @@FETCH_STATUS=0 AND @Remaining>0
        BEGIN
            SET @Take=IIF(@BatchQty<@Remaining,@BatchQty,@Remaining);
            UPDATE dbo.ThuocLo SET SoLuongTon=SoLuongTon-@Take WHERE MaLo=@Batch;
            INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,MaChiTietDonThuoc,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien)
            VALUES(@MaThuoc,@Batch,@MaChiTiet,N'XUAT',@Take,@TonTruoc,@TonTruoc-@Take,
                   CONCAT(N'Cấp phát đơn thuốc ',@MaDonThuoc),@NguoiThucHien);
            SET @TonTruoc-=@Take;
            SET @Remaining-=@Take;
            FETCH NEXT FROM lots INTO @Batch,@BatchQty;
        END;
        CLOSE lots;
        DEALLOCATE lots;
        IF @Remaining>0 THROW 50105,N'Tồn các lô còn hạn không đủ để cấp phát.',1;
        UPDATE dbo.Thuoc SET SoLuongTon=SoLuongTon-@SoLuong WHERE MaThuoc=@MaThuoc;
        FETCH NEXT FROM thuoc_cursor INTO @MaThuoc, @MaChiTiet, @SoLuong;
    END;
    CLOSE thuoc_cursor;
    DEALLOCATE thuoc_cursor;
    UPDATE dbo.DonThuoc SET TrangThai = N'Đã cấp phát' WHERE MaDonThuoc = @MaDonThuoc;
    COMMIT TRANSACTION;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_HoaDon_Tao
    @MaBenhNhan NVARCHAR(30),
    @MaLanKham NVARCHAR(30),
    @TienKham DECIMAL(18,2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    IF @TienKham < 0 THROW 50110, N'[50110] Phí khám không được âm.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.BenhNhan WHERE MaBenhNhan = @MaBenhNhan AND DaXoa = 0)
        THROW 50111, N'[50111] Bệnh nhân không tồn tại.', 1;
    IF @MaLanKham IS NOT NULL AND NOT EXISTS
       (SELECT 1 FROM dbo.LanKham WHERE MaLanKham = @MaLanKham AND MaBenhNhan = @MaBenhNhan AND DaXoa = 0)
        THROW 50112, N'[50112] Lượt khám không tồn tại hoặc không thuộc bệnh nhân.', 1;
    IF @MaLanKham IS NOT NULL AND EXISTS
       (SELECT 1 FROM dbo.HoaDon WITH (UPDLOCK, HOLDLOCK) WHERE MaLanKham = @MaLanKham AND DaXoa = 0)
        THROW 50113, N'[50113] Lượt khám đã có hóa đơn.', 1;
    IF @MaLanKham IS NOT NULL AND EXISTS
       (SELECT 1 FROM dbo.DonThuoc
        WHERE MaLanKham=@MaLanKham AND DaXoa=0
          AND (DaXacNhan<>1 OR TrangThai<>N'Đã cấp phát'))
        THROW 50118, N'Chỉ được lập hóa đơn sau khi bác sĩ xác nhận và dược sĩ cấp phát đủ đơn thuốc.', 1;

    DECLARE @PhiKham DECIMAL(18,2),@BacSi NVARCHAR(150),@ChuyenKhoa NVARCHAR(150);
    IF @MaLanKham IS NOT NULL
        SELECT @BacSi=k.BacSi,@ChuyenKhoa=h.ChuyenKhoa
        FROM dbo.LanKham k
        LEFT JOIN dbo.LichHen h ON h.MaLichHen=k.MaLichHen
        WHERE k.MaLanKham=@MaLanKham;
    SELECT TOP(1) @PhiKham=DonGia
    FROM dbo.BangGiaKham
    WHERE DangApDung=1
      AND ((BacSi IS NOT NULL AND BacSi=@BacSi)
        OR (BacSi IS NULL AND ChuyenKhoa=@ChuyenKhoa))
    ORDER BY CASE WHEN BacSi IS NOT NULL THEN 0 ELSE 1 END,MaBangGia DESC;
    IF @PhiKham IS NULL
        SELECT TOP(1) @PhiKham=DonGia FROM dbo.BangGiaKham
        WHERE DangApDung=1 AND BacSi IS NULL AND ChuyenKhoa=N'Khách vãng lai'
        ORDER BY MaBangGia DESC;
    IF @PhiKham IS NULL
        SELECT TOP(1) @PhiKham=DonGia FROM dbo.DichVu
        WHERE TenDichVu=N'Khám tổng quát' AND DangHoatDong=1
        ORDER BY MaDichVu;
    IF @PhiKham IS NULL
        THROW 50110,N'[50110] Chưa cấu hình bảng giá khám cho lượt khám/khách vãng lai.',1;

    DECLARE @TienThuoc DECIMAL(18,2) = 0, @TienDichVu DECIMAL(18,2) = 0;
    SELECT @TienThuoc = COALESCE(SUM(c.SoLuong * t.DonGia), 0)
    FROM dbo.DonThuoc d JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc = d.MaDonThuoc
    JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
    WHERE d.MaBenhNhan = @MaBenhNhan AND d.DaXoa = 0 AND d.MaLanKham = @MaLanKham;
    SELECT @TienDichVu = COALESCE(SUM(Gia), 0) FROM dbo.CanLamSang
    WHERE MaBenhNhan = @MaBenhNhan AND DaXoa = 0 AND MaLanKham = @MaLanKham;

    DECLARE @HoaDonMoi TABLE (MaHoaDon NVARCHAR(30));
    INSERT dbo.HoaDon (MaBenhNhan, MaLanKham, TienKham, TienThuoc, TienDichVu, TrangThai)
    OUTPUT inserted.MaHoaDon INTO @HoaDonMoi
    VALUES (@MaBenhNhan, @MaLanKham, @PhiKham, @TienThuoc, @TienDichVu, N'Chưa thanh toán');
    DECLARE @MaHoaDon NVARCHAR(30) = (SELECT TOP (1) MaHoaDon FROM @HoaDonMoi);
    INSERT dbo.HoaDonChiTiet (MaHoaDon, MaThuoc, NoiDung, SoLuong, DonGia)
    SELECT @MaHoaDon, c.MaThuoc, t.TenThuoc, c.SoLuong, t.DonGia
    FROM dbo.DonThuoc d JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc = d.MaDonThuoc
    JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
    WHERE d.MaBenhNhan = @MaBenhNhan AND d.DaXoa = 0 AND d.MaLanKham = @MaLanKham;
    COMMIT TRANSACTION;
    SELECT @MaHoaDon AS Id;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_ThanhToan
    @MaHoaDon NVARCHAR(30),
    @PhuongThucThanhToan NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    IF NULLIF(LTRIM(RTRIM(@PhuongThucThanhToan)), N'') IS NULL
        THROW 50114, N'[50114] Phương thức thanh toán là bắt buộc.', 1;
    UPDATE dbo.HoaDon WITH (UPDLOCK, ROWLOCK)
    SET TrangThai = N'Đã thanh toán', PhuongThucThanhToan = @PhuongThucThanhToan
    WHERE MaHoaDon = @MaHoaDon AND DaXoa = 0 AND TrangThai = N'Chưa thanh toán';
    IF @@ROWCOUNT = 0
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM dbo.HoaDon WHERE MaHoaDon = @MaHoaDon AND DaXoa = 0)
            THROW 50115, N'[50115] Hóa đơn không tồn tại.', 1;
        THROW 50116, N'[50116] Hóa đơn đã được thanh toán hoặc không thể thanh toán.', 1;
    END;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_DanhSach
    @MaBenhNhan NVARCHAR(30) = NULL,
    @TuKhoa NVARCHAR(150) = NULL,
    @TrangThai NVARCHAR(40) = NULL,
    @TuNgay DATETIME2 = NULL,
    @DenNgay DATETIME2 = NULL,
    @Trang INT = NULL,
    @KichThuocTrang INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @TuKhoa = NULLIF(LTRIM(RTRIM(@TuKhoa)), N'');
    SET @TrangThai = NULLIF(LTRIM(RTRIM(@TrangThai)), N'');
    IF @TuNgay IS NOT NULL AND @DenNgay IS NOT NULL AND @TuNgay >= @DenNgay
        THROW 50121, N'Khoảng ngày lọc hóa đơn không hợp lệ.', 1;
    IF (@Trang IS NULL AND @KichThuocTrang IS NOT NULL)
       OR (@Trang IS NOT NULL AND @KichThuocTrang IS NULL)
       OR (@Trang IS NOT NULL AND (@Trang < 1 OR @KichThuocTrang < 1 OR @KichThuocTrang > 100))
        THROW 50120, N'Trang hóa đơn không hợp lệ.', 1;

    DECLARE @BoQua BIGINT = CASE WHEN @Trang IS NULL THEN 0
                                 ELSE CONVERT(BIGINT, @Trang - 1) * @KichThuocTrang END;
    DECLARE @Lay INT = COALESCE(@KichThuocTrang, 2147483647);

    ;WITH HoaDonLoc AS
    (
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
               h.TienGiam AS DiscountAmount,
               ISNULL(h.PhuongThucThanhToan, N'Chưa xác định') AS PaymentMethod,
               ISNULL(k.ChanDoan, N'') AS Diagnosis,
               COUNT_BIG(*) OVER() AS TotalItems
        FROM dbo.HoaDon h
        JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
        LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
        WHERE h.DaXoa = 0
          AND (@MaBenhNhan IS NULL OR h.MaBenhNhan = @MaBenhNhan)
          AND (@TrangThai IS NULL OR @TrangThai = N'' OR h.TrangThai = @TrangThai)
          AND (@TuNgay IS NULL OR h.NgayLap >= @TuNgay)
          AND (@DenNgay IS NULL OR h.NgayLap < @DenNgay)
          AND (@TuKhoa IS NULL OR @TuKhoa = N''
               OR h.MaHoaDon LIKE N'%' + @TuKhoa + N'%'
               OR b.HoTen LIKE N'%' + @TuKhoa + N'%'
               OR b.MaBenhNhan LIKE N'%' + @TuKhoa + N'%'
               OR b.SoDienThoai LIKE N'%' + @TuKhoa + N'%'
               OR CONVERT(NVARCHAR(50), h.TongTien) LIKE N'%' + @TuKhoa + N'%')
    )
    SELECT Id, Code, PatientName, CreatedAt, Total, Status, PatientId, PatientCode,
           EncounterId, EncounterCode, ExaminationFee, MedicineFee, ServiceFee, DiscountAmount,
           PaymentMethod, Diagnosis, TotalItems
    FROM HoaDonLoc
    ORDER BY CreatedAt DESC, Id DESC
    OFFSET @BoQua ROWS FETCH NEXT @Lay ROWS ONLY
    OPTION (RECOMPILE);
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
           h.TienGiam AS DiscountAmount,
           ISNULL(h.PhuongThucThanhToan, N'Chưa xác định') AS PaymentMethod,
           ISNULL(k.ChanDoan, N'') AS Diagnosis
    FROM dbo.HoaDon h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
    WHERE h.MaHoaDon = @MaHoaDon AND h.DaXoa = 0;
    SELECT c.MaHoaDonChiTiet AS Id, c.MaThuoc AS DrugId, t.MaThuoc AS DrugCode,
           c.NoiDung AS Description, c.SoLuong AS Quantity, c.DonGia AS UnitPrice,
           c.ThanhTien AS LineTotal
    FROM dbo.HoaDonChiTiet c
    LEFT JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc
    WHERE c.MaHoaDon=@MaHoaDon
    ORDER BY c.MaHoaDonChiTiet;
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

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_DangNhap
    @TenDangNhap VARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (1)
           t.MaTaiKhoan AS AccountId,
           t.TenDangNhap AS Username,
           t.HoTen AS DisplayName,
           v.TenVaiTro AS Role,
           ISNULL(b.MaBenhNhan, '') AS PatientId,
           t.MatKhau AS PasswordHash
    FROM dbo.TaiKhoan t
    INNER JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
    LEFT JOIN dbo.BenhNhan b ON b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0
    WHERE t.TenDangNhap = @TenDangNhap AND t.DangHoatDong = 1;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_CapNhatMatKhauHash
    @MaTaiKhoan NVARCHAR(20), @PasswordHash VARCHAR(255)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.TaiKhoan SET MatKhau = @PasswordHash WHERE MaTaiKhoan = @MaTaiKhoan AND DangHoatDong = 1;
    IF @@ROWCOUNT = 0 THROW 50001, N'Không tìm thấy tài khoản.', 1;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_HoSoCaNhan
    @MaTaiKhoan NVARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.MaTaiKhoan AS AccountId,
           ISNULL(t.TenDangNhap, '') AS Username,
           t.HoTen AS DisplayName,
           ISNULL(t.Email, '') AS Email,
           ISNULL(t.SoDienThoai, '') AS Phone,
           v.TenVaiTro AS Role
    FROM dbo.TaiKhoan t
    JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
    WHERE t.MaTaiKhoan = @MaTaiKhoan AND t.DangHoatDong = 1;
END;
GO

IF OBJECT_ID(N'dbo.sp_TaiKhoan_CapNhatAnhDaiDien', N'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TaiKhoan_CapNhatAnhDaiDien;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_DangKyBenhNhan
    @HoTen NVARCHAR(150), @Email VARCHAR(150), @SoDienThoai VARCHAR(20),
    @TenDangNhap VARCHAR(50), @PasswordHash VARCHAR(255)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM dbo.TaiKhoan WITH (UPDLOCK, HOLDLOCK) WHERE Email = @Email OR SoDienThoai = @SoDienThoai OR TenDangNhap = @TenDangNhap)
        THROW 50012, N'Email, số điện thoại hoặc tên đăng nhập đã được sử dụng.', 1;
    DECLARE @MaTaiKhoan NVARCHAR(20) = CONCAT(N'TK', UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 12)));
    DECLARE @MaVaiTro NVARCHAR(20) = (SELECT MaVaiTro FROM dbo.VaiTro WHERE TenVaiTro = N'Bệnh nhân');
    IF @MaVaiTro IS NULL THROW 50013, N'Chưa cấu hình vai trò Bệnh nhân.', 1;
    INSERT dbo.TaiKhoan (MaTaiKhoan, TenDangNhap, MatKhau, MaVaiTro, HoTen, Email, SoDienThoai, DangHoatDong)
    VALUES (@MaTaiKhoan, @TenDangNhap, @PasswordHash, @MaVaiTro, @HoTen, @Email, @SoDienThoai, 1);
    INSERT dbo.BenhNhan (MaTaiKhoan, HoTen, Email, SoDienThoai)
    VALUES (@MaTaiKhoan, @HoTen, @Email, @SoDienThoai);
    COMMIT;
END;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_TaoTokenDatLaiMatKhau
    @Email VARCHAR(150), @TokenHash VARCHAR(120), @Token VARCHAR(128), @ExpiresAt DATETIME2, @ResetUrl NVARCHAR(500)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaTaiKhoan NVARCHAR(20), @DiaChi VARCHAR(150);
    SET @Email = LTRIM(RTRIM(@Email));
    SELECT TOP (1)
        @MaTaiKhoan = t.MaTaiKhoan,
        @DiaChi = CASE WHEN t.Email = @Email THEN t.Email ELSE b.Email END
    FROM dbo.TaiKhoan t
    LEFT JOIN dbo.BenhNhan b ON b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0
    WHERE t.DangHoatDong = 1
      AND (t.Email = @Email OR b.Email = @Email);
    IF @MaTaiKhoan IS NULL
    BEGIN
        SELECT CAST(0 AS BIT) AS EmailExists;
        RETURN;
    END;
    UPDATE dbo.TaiKhoan SET MaDatLaiMatKhau = @TokenHash, HanDatLaiMatKhau = @ExpiresAt WHERE MaTaiKhoan = @MaTaiKhoan;
    INSERT dbo.ThongBao (MaTaiKhoan, Kenh, DiaChiNhan, TieuDe, NoiDung, TrangThai)
    VALUES (@MaTaiKhoan, N'EMAIL', @DiaChi, N'Đặt lại mật khẩu Yuna',
        CONCAT(N'Mở liên kết sau trong 30 phút để đặt lại mật khẩu: ', @ResetUrl, N'?token=', @Token), N'Chờ gửi');
    SELECT CAST(1 AS BIT) AS EmailExists;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_TaoMaDatLaiMatKhauTheoEmail
    @Email VARCHAR(150), @CodeHash VARCHAR(120), @Code VARCHAR(6), @ExpiresAt DATETIME2
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaTaiKhoan NVARCHAR(20), @DiaChi VARCHAR(150);
    SET @Email = LTRIM(RTRIM(@Email));
    SELECT TOP (1)
        @MaTaiKhoan = t.MaTaiKhoan,
        @DiaChi = CASE WHEN t.Email = @Email THEN t.Email ELSE b.Email END
    FROM dbo.TaiKhoan t
    LEFT JOIN dbo.BenhNhan b ON b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0
    WHERE t.DangHoatDong = 1
      AND (t.Email = @Email OR b.Email = @Email);
    IF @MaTaiKhoan IS NULL
    BEGIN
        SELECT CAST(0 AS BIT) AS EmailExists;
        RETURN;
    END;
    UPDATE dbo.ThongBao SET TrangThai = N'Đã hủy', NoiDung = N''
    WHERE MaTaiKhoan = @MaTaiKhoan AND TieuDe = N'Khôi phục mật khẩu Yuna' AND TrangThai = N'Chờ gửi';
    UPDATE dbo.TaiKhoan SET MaDatLaiMatKhau = @CodeHash, HanDatLaiMatKhau = @ExpiresAt, SoLanSaiDatLaiMatKhau = 0
    WHERE MaTaiKhoan = @MaTaiKhoan;
    INSERT dbo.ThongBao (MaTaiKhoan, Kenh, DiaChiNhan, TieuDe, NoiDung, TrangThai)
    VALUES (@MaTaiKhoan, N'EMAIL', @DiaChi, N'Khôi phục mật khẩu Yuna',
        CONCAT(N'Mã xác minh khôi phục mật khẩu của bạn là ', @Code, N'. Mã có hiệu lực trong 5 phút.'), N'Chờ gửi');
    SELECT CAST(1 AS BIT) AS EmailExists;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_TaoMaDatLaiMatKhauTheoSoDienThoai
    @Phone VARCHAR(20), @CodeHash VARCHAR(120), @Code VARCHAR(6), @ExpiresAt DATETIME2
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaTaiKhoan NVARCHAR(20), @DiaChi VARCHAR(20);
    SET @Phone = LTRIM(RTRIM(@Phone));
    SELECT TOP (1)
        @MaTaiKhoan = t.MaTaiKhoan,
        @DiaChi = CASE WHEN t.SoDienThoai = @Phone THEN t.SoDienThoai ELSE b.SoDienThoai END
    FROM dbo.TaiKhoan t
    LEFT JOIN dbo.BenhNhan b ON b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0
    WHERE t.DangHoatDong = 1
      AND (t.SoDienThoai = @Phone OR b.SoDienThoai = @Phone);
    IF @MaTaiKhoan IS NULL
    BEGIN
        SELECT CAST(0 AS BIT) AS PhoneExists;
        RETURN;
    END;
    UPDATE dbo.ThongBao SET TrangThai = N'Đã hủy', NoiDung = N''
    WHERE MaTaiKhoan = @MaTaiKhoan AND TieuDe = N'Khôi phục mật khẩu Yuna' AND TrangThai = N'Chờ gửi';
    UPDATE dbo.TaiKhoan SET MaDatLaiMatKhau = @CodeHash, HanDatLaiMatKhau = @ExpiresAt, SoLanSaiDatLaiMatKhau = 0
    WHERE MaTaiKhoan = @MaTaiKhoan;
    INSERT dbo.ThongBao (MaTaiKhoan, Kenh, DiaChiNhan, TieuDe, NoiDung, TrangThai)
    VALUES (@MaTaiKhoan, N'SMS', @DiaChi, N'Khôi phục mật khẩu Yuna',
        CONCAT(N'Mã xác minh khôi phục mật khẩu của bạn là ', @Code, N'. Mã có hiệu lực trong 5 phút.'), N'Chờ gửi');
    SELECT CAST(1 AS BIT) AS PhoneExists;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_DatLaiMatKhauBangMa
    @Email VARCHAR(150), @Phone VARCHAR(20),
    @CodeHash VARCHAR(120), @PasswordHash VARCHAR(255)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @PasswordChanged BIT = 0;
    SET @Email = NULLIF(LTRIM(RTRIM(@Email)), '');
    SET @Phone = NULLIF(LTRIM(RTRIM(@Phone)), '');
    UPDATE t
    SET MatKhau = @PasswordHash, MaDatLaiMatKhau = NULL, HanDatLaiMatKhau = NULL, SoLanSaiDatLaiMatKhau = 0
    FROM dbo.TaiKhoan t
    WHERE t.MaDatLaiMatKhau = @CodeHash AND t.HanDatLaiMatKhau > SYSUTCDATETIME()
      AND t.DangHoatDong = 1 AND t.SoLanSaiDatLaiMatKhau < 5
      AND ((@Email IS NOT NULL AND (t.Email = @Email OR EXISTS
              (SELECT 1 FROM dbo.BenhNhan b WHERE b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0 AND b.Email = @Email)))
        OR (@Phone IS NOT NULL AND (t.SoDienThoai = @Phone OR EXISTS
              (SELECT 1 FROM dbo.BenhNhan b WHERE b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0 AND b.SoDienThoai = @Phone))));
    IF @@ROWCOUNT > 0 SET @PasswordChanged = 1;
    ELSE
        UPDATE t
        SET SoLanSaiDatLaiMatKhau = SoLanSaiDatLaiMatKhau + 1,
            MaDatLaiMatKhau = CASE WHEN SoLanSaiDatLaiMatKhau + 1 >= 5 THEN NULL ELSE MaDatLaiMatKhau END,
            HanDatLaiMatKhau = CASE WHEN SoLanSaiDatLaiMatKhau + 1 >= 5 THEN NULL ELSE HanDatLaiMatKhau END
        FROM dbo.TaiKhoan t
        WHERE t.DangHoatDong = 1 AND t.MaDatLaiMatKhau IS NOT NULL
          AND t.HanDatLaiMatKhau > SYSUTCDATETIME() AND t.SoLanSaiDatLaiMatKhau < 5
          AND ((@Email IS NOT NULL AND (t.Email = @Email OR EXISTS
                  (SELECT 1 FROM dbo.BenhNhan b WHERE b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0 AND b.Email = @Email)))
            OR (@Phone IS NOT NULL AND (t.SoDienThoai = @Phone OR EXISTS
                  (SELECT 1 FROM dbo.BenhNhan b WHERE b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0 AND b.SoDienThoai = @Phone))));
    SELECT @PasswordChanged AS PasswordChanged;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_XacMinhMaDatLaiMatKhau
    @Email VARCHAR(150), @Phone VARCHAR(20), @CodeHash VARCHAR(120)
AS
BEGIN
    SET NOCOUNT ON;
    SET @Email = NULLIF(LTRIM(RTRIM(@Email)), '');
    SET @Phone = LTRIM(RTRIM(@Phone));
    UPDATE t
    SET SoLanSaiDatLaiMatKhau = SoLanSaiDatLaiMatKhau + 1,
        MaDatLaiMatKhau = CASE WHEN SoLanSaiDatLaiMatKhau + 1 >= 5 THEN NULL ELSE MaDatLaiMatKhau END,
        HanDatLaiMatKhau = CASE WHEN SoLanSaiDatLaiMatKhau + 1 >= 5 THEN NULL ELSE HanDatLaiMatKhau END
    FROM dbo.TaiKhoan t
    LEFT JOIN dbo.BenhNhan b ON b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0
    WHERE t.DangHoatDong = 1 AND t.MaDatLaiMatKhau IS NOT NULL
      AND t.HanDatLaiMatKhau > SYSUTCDATETIME() AND t.SoLanSaiDatLaiMatKhau < 5
      AND ((@Email IS NOT NULL AND (t.Email = @Email OR b.Email = @Email))
        OR (@Phone IS NOT NULL AND (t.SoDienThoai = @Phone OR b.SoDienThoai = @Phone)))
      AND t.MaDatLaiMatKhau <> @CodeHash;
    SELECT CAST(CASE WHEN EXISTS
    (
        SELECT 1
        FROM dbo.TaiKhoan t
        LEFT JOIN dbo.BenhNhan b ON b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0
        WHERE t.DangHoatDong = 1
          AND ((@Email IS NOT NULL AND (t.Email = @Email OR b.Email = @Email))
            OR (@Phone IS NOT NULL AND (t.SoDienThoai = @Phone OR b.SoDienThoai = @Phone)))
          AND t.MaDatLaiMatKhau = @CodeHash
          AND t.HanDatLaiMatKhau > SYSUTCDATETIME()
          AND t.SoLanSaiDatLaiMatKhau < 5
    ) THEN 1 ELSE 0 END AS BIT) AS IsValid;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_DatLaiMatKhau
    @TokenHash VARCHAR(120), @PasswordHash VARCHAR(255)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.TaiKhoan SET MatKhau = @PasswordHash, MaDatLaiMatKhau = NULL,
        HanDatLaiMatKhau = NULL, SoLanSaiDatLaiMatKhau = 0
    WHERE MaDatLaiMatKhau = @TokenHash AND HanDatLaiMatKhau > SYSUTCDATETIME()
      AND DangHoatDong = 1 AND SoLanSaiDatLaiMatKhau < 5;
    IF @@ROWCOUNT = 0 THROW 50014, N'Token đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.', 1;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_ThongBao_LayChoGui
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @Picked TABLE (MaThongBao BIGINT, Channel NVARCHAR(20), Recipient NVARCHAR(150), Subject NVARCHAR(250), Body NVARCHAR(2000));
    BEGIN TRANSACTION;
    UPDATE dbo.ThongBao
    SET TrangThai = N'Chờ gửi', DangGuiLuc = NULL
    WHERE TrangThai = N'Đang gửi'
      AND (DangGuiLuc IS NULL OR DangGuiLuc <= DATEADD(MINUTE, -5, SYSUTCDATETIME()));
    ;WITH Pending AS
    (
        SELECT TOP (20) MaThongBao, Kenh, DiaChiNhan, TieuDe, NoiDung, TrangThai, SoLanThu, DangGuiLuc
        FROM dbo.ThongBao WITH (UPDLOCK, READPAST, ROWLOCK)
        WHERE TrangThai = N'Chờ gửi' ORDER BY NgayTao, MaThongBao
    )
    UPDATE Pending SET TrangThai = N'Đang gửi', DangGuiLuc = SYSUTCDATETIME(), SoLanThu = SoLanThu + 1
    OUTPUT inserted.MaThongBao, inserted.Kenh, inserted.DiaChiNhan, inserted.TieuDe, inserted.NoiDung INTO @Picked;
    COMMIT;
    SELECT MaThongBao AS Id, Channel, Recipient, Subject, Body FROM @Picked;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_ThongBao_CapNhatTrangThai @MaThongBao BIGINT, @GuiThanhCong BIT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.ThongBao SET TrangThai = CASE WHEN @GuiThanhCong = 1 THEN N'Đã gửi' WHEN SoLanThu >= 5 THEN N'Thất bại' ELSE N'Chờ gửi' END,
        NgayGui = CASE WHEN @GuiThanhCong = 1 THEN SYSUTCDATETIME() ELSE NgayGui END,
        DangGuiLuc = NULL,
        NoiDung = CASE WHEN @GuiThanhCong = 1 AND MaTaiKhoan IS NOT NULL AND MaLichHen IS NULL THEN N'' ELSE NoiDung END
    WHERE MaThongBao = @MaThongBao AND TrangThai = N'Đang gửi';
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LichHenNhac_DayVaoHangDoi
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @Due TABLE (MaNhac BIGINT PRIMARY KEY);
    BEGIN TRANSACTION;
    ;WITH Due AS
    (
        SELECT TOP (100) n.MaNhac, n.TrangThai FROM dbo.LichHenNhac n WITH (UPDLOCK, READPAST, ROWLOCK)
        WHERE n.TrangThai = N'CHO_GUI' AND n.ThoiGianDuKien <= SYSUTCDATETIME()
          AND EXISTS
          (
              SELECT 1 FROM dbo.LichHen h
              WHERE h.MaLichHen = n.MaLichHen AND h.DaXoa = 0
                AND h.TrangThai NOT IN (N'Đã hủy', N'Đã huỷ', N'Đã hủy bỏ', N'Đã từ chối')
          )
        ORDER BY n.ThoiGianDuKien, n.MaNhac
    )
    UPDATE Due SET TrangThai = N'DA_DAY_HANG_DOI' OUTPUT inserted.MaNhac INTO @Due;
    INSERT dbo.ThongBao (MaTaiKhoan, MaLichHen, Kenh, DiaChiNhan, TieuDe, NoiDung, TrangThai)
    SELECT b.MaTaiKhoan, n.MaLichHen, n.Kenh, n.DiaChiNhan,
           CASE WHEN n.NoiDung LIKE N'Bạn đã đặt lịch khám%' OR n.NoiDung LIKE N'Lịch khám của bạn đã được cập nhật:%'
                THEN N'Xác nhận lịch khám Yuna' ELSE N'Nhắc lịch khám Yuna' END,
           n.NoiDung, N'Chờ gửi'
    FROM @Due d JOIN dbo.LichHenNhac n ON n.MaNhac = d.MaNhac
    JOIN dbo.LichHen h ON h.MaLichHen = n.MaLichHen
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    WHERE h.DaXoa = 0;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_PhanQuyen_DanhSachTaiKhoan
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.MaTaiKhoan AS Id,
           t.MaTaiKhoan AS Code,
           ISNULL(t.TenDangNhap, '') AS Username,
           t.HoTen AS Name,
           ISNULL(t.Email, N'') AS Email,
           ISNULL(t.SoDienThoai, N'') AS Phone,
           t.DangHoatDong AS IsActive,
           ISNULL(v.TenVaiTro, N'Chưa gán vai trò') AS Role,
           ISNULL(nv.ChucDanh, ISNULL(v.TenVaiTro, N'')) AS Position,
           ISNULL(nv.BoPhan, N'') AS Department,
           ISNULL(bn.MaBenhNhan, N'') AS PatientCode
    FROM dbo.TaiKhoan t
    LEFT JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
    LEFT JOIN dbo.NhanVien nv ON nv.MaTaiKhoan = t.MaTaiKhoan
    LEFT JOIN dbo.BenhNhan bn ON bn.MaTaiKhoan = t.MaTaiKhoan AND bn.DaXoa = 0
    ORDER BY t.MaTaiKhoan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_PhanQuyen_ChiTiet
    @MaTaiKhoan NVARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    WITH ChucNang AS
    (
        SELECT MaChucNang FROM (VALUES
            (N'Tổng quan'), (N'Lịch hẹn'), (N'Bệnh nhân'), (N'Khám bệnh'),
            (N'Đơn thuốc'), (N'Kho thuốc'), (N'Hóa đơn'), (N'Báo cáo'),
            (N'Tài khoản & phân quyền'), (N'Nhật ký hệ thống')
        ) AS DanhSach(MaChucNang)
    ), TaiKhoanVaiTro AS
    (
        SELECT v.MaVaiTro, v.TenVaiTro
        FROM dbo.TaiKhoan t
        INNER JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
        WHERE t.MaTaiKhoan = @MaTaiKhoan
    )
    SELECT c.MaChucNang AS Feature,
           ISNULL(q.DuocXem, ISNULL(vq.DuocXem, 0)) AS CanView,
           CASE WHEN tv.TenVaiTro = N'Lễ tân' AND c.MaChucNang = N'Lịch hẹn' THEN CAST(0 AS BIT)
                ELSE ISNULL(q.DuocThem, ISNULL(vq.DuocThem, 0)) END AS CanCreate,
           ISNULL(q.DuocSua, ISNULL(vq.DuocSua, 0)) AS CanEdit,
           ISNULL(q.DuocXoa, ISNULL(vq.DuocXoa, 0)) AS CanDelete
    FROM ChucNang c
    LEFT JOIN dbo.TaiKhoanQuyen q ON q.MaTaiKhoan = @MaTaiKhoan AND q.MaChucNang = c.MaChucNang
    LEFT JOIN TaiKhoanVaiTro tv ON 1 = 1
    LEFT JOIN dbo.VaiTroQuyen vq ON vq.MaVaiTro = tv.MaVaiTro AND vq.MaChucNang = c.MaChucNang
    ORDER BY c.MaChucNang;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_PhanQuyen_CapNhat
    @MaTaiKhoan NVARCHAR(20),
    @MaChucNang NVARCHAR(50),
    @DuocXem BIT,
    @DuocThem BIT,
    @DuocSua BIT,
    @DuocXoa BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE MaTaiKhoan = @MaTaiKhoan)
        THROW 51001, N'Tài khoản không tồn tại.', 1;

    IF @MaChucNang = N'Lịch hẹn'
       AND EXISTS
       (
           SELECT 1 FROM dbo.TaiKhoan t
           INNER JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
           WHERE t.MaTaiKhoan = @MaTaiKhoan AND v.TenVaiTro = N'Lễ tân'
       )
        SET @DuocThem = 0;

    UPDATE dbo.TaiKhoanQuyen
    SET DuocXem = @DuocXem, DuocThem = @DuocThem, DuocSua = @DuocSua,
        DuocXoa = @DuocXoa, NgayCapNhat = SYSUTCDATETIME()
    WHERE MaTaiKhoan = @MaTaiKhoan AND MaChucNang = @MaChucNang;

    IF @@ROWCOUNT = 0
        INSERT dbo.TaiKhoanQuyen (MaTaiKhoan, MaChucNang, DuocXem, DuocThem, DuocSua, DuocXoa)
        VALUES (@MaTaiKhoan, @MaChucNang, @DuocXem, @DuocThem, @DuocSua, @DuocXoa);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_QuanTri_TaiKhoan_CapNhatTrangThai
    @MaTaiKhoan NVARCHAR(20),
    @DangHoatDong BIT,
    @NguoiThucHien NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC sys.sp_getapplock @Resource=N'QuanTri:TaiKhoan:TrangThai', @LockMode='Exclusive',
             @LockOwner='Transaction', @LockTimeout=10000;

        IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan WITH (UPDLOCK, HOLDLOCK) WHERE MaTaiKhoan=@MaTaiKhoan)
            THROW 51002, N'Tài khoản không tồn tại.', 1;

        IF @DangHoatDong=0 AND EXISTS
        (
            SELECT 1 FROM dbo.TaiKhoan target
            JOIN dbo.VaiTro role ON role.MaVaiTro=target.MaVaiTro AND role.TenVaiTro=N'Admin'
            WHERE target.MaTaiKhoan=@MaTaiKhoan AND target.DangHoatDong=1
              AND (SELECT COUNT_BIG(*) FROM dbo.TaiKhoan adminAccount WITH (UPDLOCK, HOLDLOCK)
                   JOIN dbo.VaiTro adminRole ON adminRole.MaVaiTro=adminAccount.MaVaiTro
                   WHERE adminRole.TenVaiTro=N'Admin' AND adminAccount.DangHoatDong=1) <= 1
        )
            THROW 51003, N'Không thể vô hiệu hóa quản trị viên Admin đang hoạt động cuối cùng.', 1;

        UPDATE dbo.TaiKhoan SET DangHoatDong=@DangHoatDong WHERE MaTaiKhoan=@MaTaiKhoan;
        INSERT dbo.AuditLog(NguoiThucHien,HanhDong,DoiTuong,MaBanGhi)
        VALUES(@NguoiThucHien, CASE WHEN @DangHoatDong=1 THEN N'Kích hoạt' ELSE N'Vô hiệu hóa' END,
               N'Tài khoản', @MaTaiKhoan);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LanKham_DanhSach
    @TuKhoa NVARCHAR(150) = NULL,
    @TrangThai NVARCHAR(40) = NULL,
    @MaBenhNhan NVARCHAR(30) = NULL,
    @BacSi NVARCHAR(150) = NULL,
    @Trang INT = NULL,
    @KichThuocTrang INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF (@Trang IS NULL AND @KichThuocTrang IS NOT NULL)
       OR (@Trang IS NOT NULL AND @KichThuocTrang IS NULL)
       OR (@Trang IS NOT NULL AND (@Trang < 1 OR @KichThuocTrang < 1 OR @KichThuocTrang > 100))
        THROW 50120, N'Trang lượt khám không hợp lệ.', 1;
    DECLARE @BoQua BIGINT = CASE WHEN @Trang IS NULL THEN 0 ELSE CONVERT(BIGINT, @Trang - 1) * @KichThuocTrang END;
    DECLARE @Lay INT = CASE WHEN @Trang IS NULL THEN 2147483647 ELSE @KichThuocTrang + 1 END;
    SELECT k.MaLanKham AS Id,
           k.MaLanKham AS Code,
           b.MaBenhNhan AS PatientCode,
           b.HoTen AS PatientName,
           k.MaLichHen AS AppointmentId,
           k.NgayKham AS ExaminedAt,
           k.BacSi AS Doctor,
           ISNULL(k.TrieuChung, N'') AS Symptoms,
           ISNULL(k.ChanDoan, N'') AS Diagnosis,
           ISNULL(k.HuyetAp, N'') AS BloodPressure,
           k.Mach AS Pulse,
           k.NhietDo AS Temperature,
           ISNULL(k.LoiDan, N'') AS Advice,
           ISNULL(b.TienSu, N'') AS History,
           ISNULL(b.DiUng, N'') AS Allergy,
           ISNULL(b.DiUngMucDo, N'') AS AllergySeverity,
           k.NhipTho AS RespiratoryRate,
           k.ChieuCaoCm AS HeightCm,
           k.CanNangKg AS WeightKg,
           ISNULL(k.MaICD10, N'') AS Icd10Code,
           ISNULL(k.TrangThai, N'Đang khám') AS Status
    FROM dbo.LanKham k
    INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan = k.MaBenhNhan
    WHERE k.DaXoa = 0
      AND (@TrangThai IS NULL OR @TrangThai = N'' OR k.TrangThai = @TrangThai)
      AND (@MaBenhNhan IS NULL OR k.MaBenhNhan = @MaBenhNhan)
      AND (@BacSi IS NULL OR @BacSi = N'' OR k.BacSi = @BacSi OR k.BacSi = N'BS. ' + @BacSi)
      AND (@TuKhoa IS NULL OR @TuKhoa = N'' OR b.HoTen LIKE N'%' + @TuKhoa + N'%'
           OR b.MaBenhNhan LIKE N'%' + @TuKhoa + N'%'
           OR k.BacSi LIKE N'%' + @TuKhoa + N'%'
           OR k.ChanDoan LIKE N'%' + @TuKhoa + N'%')
    ORDER BY k.NgayKham DESC, k.MaLanKham DESC
    OFFSET @BoQua ROWS FETCH NEXT @Lay ROWS ONLY
    OPTION (RECOMPILE);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_DanhSachTheoBenhNhan
    @MaBenhNhan NVARCHAR(30),
    @Trang INT = NULL,
    @KichThuocTrang INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF (@Trang IS NULL AND @KichThuocTrang IS NOT NULL)
       OR (@Trang IS NOT NULL AND @KichThuocTrang IS NULL)
       OR (@Trang IS NOT NULL AND (@Trang < 1 OR @KichThuocTrang < 1 OR @KichThuocTrang > 100))
        THROW 50120, N'Trang đơn thuốc không hợp lệ.', 1;
    DECLARE @BoQua BIGINT = CASE WHEN @Trang IS NULL THEN 0 ELSE CONVERT(BIGINT, @Trang - 1) * @KichThuocTrang END;
    DECLARE @Lay INT = CASE WHEN @Trang IS NULL THEN 2147483647 ELSE @KichThuocTrang + 1 END;
    SELECT d.MaDonThuoc AS Id, d.MaDonThuoc AS Code, b.HoTen AS PatientName,
           d.NgayKe AS PrescribedAt, d.BacSi AS Doctor,
           ISNULL(d.ChanDoan, N'') AS Diagnosis, ISNULL(d.LoiDan, N'') AS Instructions,
           CASE WHEN d.TrangThai=N'Đã cấp phát' THEN d.TrangThai
                WHEN EXISTS
                (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán')
                THEN N'Đã thanh toán'
                WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0)
                THEN N'Đã lập hóa đơn' ELSE d.TrangThai END AS Status,
           d.MaBenhNhan AS PatientId, d.MaLanKham AS EncounterId, b.MaBenhNhan AS PatientCode,
           b.NgaySinh AS PatientDateOfBirth, b.GioiTinh AS PatientGender, b.SoDienThoai AS PatientPhone
    FROM dbo.DonThuoc d JOIN dbo.BenhNhan b ON b.MaBenhNhan = d.MaBenhNhan
    WHERE d.DaXoa = 0 AND d.MaBenhNhan = @MaBenhNhan
    ORDER BY d.NgayKe DESC, d.MaDonThuoc DESC
    OFFSET @BoQua ROWS FETCH NEXT @Lay ROWS ONLY;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_DanhSachTheoBenhNhan
    @MaBenhNhan NVARCHAR(30),
    @Trang INT = NULL,
    @KichThuocTrang INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF (@Trang IS NULL AND @KichThuocTrang IS NOT NULL)
       OR (@Trang IS NOT NULL AND @KichThuocTrang IS NULL)
       OR (@Trang IS NOT NULL AND (@Trang < 1 OR @KichThuocTrang < 1 OR @KichThuocTrang > 100))
        THROW 50120, N'Trang hóa đơn không hợp lệ.', 1;
    DECLARE @BoQua BIGINT = CASE WHEN @Trang IS NULL THEN 0 ELSE CONVERT(BIGINT, @Trang - 1) * @KichThuocTrang END;
    DECLARE @Lay INT = CASE WHEN @Trang IS NULL THEN 2147483647 ELSE @KichThuocTrang + 1 END;
    SELECT h.MaHoaDon AS Id, h.MaHoaDon AS Code, b.HoTen AS PatientName,
           h.NgayLap AS CreatedAt, h.TongTien AS Total, h.TrangThai AS Status,
           h.MaBenhNhan AS PatientId, b.MaBenhNhan AS PatientCode, h.MaLanKham AS EncounterId,
           k.MaLanKham AS EncounterCode, h.TienKham AS ExaminationFee, h.TienThuoc AS MedicineFee,
           h.TienDichVu AS ServiceFee, h.TienGiam AS DiscountAmount,
           ISNULL(h.PhuongThucThanhToan, N'Chưa xác định') AS PaymentMethod,
           ISNULL(k.ChanDoan, N'') AS Diagnosis
    FROM dbo.HoaDon h JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
    WHERE h.DaXoa = 0 AND h.MaBenhNhan = @MaBenhNhan
    ORDER BY h.NgayLap DESC, h.MaHoaDon DESC
    OFFSET @BoQua ROWS FETCH NEXT @Lay ROWS ONLY;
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
           ISNULL(b.TienSu, N'') AS History,
           ISNULL(b.DiUng, N'') AS Allergy,
           ISNULL(b.DiUngMucDo, N'') AS AllergySeverity,
           k.NhipTho AS RespiratoryRate,
           k.ChieuCaoCm AS HeightCm,
           k.CanNangKg AS WeightKg,
           ISNULL(k.MaICD10, N'') AS Icd10Code,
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
           ISNULL(Cccd,'') AS GovernmentId,
           ISNULL(LienHeKhanCapHoTen,N'') AS EmergencyContactName,
           ISNULL(LienHeKhanCapSoDienThoai,'') AS EmergencyContactPhone,
           ISNULL(DiUngMucDo,N'') AS AllergySeverity,
           NguoiThayDoi AS ChangedBy,
           ThoiGian AS ChangedAt
    FROM dbo.BenhNhanLichSu
    WHERE MaBenhNhan = @MaBenhNhan
    ORDER BY ThoiGian DESC, MaLichSu DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_CanLamSang_DanhSachTheoBenhNhan
    @MaBenhNhan NVARCHAR(30),
    @MaLanKham NVARCHAR(30) = NULL,
    @Trang INT = NULL,
    @KichThuocTrang INT = NULL,
    @IncludeResultFile BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    IF (@Trang IS NULL AND @KichThuocTrang IS NOT NULL)
       OR (@Trang IS NOT NULL AND @KichThuocTrang IS NULL)
       OR (@Trang IS NOT NULL AND (@Trang < 1 OR @KichThuocTrang < 1 OR @KichThuocTrang > 100))
        THROW 50120, N'Trang cận lâm sàng không hợp lệ.', 1;
    DECLARE @BoQua BIGINT = CASE WHEN @Trang IS NULL THEN 0 ELSE CONVERT(BIGINT, @Trang - 1) * @KichThuocTrang END;
    DECLARE @Lay INT = CASE WHEN @Trang IS NULL THEN 2147483647 ELSE @KichThuocTrang + 1 END;
    SELECT c.MaCanLamSang AS Id,
           c.MaLanKham AS EncounterId,
           c.MaBenhNhan AS PatientId,
           c.LoaiXetNghiem AS Type,
           ISNULL(c.ChiDinh, N'') AS [Order],
           ISNULL(c.KetQua, N'') AS Result,
           ISNULL(c.DonVi, N'') AS Unit,
           c.TrangThai AS Status,
           c.NgayChiDinh AS OrderedAt,
           c.NgayThucHien AS PerformedAt,
           ISNULL(c.NguoiThucHien, N'') AS PerformedBy,
           CASE WHEN @IncludeResultFile = 1 THEN ISNULL(c.TepKetQua, N'') ELSE N'' END AS ResultFile
    FROM dbo.CanLamSang c
    INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan = c.MaBenhNhan
    WHERE c.MaBenhNhan = @MaBenhNhan
      AND c.DaXoa = 0
      AND b.DaXoa = 0
      AND (@MaLanKham IS NULL OR @MaLanKham = N'' OR c.MaLanKham = @MaLanKham)
    ORDER BY c.NgayChiDinh DESC, c.MaCanLamSang DESC
    OFFSET @BoQua ROWS FETCH NEXT @Lay ROWS ONLY;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_CanLamSang_TaoChiDinh
    @MaBenhNhan NVARCHAR(30),
    @MaLanKham NVARCHAR(30),
    @LoaiXetNghiem NVARCHAR(150),
    @ChiDinh NVARCHAR(500) = NULL,
    @Gia DECIMAL(18, 2) = 0,
    @BacSi NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS
    (
        SELECT 1 FROM dbo.LanKham
        WHERE MaLanKham = @MaLanKham AND MaBenhNhan = @MaBenhNhan AND DaXoa = 0
    )
        THROW 50001, N'Lượt khám không tồn tại hoặc không thuộc bệnh nhân đã chọn.', 1;

    INSERT dbo.CanLamSang
        (MaLanKham, MaBenhNhan, LoaiXetNghiem, ChiDinh, Gia, TrangThai, NguoiThucHien)
    VALUES
        (@MaLanKham, @MaBenhNhan, @LoaiXetNghiem, @ChiDinh, @Gia, N'Chờ thực hiện', @BacSi);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_CanLamSang_CapNhatKetQua
    @MaCanLamSang NVARCHAR(30),@MaBenhNhan NVARCHAR(30),@MaLanKham NVARCHAR(30),
    @KetQua NVARCHAR(MAX),@DonVi NVARCHAR(50)=NULL,@TepKetQua NVARCHAR(500)=NULL,
    @NguoiThucHien NVARCHAR(150),@BacSi NVARCHAR(150)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NULLIF(LTRIM(RTRIM(@KetQua)),N'') IS NULL
        THROW 50131,N'Kết quả xét nghiệm không được để trống.',1;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @TrangThai NVARCHAR(40);
        SELECT @TrangThai=c.TrangThai
        FROM dbo.CanLamSang c WITH(UPDLOCK,HOLDLOCK)
        JOIN dbo.LanKham k ON k.MaLanKham=c.MaLanKham AND k.DaXoa=0
        WHERE c.MaCanLamSang=@MaCanLamSang AND c.MaBenhNhan=@MaBenhNhan
          AND c.MaLanKham=@MaLanKham AND c.DaXoa=0
          AND (@BacSi IS NULL OR k.BacSi=@BacSi);
        IF @TrangThai IS NULL THROW 50001,N'Không tìm thấy chỉ định thuộc lượt khám.',1;
        IF @TrangThai NOT IN (N'Chờ thực hiện',N'Đang thực hiện')
            THROW 50102,N'Chỉ định đã có kết quả hoặc không còn được xử lý.',1;
        UPDATE dbo.CanLamSang
        SET KetQua=@KetQua,DonVi=NULLIF(LTRIM(RTRIM(@DonVi)),N''),
            TepKetQua=NULLIF(LTRIM(RTRIM(@TepKetQua)),N''),
            TrangThai=N'Đã có kết quả',NgayThucHien=SYSUTCDATETIME(),
            NguoiThucHien=@NguoiThucHien
        WHERE MaCanLamSang=@MaCanLamSang AND DaXoa=0;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_AuditLog_DanhSach
    @TuKhoa NVARCHAR(150) = NULL,
    @HanhDong NVARCHAR(50) = NULL,
    @TuNgay DATETIME2 = NULL,
    @DenNgay DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (500)
           a.MaAudit AS Id,
           a.NguoiThucHien AS Actor,
           a.HanhDong AS Action,
           a.DoiTuong AS ObjectName,
           ISNULL(a.MaBanGhi, N'') AS RecordCode,
           ISNULL(a.GiaTriCu,N'') AS OldValue,
           ISNULL(a.GiaTriMoi,N'') AS NewValue,
           ISNULL(a.DiaChiIP,'') AS IpAddress,
           ISNULL(a.ThietBi,N'') AS Device,
           a.ThoiGian AS CreatedAt
    FROM dbo.AuditLog a
    WHERE (@HanhDong IS NULL OR @HanhDong = N'' OR a.HanhDong = @HanhDong)
      AND (@TuNgay IS NULL OR a.ThoiGian >= @TuNgay)
      AND (@DenNgay IS NULL OR a.ThoiGian < @DenNgay)
      AND (@TuKhoa IS NULL OR @TuKhoa = N'' OR a.NguoiThucHien LIKE N'%' + @TuKhoa + N'%'
           OR a.DoiTuong LIKE N'%' + @TuKhoa + N'%'
           OR a.MaBanGhi LIKE N'%' + @TuKhoa + N'%')
    ORDER BY a.ThoiGian DESC, a.MaAudit DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_AuditLog_Ghi
    @NguoiThucHien NVARCHAR(150), @HanhDong NVARCHAR(50), @DoiTuong NVARCHAR(150), @MaBanGhi NVARCHAR(50) = NULL,
    @GiaTriCu NVARCHAR(MAX)=NULL,@GiaTriMoi NVARCHAR(MAX)=NULL,@DiaChiIP VARCHAR(45)=NULL,@ThietBi NVARCHAR(512)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.AuditLog (NguoiThucHien,HanhDong,DoiTuong,MaBanGhi,GiaTriCu,GiaTriMoi,DiaChiIP,ThietBi,ThoiGian)
    VALUES (@NguoiThucHien,@HanhDong,@DoiTuong,@MaBanGhi,@GiaTriCu,@GiaTriMoi,@DiaChiIP,@ThietBi,SYSUTCDATETIME());
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_BenhNhan_Them
    @HoTen NVARCHAR(150), @NgaySinh DATE = NULL, @GioiTinh NVARCHAR(20) = NULL,
    @SoDienThoai VARCHAR(20) = NULL, @Email VARCHAR(150) = NULL, @DiaChi NVARCHAR(300) = NULL,
    @TienSu NVARCHAR(1000) = NULL, @DiUng NVARCHAR(1000) = NULL,
    @Cccd VARCHAR(20)=NULL,@LienHeKhanCapHoTen NVARCHAR(150)=NULL,
    @LienHeKhanCapSoDienThoai VARCHAR(20)=NULL,@DiUngMucDo NVARCHAR(30)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.BenhNhan(HoTen,NgaySinh,GioiTinh,SoDienThoai,Email,DiaChi,TienSu,DiUng,Cccd,
                        LienHeKhanCapHoTen,LienHeKhanCapSoDienThoai,DiUngMucDo)
    VALUES(@HoTen,@NgaySinh,@GioiTinh,@SoDienThoai,@Email,@DiaChi,@TienSu,@DiUng,NULLIF(LTRIM(RTRIM(@Cccd)),''),
           @LienHeKhanCapHoTen,NULLIF(LTRIM(RTRIM(@LienHeKhanCapSoDienThoai)),''),@DiUngMucDo);
    SELECT TOP 1 MaBenhNhan FROM dbo.BenhNhan ORDER BY NgayTao DESC, MaBenhNhan DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_BenhNhan_Sua
    @MaBenhNhan NVARCHAR(30), @HoTen NVARCHAR(150), @NgaySinh DATE = NULL, @GioiTinh NVARCHAR(20) = NULL,
    @SoDienThoai VARCHAR(20) = NULL, @Email VARCHAR(150) = NULL, @DiaChi NVARCHAR(300) = NULL,
    @TienSu NVARCHAR(1000) = NULL, @DiUng NVARCHAR(1000) = NULL,
    @Cccd VARCHAR(20)=NULL,@LienHeKhanCapHoTen NVARCHAR(150)=NULL,
    @LienHeKhanCapSoDienThoai VARCHAR(20)=NULL,@DiUngMucDo NVARCHAR(30)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.BenhNhan SET HoTen=@HoTen,NgaySinh=@NgaySinh,GioiTinh=@GioiTinh,SoDienThoai=@SoDienThoai,
      Email=@Email,DiaChi=@DiaChi,TienSu=@TienSu,DiUng=@DiUng,Cccd=NULLIF(LTRIM(RTRIM(@Cccd)),''),
      LienHeKhanCapHoTen=@LienHeKhanCapHoTen,
      LienHeKhanCapSoDienThoai=NULLIF(LTRIM(RTRIM(@LienHeKhanCapSoDienThoai)),''),DiUngMucDo=@DiUngMucDo
    WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0;
    IF @@ROWCOUNT=0 THROW 50001, N'Không tìm thấy bệnh nhân.', 1;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_BenhNhan_Xoa @MaBenhNhan NVARCHAR(30) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        IF NOT EXISTS (SELECT 1 FROM dbo.BenhNhan WHERE MaBenhNhan=@MaBenhNhan)
            THROW 50001,N'Không tìm thấy bệnh nhân.',1;
        UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
        WHERE MaLichHen IN (SELECT MaLichHen FROM dbo.LichHen WHERE MaBenhNhan=@MaBenhNhan)
          AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');
        UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
        WHERE MaLichHen IN (SELECT MaLichHen FROM dbo.LichHen WHERE MaBenhNhan=@MaBenhNhan)
          AND TrangThai=N'Chờ gửi';
        UPDATE dbo.LichHen SET DaXoa=1,TrangThai=N'Đã hủy'
        WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0
          AND ThoiGianHen>SYSUTCDATETIME()
          AND TrangThai NOT IN (N'Hoàn thành',N'Đã hoàn thành');
        UPDATE dbo.BenhNhan SET DaXoa=1 WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0;
        IF @@ROWCOUNT=0 THROW 50001,N'Không tìm thấy bệnh nhân.',1;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Thuoc_Them
    @TenThuoc NVARCHAR(200), @HoatChat NVARCHAR(200)=NULL, @HamLuong NVARCHAR(100)=NULL, @DonViTinh NVARCHAR(40),
    @SoLuongTon INT=0, @HanSuDung DATE=NULL, @DonGia DECIMAL(18,2)=0, @DangHoatDong BIT=1
AS
BEGIN
    SET NOCOUNT ON;
    IF @SoLuongTon<>0
        THROW 50120,N'[50120] Thêm thuốc vào danh mục với tồn kho bằng 0; nhập tồn qua giao dịch theo lô.',1;

    DECLARE @MaThuoc NVARCHAR(30);
    SELECT TOP (1) @MaThuoc = MaThuoc
    FROM dbo.Thuoc
    WHERE DangHoatDong = 1
      AND LOWER(LTRIM(RTRIM(TenThuoc))) = LOWER(LTRIM(RTRIM(@TenThuoc)))
      AND LOWER(LTRIM(RTRIM(ISNULL(HoatChat, N'')))) = LOWER(LTRIM(RTRIM(ISNULL(@HoatChat, N''))))
      AND LOWER(LTRIM(RTRIM(ISNULL(HamLuong, N'')))) = LOWER(LTRIM(RTRIM(ISNULL(@HamLuong, N''))))
      AND LOWER(LTRIM(RTRIM(DonViTinh))) = LOWER(LTRIM(RTRIM(@DonViTinh)))
      AND ISNULL(HanSuDung, CONVERT(date, '9999-12-31')) = ISNULL(@HanSuDung, CONVERT(date, '9999-12-31'))
      AND DonGia = @DonGia
    ORDER BY MaThuoc;

    IF @MaThuoc IS NOT NULL
    BEGIN
        UPDATE dbo.Thuoc
        SET SoLuongTon = SoLuongTon + @SoLuongTon
        WHERE MaThuoc = @MaThuoc;
    END
    ELSE
    BEGIN
        DECLARE @Inserted TABLE (MaThuoc NVARCHAR(30));
        INSERT dbo.Thuoc(TenThuoc,HoatChat,HamLuong,DonViTinh,SoLuongTon,HanSuDung,DonGia,DangHoatDong)
        OUTPUT inserted.MaThuoc INTO @Inserted(MaThuoc)
        VALUES(@TenThuoc,@HoatChat,@HamLuong,@DonViTinh,@SoLuongTon,@HanSuDung,@DonGia,@DangHoatDong);
        SELECT @MaThuoc = MaThuoc FROM @Inserted;
    END;

    SELECT @MaThuoc AS MaThuoc;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_Thuoc_Sua
    @MaThuoc NVARCHAR(30), @TenThuoc NVARCHAR(200), @HoatChat NVARCHAR(200)=NULL,
    @HamLuong NVARCHAR(100)=NULL, @DonViTinh NVARCHAR(40), @SoLuongTon INT,
    @HanSuDung DATE=NULL, @DonGia DECIMAL(18,2), @DangHoatDong BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @TonHienTai INT;
    SELECT @TonHienTai=SoLuongTon FROM dbo.Thuoc WITH(UPDLOCK,HOLDLOCK) WHERE MaThuoc=@MaThuoc;
    IF @TonHienTai IS NULL THROW 50001,N'Không tìm thấy thuốc.',1;
    IF @SoLuongTon<>@TonHienTai THROW 50120,N'[50120] Không sửa tồn kho trực tiếp; hãy ghi nhận giao dịch nhập/xuất.',1;
    UPDATE dbo.Thuoc
    SET TenThuoc=@TenThuoc,HoatChat=@HoatChat,HamLuong=@HamLuong,DonViTinh=@DonViTinh,
        HanSuDung=@HanSuDung,DonGia=@DonGia,DangHoatDong=@DangHoatDong
    WHERE MaThuoc=@MaThuoc;
    COMMIT;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_Thuoc_Xoa @MaThuoc NVARCHAR(30) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    UPDATE dbo.Thuoc SET DangHoatDong=0 WHERE MaThuoc=@MaThuoc AND DangHoatDong=1;
    IF @@ROWCOUNT=0
    BEGIN
        IF NOT EXISTS(SELECT 1 FROM dbo.Thuoc WHERE MaThuoc=@MaThuoc)
            THROW 50001,N'Không tìm thấy thuốc.',1;
    END;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_KhoGiaoDich_Them
    @MaThuoc NVARCHAR(30),
    @LoaiGiaoDich NVARCHAR(20),
    @SoLuong INT,
    @LyDo NVARCHAR(300),
    @NguoiThucHien NVARCHAR(150),
    @SoLo NVARCHAR(60)=NULL,
    @HanSuDung DATE=NULL,
    @DonGiaNhap DECIMAL(18,2)=0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF @LoaiGiaoDich IS NULL OR @SoLuong IS NULL
       OR @LoaiGiaoDich NOT IN (N'NHAP',N'XUAT',N'DIEU_CHINH') OR @SoLuong=0
        THROW 50120, N'[50120] Loại giao dịch hoặc số lượng không hợp lệ.', 1;
    IF (@LoaiGiaoDich IN (N'NHAP',N'XUAT') AND @SoLuong<0)
       OR (@LoaiGiaoDich IN (N'NHAP',N'DIEU_CHINH') AND
           (NULLIF(LTRIM(RTRIM(@SoLo)),N'') IS NULL OR @HanSuDung IS NULL))
       OR @DonGiaNhap<0
        THROW 50120,N'[50120] Giao dịch hoặc thông tin lô không hợp lệ.',1;

    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @TonTruoc INT,@TonSau INT,@MaLo BIGINT,@TonLo INT,@SoLuongThayDoi INT;
        SELECT @TonTruoc = SoLuongTon
        FROM dbo.Thuoc WITH (UPDLOCK, HOLDLOCK)
        WHERE MaThuoc = @MaThuoc AND DangHoatDong = 1;
        IF @TonTruoc IS NULL THROW 50001, N'Không tìm thấy thuốc đang hoạt động.', 1;

        IF @LoaiGiaoDich=N'NHAP' OR (@LoaiGiaoDich=N'DIEU_CHINH' AND @SoLuong>0)
        BEGIN
            IF @HanSuDung<CONVERT(DATE,SYSUTCDATETIME())
                THROW 50120,N'[50120] Không thể nhập lô thuốc đã hết hạn.',1;
            SELECT @MaLo=MaLo,@TonLo=SoLuongTon
            FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK)
            WHERE MaThuoc=@MaThuoc AND SoLo=@SoLo AND HanSuDung=@HanSuDung;
            IF @MaLo IS NULL
            BEGIN
                IF EXISTS(SELECT 1 FROM dbo.ThuocLo WHERE MaThuoc=@MaThuoc AND SoLo=@SoLo)
                    THROW 50120,N'[50120] Số lô đã tồn tại với hạn sử dụng khác.',1;
                INSERT dbo.ThuocLo(MaThuoc,SoLo,HanSuDung,SoLuongTon,DonGiaNhap)
                VALUES(@MaThuoc,@SoLo,@HanSuDung,0,@DonGiaNhap);
                SET @MaLo=SCOPE_IDENTITY();
                SET @TonLo=0;
            END;
            UPDATE dbo.ThuocLo
            SET DonGiaNhap=CASE WHEN @TonLo+ABS(@SoLuong)=0 THEN @DonGiaNhap
                                ELSE ((@TonLo*DonGiaNhap)+(ABS(@SoLuong)*@DonGiaNhap))/(@TonLo+ABS(@SoLuong)) END,
                SoLuongTon=SoLuongTon+ABS(@SoLuong)
            WHERE MaLo=@MaLo;
            SET @TonSau=@TonTruoc+ABS(@SoLuong);
            UPDATE dbo.Thuoc SET SoLuongTon=@TonSau WHERE MaThuoc=@MaThuoc;
            INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien)
            VALUES(@MaThuoc,@MaLo,@LoaiGiaoDich,ABS(@SoLuong),@TonTruoc,@TonSau,
                   NULLIF(LTRIM(RTRIM(@LyDo)),N''),@NguoiThucHien);
        END
        ELSE IF @LoaiGiaoDich=N'DIEU_CHINH'
        BEGIN
            SET @SoLuongThayDoi=ABS(@SoLuong);
            SELECT @MaLo=MaLo,@TonLo=SoLuongTon
            FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK)
            WHERE MaThuoc=@MaThuoc AND SoLo=@SoLo AND HanSuDung=@HanSuDung;
            IF @MaLo IS NULL THROW 50120,N'[50120] Không tìm thấy lô cần giảm tồn.',1;
            IF @TonLo<@SoLuongThayDoi OR @TonTruoc<@SoLuongThayDoi
                THROW 50105,N'[50105] Tồn lô không đủ để điều chỉnh giảm.',1;
            UPDATE dbo.ThuocLo SET SoLuongTon=SoLuongTon-@SoLuongThayDoi WHERE MaLo=@MaLo;
            SET @TonSau=@TonTruoc-@SoLuongThayDoi;
            UPDATE dbo.Thuoc SET SoLuongTon=@TonSau WHERE MaThuoc=@MaThuoc;
            INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien)
            VALUES(@MaThuoc,@MaLo,N'DIEU_CHINH',@SoLuongThayDoi,@TonTruoc,@TonSau,
                   NULLIF(LTRIM(RTRIM(@LyDo)),N''),@NguoiThucHien);
        END
        ELSE
        BEGIN
            IF @TonTruoc<@SoLuong
                THROW 50105,N'[50105] Tồn kho không đủ để xuất số lượng yêu cầu.',1;
            IF (SELECT COALESCE(SUM(SoLuongTon),0) FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK)
                WHERE MaThuoc=@MaThuoc AND SoLuongTon>0
                  AND (HanSuDung IS NULL OR HanSuDung>=CONVERT(DATE,SYSUTCDATETIME())))<@SoLuong
                THROW 50105,N'[50105] Tồn các lô còn hạn không đủ để xuất.',1;

            DECLARE stock_cursor CURSOR LOCAL FAST_FORWARD FOR
                SELECT MaLo,SoLuongTon FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK)
                WHERE MaThuoc=@MaThuoc AND SoLuongTon>0
                  AND (HanSuDung IS NULL OR HanSuDung>=CONVERT(DATE,SYSUTCDATETIME()))
                ORDER BY CASE WHEN HanSuDung IS NULL THEN 1 ELSE 0 END,HanSuDung,MaLo;
            OPEN stock_cursor;
            FETCH NEXT FROM stock_cursor INTO @MaLo,@TonLo;
            SET @SoLuongThayDoi=@SoLuong;
            WHILE @@FETCH_STATUS=0 AND @SoLuongThayDoi>0
            BEGIN
                DECLARE @LayTuLo INT=IIF(@TonLo<@SoLuongThayDoi,@TonLo,@SoLuongThayDoi);
                SET @TonSau=@TonTruoc-@LayTuLo;
                UPDATE dbo.ThuocLo SET SoLuongTon=SoLuongTon-@LayTuLo WHERE MaLo=@MaLo;
                UPDATE dbo.Thuoc SET SoLuongTon=@TonSau WHERE MaThuoc=@MaThuoc;
                INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien)
                VALUES(@MaThuoc,@MaLo,N'XUAT',@LayTuLo,@TonTruoc,@TonSau,
                       NULLIF(LTRIM(RTRIM(@LyDo)),N''),@NguoiThucHien);
                SET @TonTruoc=@TonSau;
                SET @SoLuongThayDoi-=@LayTuLo;
                FETCH NEXT FROM stock_cursor INTO @MaLo,@TonLo;
            END;
            CLOSE stock_cursor;
            DEALLOCATE stock_cursor;
        END;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF CURSOR_STATUS('local','stock_cursor')>=0 CLOSE stock_cursor;
        IF CURSOR_STATUS('local','stock_cursor')>-3 DEALLOCATE stock_cursor;
        IF XACT_STATE() <> 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LichHen_ChonBacSi
    @MaLichHen NVARCHAR(30)=NULL,
    @BacSiBiLoai NVARCHAR(150)=NULL,
    @ChuyenKhoa NVARCHAR(150)=NULL,
    @ThoiGianHen DATETIME2,
    @BacSiDuocChon NVARCHAR(150) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    /* Choose the least-loaded active doctor with no overlapping appointment and room under 12 bookings/day. */
    DECLARE @NgayBatDau DATETIME2=CONVERT(DATETIME2,CONVERT(DATE,@ThoiGianHen));
    DECLARE @NgayKetThuc DATETIME2=DATEADD(DAY,1,@NgayBatDau);
    DECLARE @BacSiBiLoaiChuan NVARCHAR(150)=NULLIF(LTRIM(RTRIM(@BacSiBiLoai)),N'');
    IF LEFT(@BacSiBiLoaiChuan,4)=N'BS. '
        SET @BacSiBiLoaiChuan=SUBSTRING(@BacSiBiLoaiChuan,5,150);
    SET @BacSiDuocChon=NULL;

    SELECT TOP (1) @BacSiDuocChon=CONCAT(N'BS. ',t.HoTen)
    FROM dbo.TaiKhoan t
    JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro AND v.TenVaiTro=N'Bác sĩ'
    LEFT JOIN dbo.NhanVien nv ON nv.MaTaiKhoan=t.MaTaiKhoan
    OUTER APPLY
    (
        SELECT COUNT_BIG(*) AS SoLichTrongNgay
        FROM dbo.LichHen h
        WHERE h.DaXoa=0
          AND (h.BacSi=t.HoTen OR h.BacSi=CONCAT(N'BS. ',t.HoTen))
          AND h.ThoiGianHen>=@NgayBatDau AND h.ThoiGianHen<@NgayKetThuc
          AND h.TrangThai NOT IN (N'Đã hủy',N'Đã huỷ',N'Đã hủy bỏ')
          AND (@MaLichHen IS NULL OR h.MaLichHen<>@MaLichHen)
    ) workload
    WHERE t.DangHoatDong=1 AND COALESCE(nv.DangLamViec,1)=1
      AND workload.SoLichTrongNgay<12
      AND (@BacSiBiLoaiChuan IS NULL OR t.HoTen<>@BacSiBiLoaiChuan)
      AND (@MaLichHen IS NULL OR NOT EXISTS
          (SELECT 1 FROM dbo.LichHenTuChoi r
           WHERE r.MaLichHen=@MaLichHen
             AND r.BacSi IN (t.HoTen,CONCAT(N'BS. ',t.HoTen))))
      AND NOT EXISTS
      (
          SELECT 1 FROM dbo.LichHen h
          WHERE h.DaXoa=0
            AND (h.BacSi=t.HoTen OR h.BacSi=CONCAT(N'BS. ',t.HoTen))
            AND h.TrangThai NOT IN (N'Đã hủy',N'Đã huỷ',N'Đã hủy bỏ')
            AND (@MaLichHen IS NULL OR h.MaLichHen<>@MaLichHen)
            AND @ThoiGianHen<DATEADD(MINUTE,30,h.ThoiGianHen)
            AND DATEADD(MINUTE,30,@ThoiGianHen)>h.ThoiGianHen
      )
    ORDER BY
        CASE WHEN NULLIF(LTRIM(RTRIM(@ChuyenKhoa)),N'') IS NULL OR EXISTS
             (SELECT 1 FROM dbo.LichHen s
              WHERE s.DaXoa=0 AND (s.BacSi=t.HoTen OR s.BacSi=CONCAT(N'BS. ',t.HoTen))
                AND s.ChuyenKhoa=@ChuyenKhoa)
             THEN 0 ELSE 1 END,
        workload.SoLichTrongNgay,
        t.MaTaiKhoan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LichHen_Them
    @MaBenhNhan NVARCHAR(30), @BacSi NVARCHAR(150)=NULL, @ChuyenKhoa NVARCHAR(150)=NULL,
    @ThoiGianHen DATETIME2, @LyDoKham NVARCHAR(500)=NULL, @TrangThai NVARCHAR(40)=NULL,
    @NguoiThucHien NVARCHAR(150)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @ThoiGianHenLocal DATETIME2=CONVERT(DATETIME2,(@ThoiGianHen AT TIME ZONE 'UTC') AT TIME ZONE 'SE Asia Standard Time'),
                @BacSiDuocChon NVARCHAR(150)=NULLIF(LTRIM(RTRIM(@BacSi)),N''),
                @TrangThaiMoi NVARCHAR(40)=COALESCE(NULLIF(@TrangThai,N''),N'Chờ xác nhận'),
                @Now DATETIME2=SYSUTCDATETIME();

        IF @BacSiDuocChon IS NOT NULL AND @BacSiDuocChon<>N'Chưa phân công'
        BEGIN
            IF NOT EXISTS
            (
                SELECT 1 FROM dbo.BacSiChuyenKhoa bsck
                JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=bsck.MaTaiKhoan AND t.DangHoatDong=1
                JOIN dbo.ChuyenKhoa ck ON ck.MaChuyenKhoa=bsck.MaChuyenKhoa AND ck.DangHoatDong=1
                JOIN dbo.BacSiLichLamViec l ON l.MaTaiKhoan=t.MaTaiKhoan AND l.DangHoatDong=1
                    AND l.NgayTrongTuan=(DATEPART(WEEKDAY,@ThoiGianHenLocal)+@@DATEFIRST-2)%7
                    AND CONVERT(TIME(0),@ThoiGianHenLocal)>=l.GioBatDau
                    AND DATEADD(MINUTE,30,CONVERT(TIME(0),@ThoiGianHenLocal))<=l.GioKetThuc
                WHERE (t.HoTen=@BacSiDuocChon OR CONCAT(N'BS. ',t.HoTen)=@BacSiDuocChon)
                  AND ck.TenChuyenKhoa=@ChuyenKhoa
            ) THROW 50018,N'Bác sĩ không có lịch làm việc hoặc không thuộc chuyên khoa đã chọn.',1;
            IF EXISTS
            (
                SELECT 1 FROM dbo.LichHen h
                WHERE h.DaXoa=0 AND h.BacSi IN
                    (@BacSiDuocChon,CASE WHEN LEFT(@BacSiDuocChon,4)=N'BS. '
                                         THEN SUBSTRING(@BacSiDuocChon,5,150)
                                         ELSE CONCAT(N'BS. ',@BacSiDuocChon) END)
                  AND h.TrangThai NOT IN (N'Đã hủy',N'Đã huỷ',N'Đã hủy bỏ',N'Đã từ chối',N'Không đến')
                  AND @ThoiGianHen<DATEADD(MINUTE,30,h.ThoiGianHen)
                  AND DATEADD(MINUTE,30,@ThoiGianHen)>h.ThoiGianHen
            ) THROW 50019,N'Khung giờ vừa được người khác đặt.',1;
        END
        ELSE
        BEGIN
            EXEC dbo.usp_LichHen_ChonBacSi @ChuyenKhoa=@ChuyenKhoa,
                @ThoiGianHen=@ThoiGianHen,@BacSiDuocChon=@BacSiDuocChon OUTPUT;
            SET @BacSiDuocChon=COALESCE(@BacSiDuocChon,N'Chưa phân công');
        END;

        DECLARE @DaTao TABLE (MaLichHen NVARCHAR(30));
        INSERT dbo.LichHen(MaBenhNhan,BacSi,ChuyenKhoa,ThoiGianHen,LyDoKham,TrangThai)
        OUTPUT inserted.MaLichHen INTO @DaTao
        VALUES(@MaBenhNhan,@BacSiDuocChon,@ChuyenKhoa,@ThoiGianHen,@LyDoKham,@TrangThaiMoi);

        INSERT dbo.LichHenNhac (MaLichHen, Kenh, ThoiGianDuKien, DiaChiNhan, TrangThai, NoiDung)
        SELECT d.MaLichHen, x.Kenh, m.ThoiGianDuKien, x.DiaChiNhan, N'CHO_GUI', m.NoiDung
        FROM @DaTao d
        JOIN dbo.BenhNhan b ON b.MaBenhNhan = @MaBenhNhan
        CROSS APPLY
        (
            SELECT N'EMAIL' AS Kenh, NULLIF(LTRIM(RTRIM(b.Email)), N'') AS DiaChiNhan
            UNION ALL
            SELECT N'SMS', NULLIF(LTRIM(RTRIM(b.SoDienThoai)), N'')
        ) x
        CROSS APPLY
        (
            VALUES
                (@Now, CONCAT(N'Bạn đã đặt lịch khám ', COALESCE(NULLIF(@ChuyenKhoa,N''),N'tại phòng khám'), N' vào ', CONVERT(NVARCHAR(20), @ThoiGianHen, 120), N'.')),
                (DATEADD(HOUR, -2, @ThoiGianHen), CONCAT(N'Nhắc bạn có lịch khám ', COALESCE(NULLIF(@ChuyenKhoa,N''),N'tại phòng khám'), N' vào ', CONVERT(NVARCHAR(20), @ThoiGianHen, 120), N'.'))
        ) m(ThoiGianDuKien, NoiDung)
        WHERE x.DiaChiNhan IS NOT NULL AND m.ThoiGianDuKien >= @Now;
        COMMIT;
        SELECT d.MaLichHen,h.BacSi,h.TrangThai FROM @DaTao d JOIN dbo.LichHen h ON h.MaLichHen=d.MaLichHen;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LichHen_Sua
    @MaLichHen NVARCHAR(30), @BacSi NVARCHAR(150), @ChuyenKhoa NVARCHAR(150)=NULL,
    @ThoiGianHen DATETIME2, @LyDoKham NVARCHAR(500)=NULL, @TrangThai NVARCHAR(40)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @TrangThaiMoi NVARCHAR(40)=COALESCE(NULLIF(@TrangThai,N''),N'Chờ xác nhận');
        DECLARE @MaBenhNhan NVARCHAR(30), @TrangThaiHienTai NVARCHAR(40), @ThoiGianHienTai DATETIME2,
                @BacSiMoi NVARCHAR(150)=NULLIF(LTRIM(RTRIM(@BacSi)),N''),
                @ThoiGianHenLocal DATETIME2=CONVERT(DATETIME2,(@ThoiGianHen AT TIME ZONE 'UTC') AT TIME ZONE 'SE Asia Standard Time');
        DECLARE @Now DATETIME2=SYSUTCDATETIME();
        IF NOT EXISTS(SELECT 1 FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK) WHERE MaLichHen=@MaLichHen AND DaXoa=0)
            THROW 50001,N'Không tìm thấy lịch hẹn.',1;

        SELECT @MaBenhNhan=MaBenhNhan,@TrangThaiHienTai=TrangThai,@ThoiGianHienTai=ThoiGianHen
        FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK) WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @TrangThaiMoi IN (N'Đã đến',N'Không đến') AND @TrangThaiHienTai<>N'Đã xác nhận'
            THROW 50016,N'Lịch hẹn không còn ở trạng thái đã xác nhận.',1;
        IF @TrangThaiMoi=N'Không đến' AND @ThoiGianHienTai>@Now
            THROW 50021,N'Chỉ có thể đánh dấu không đến sau thời gian hẹn.',1;

        IF @TrangThaiMoi NOT IN (N'Đã đến',N'Không đến')
           AND @BacSiMoi IS NOT NULL AND @BacSiMoi<>N'Chưa phân công'
        BEGIN
            IF NOT EXISTS
            (
                SELECT 1 FROM dbo.BacSiChuyenKhoa bsck
                JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=bsck.MaTaiKhoan AND t.DangHoatDong=1
                JOIN dbo.ChuyenKhoa ck ON ck.MaChuyenKhoa=bsck.MaChuyenKhoa AND ck.DangHoatDong=1
                JOIN dbo.BacSiLichLamViec l ON l.MaTaiKhoan=t.MaTaiKhoan AND l.DangHoatDong=1
                    AND l.NgayTrongTuan=(DATEPART(WEEKDAY,@ThoiGianHenLocal)+@@DATEFIRST-2)%7
                    AND CONVERT(TIME(0),@ThoiGianHenLocal)>=l.GioBatDau
                    AND DATEADD(MINUTE,30,CONVERT(TIME(0),@ThoiGianHenLocal))<=l.GioKetThuc
                WHERE (t.HoTen=@BacSiMoi OR CONCAT(N'BS. ',t.HoTen)=@BacSiMoi)
                  AND ck.TenChuyenKhoa=@ChuyenKhoa
            ) THROW 50018,N'Bác sĩ không có lịch làm việc hoặc không thuộc chuyên khoa đã chọn.',1;
            IF EXISTS
            (
                SELECT 1 FROM dbo.LichHen h
                WHERE h.DaXoa=0 AND h.MaLichHen<>@MaLichHen AND h.BacSi IN
                    (@BacSiMoi,CASE WHEN LEFT(@BacSiMoi,4)=N'BS. '
                                    THEN SUBSTRING(@BacSiMoi,5,150)
                                    ELSE CONCAT(N'BS. ',@BacSiMoi) END)
                  AND h.TrangThai NOT IN (N'Đã hủy',N'Đã huỷ',N'Đã hủy bỏ',N'Đã từ chối',N'Không đến')
                  AND @ThoiGianHen<DATEADD(MINUTE,30,h.ThoiGianHen)
                  AND DATEADD(MINUTE,30,@ThoiGianHen)>h.ThoiGianHen
            ) THROW 50019,N'Khung giờ vừa được người khác đặt.',1;
        END;
        UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
        WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
        UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
        WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');
        UPDATE dbo.LichHen
        SET BacSi=COALESCE(@BacSiMoi,BacSi),ChuyenKhoa=@ChuyenKhoa,ThoiGianHen=@ThoiGianHen,
            LyDoKham=@LyDoKham,TrangThai=@TrangThaiMoi
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;

        IF @TrangThaiMoi NOT IN (N'Đã hủy',N'Đã huỷ',N'Đã hủy bỏ',N'Đã từ chối',N'Đã đến',N'Không đến')
        BEGIN
            INSERT dbo.LichHenNhac (MaLichHen, Kenh, ThoiGianDuKien, DiaChiNhan, TrangThai, NoiDung)
            SELECT @MaLichHen, x.Kenh, m.ThoiGianDuKien, x.DiaChiNhan, N'CHO_GUI', m.NoiDung
            FROM dbo.BenhNhan b
            CROSS APPLY
            (
                SELECT N'EMAIL' AS Kenh, NULLIF(LTRIM(RTRIM(b.Email)), N'') AS DiaChiNhan
                UNION ALL
                SELECT N'SMS', NULLIF(LTRIM(RTRIM(b.SoDienThoai)), N'')
            ) x
            CROSS APPLY
            (
                VALUES
                    (@Now, CONCAT(N'Lịch khám của bạn đã được cập nhật: ', COALESCE(NULLIF(@ChuyenKhoa,N''),N'tại phòng khám'), N', lúc ', CONVERT(NVARCHAR(20), @ThoiGianHen, 120), N'.')),
                    (DATEADD(HOUR, -2, @ThoiGianHen), CONCAT(N'Nhắc bạn có lịch khám ', COALESCE(NULLIF(@ChuyenKhoa,N''),N'tại phòng khám'), N' vào ', CONVERT(NVARCHAR(20), @ThoiGianHen, 120), N'.'))
            ) m(ThoiGianDuKien, NoiDung)
            WHERE b.MaBenhNhan=@MaBenhNhan AND x.DiaChiNhan IS NOT NULL
              AND m.ThoiGianDuKien >= @Now;
        END;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LichHen_XacNhan
    @MaLichHen NVARCHAR(30), @BacSi NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @LockResult INT,@AssignedDoctor NVARCHAR(150),@Status NVARCHAR(40),
                @BacSiChuan NVARCHAR(150)=LTRIM(RTRIM(@BacSi));
        IF LEFT(@BacSiChuan,4)=N'BS. ' SET @BacSiChuan=SUBSTRING(@BacSiChuan,5,150);
        EXEC @LockResult=sys.sp_getapplock @Resource=N'LichHen:PhanCong:GLOBAL',
             @LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
        IF @LockResult<0 THROW 50015,N'Không thể khóa lịch để xác nhận.',1;
        SELECT @AssignedDoctor=BacSi,@Status=TrangThai
        FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @AssignedDoctor IS NULL THROW 50001,N'Lịch hẹn không tồn tại.',1;
        IF NULLIF(LTRIM(RTRIM(@AssignedDoctor)),N'') IS NOT NULL
           AND @AssignedDoctor<>N'Chưa phân công'
           AND @AssignedDoctor<>@BacSiChuan AND @AssignedDoctor<>N'BS. '+@BacSiChuan
            THROW 50017,N'Lịch hẹn đã được chuyển cho bác sĩ khác.',1;
        IF @Status NOT IN(N'Đã xác nhận',N'Đã tiếp nhận') THROW 50016,N'Lịch hẹn chưa được lễ tân xác nhận.',1;
        UPDATE dbo.LichHen
        SET BacSi=@BacSiChuan
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        UPDATE dbo.LanKham
        SET BacSi=@BacSiChuan
        WHERE MaLichHen=@MaLichHen AND DaXoa=0
          AND (NULLIF(LTRIM(RTRIM(BacSi)),N'') IS NULL OR BacSi=N'Chưa phân công');
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* Lễ tân xác nhận tiếp nhận đơn; trạng thái được khóa để tránh xác nhận hai lần. */
CREATE OR ALTER PROCEDURE dbo.usp_LichHen_TiepNhanXacNhan
    @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @LockResult INT, @Status NVARCHAR(40);
        EXEC @LockResult=sys.sp_getapplock @Resource=N'LichHen:PhanCong:GLOBAL',
             @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000;
        IF @LockResult<0 THROW 50015,N'Không thể khóa lịch để xác nhận tiếp nhận.',1;

        SELECT @Status=TrangThai
        FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @Status IS NULL THROW 50001,N'Lịch hẹn không tồn tại.',1;
        IF @Status NOT IN (N'Chờ xác nhận',N'Chờ phân công')
            THROW 50016,N'Lịch hẹn không còn chờ lễ tân xác nhận.',1;

        UPDATE dbo.LichHen SET TrangThai=N'Đã xác nhận'
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF NOT EXISTS
        (
            SELECT 1 FROM dbo.LanKham WITH (UPDLOCK,HOLDLOCK)
            WHERE MaLichHen=@MaLichHen AND DaXoa=0
        )
            INSERT dbo.LanKham(MaBenhNhan,MaLichHen,BacSi,TrangThai)
            SELECT MaBenhNhan,MaLichHen,N'Chưa phân công',N'Đang khám'
            FROM dbo.LichHen WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LichHen_TiepNhanTuChoi
    @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @LockResult INT, @Status NVARCHAR(40);
        EXEC @LockResult=sys.sp_getapplock @Resource=N'LichHen:PhanCong:GLOBAL',
             @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000;
        IF @LockResult<0 THROW 50015,N'Không thể khóa lịch để từ chối tiếp nhận.',1;

        SELECT @Status=TrangThai
        FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @Status IS NULL THROW 50001,N'Lịch hẹn không tồn tại.',1;
        IF @Status NOT IN (N'Chờ xác nhận',N'Chờ phân công')
            THROW 50016,N'Lịch hẹn không còn chờ lễ tân xác nhận.',1;

        UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
        WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
        UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
        WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');
        UPDATE dbo.LichHen SET TrangThai=N'Đã từ chối'
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LichHen_TuChoi
    @MaLichHen NVARCHAR(30), @BacSi NVARCHAR(150), @LyDo NVARCHAR(500)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @LockResult INT,@AssignedDoctor NVARCHAR(150),@Status NVARCHAR(40),
                @BacSiChuan NVARCHAR(150)=LTRIM(RTRIM(@BacSi)),
                @Specialty NVARCHAR(150),@StartAt DATETIME2,@NewDoctor NVARCHAR(150)=NULL;
        IF LEFT(@BacSiChuan,4)=N'BS. ' SET @BacSiChuan=SUBSTRING(@BacSiChuan,5,150);
        EXEC @LockResult=sys.sp_getapplock @Resource=N'LichHen:PhanCong:GLOBAL',
             @LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
        IF @LockResult<0 THROW 50015,N'Không thể khóa lịch để phân công lại.',1;
        SELECT @AssignedDoctor=BacSi,@Status=TrangThai,@Specialty=ChuyenKhoa,@StartAt=ThoiGianHen
        FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK)
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @AssignedDoctor IS NULL THROW 50001,N'Lịch hẹn không tồn tại.',1;
        IF @AssignedDoctor<>@BacSiChuan AND @AssignedDoctor<>N'BS. '+@BacSiChuan
            THROW 50017,N'Lịch hẹn đã được chuyển cho bác sĩ khác.',1;
        IF @Status<>N'Chờ xác nhận' THROW 50016,N'Lịch hẹn không còn chờ xác nhận.',1;

        INSERT dbo.LichHenTuChoi(MaLichHen,BacSi,LyDo)
        SELECT @MaLichHen,@BacSiChuan,NULLIF(LTRIM(RTRIM(@LyDo)),N'')
        WHERE NOT EXISTS(SELECT 1 FROM dbo.LichHenTuChoi WHERE MaLichHen=@MaLichHen AND BacSi=@BacSiChuan);

        EXEC dbo.usp_LichHen_ChonBacSi @MaLichHen,@BacSiChuan,@Specialty,@StartAt,@NewDoctor OUTPUT;
        UPDATE dbo.LichHen
        SET BacSi=COALESCE(@NewDoctor,N'Chưa phân công'),
            TrangThai=CASE WHEN @NewDoctor IS NULL THEN N'Chờ phân công' ELSE N'Chờ xác nhận' END
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        COMMIT;
        SELECT MaLichHen AS Id,BacSi AS Doctor,TrangThai AS Status
        FROM dbo.LichHen WHERE MaLichHen=@MaLichHen;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LichHen_Xoa @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @LockResult INT,@DaXoa BIT,@MaLanKham NVARCHAR(30);
        EXEC @LockResult=sys.sp_getapplock @Resource=N'LichHen:PhanCong:GLOBAL',
             @LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
        IF @LockResult<0 THROW 50015,N'Không thể khóa lịch để hủy.',1;
        SELECT @DaXoa=DaXoa FROM dbo.LichHen WITH(UPDLOCK,HOLDLOCK)
        WHERE MaLichHen=@MaLichHen;
        IF @DaXoa IS NULL OR @DaXoa=1 THROW 50001,N'Không tìm thấy lịch hẹn.',1;
        SELECT @MaLanKham=MaLanKham FROM dbo.LanKham WITH(UPDLOCK,HOLDLOCK)
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @MaLanKham IS NOT NULL AND EXISTS
           (SELECT 1 FROM dbo.HoaDon WHERE MaLanKham=@MaLanKham AND DaXoa=0)
            THROW 50102,N'Lịch hẹn đã có hóa đơn, không thể hủy.',1;
        IF @MaLanKham IS NOT NULL AND EXISTS
           (SELECT 1 FROM dbo.DonThuoc d
            JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc=d.MaDonThuoc
            JOIN dbo.KhoGiaoDich g ON g.MaChiTietDonThuoc=c.MaChiTiet
            WHERE d.MaLanKham=@MaLanKham)
            THROW 50102,N'Lịch hẹn đã phát sinh giao dịch kho, không thể hủy.',1;
        UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
        WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
        UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
        WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');
        UPDATE dbo.LichHen SET DaXoa=1,TrangThai=N'Đã hủy'
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @@ROWCOUNT=0 THROW 50001,N'Không tìm thấy lịch hẹn.',1;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LanKham_Them
    @MaBenhNhan NVARCHAR(30), @MaLichHen NVARCHAR(30)=NULL, @BacSi NVARCHAR(150), @TrieuChung NVARCHAR(MAX)=NULL,
    @ChanDoan NVARCHAR(500)=NULL, @Mach INT=NULL, @HuyetAp NVARCHAR(30)=NULL, @NhietDo DECIMAL(4,1)=NULL,
    @LoiDan NVARCHAR(MAX)=NULL, @TrangThai NVARCHAR(40)=NULL,@NhipTho INT=NULL,
    @ChieuCaoCm DECIMAL(5,2)=NULL,@CanNangKg DECIMAL(5,2)=NULL,@MaICD10 NVARCHAR(10)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @MaLanKhamHienTai NVARCHAR(30);
    IF @MaLichHen IS NOT NULL AND NOT EXISTS
    (
        SELECT 1 FROM dbo.LichHen WITH (UPDLOCK, HOLDLOCK)
        WHERE MaLichHen=@MaLichHen AND MaBenhNhan=@MaBenhNhan AND DaXoa=0
    )
    BEGIN
        ROLLBACK;
        THROW 50013, N'Lịch hẹn không tồn tại hoặc không thuộc bệnh nhân đã chọn.', 1;
    END;
    IF @MaLichHen IS NOT NULL
    BEGIN
        SELECT @MaLanKhamHienTai=MaLanKham
        FROM dbo.LanKham WITH (UPDLOCK, HOLDLOCK)
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;

        IF @MaLanKhamHienTai IS NOT NULL
        BEGIN
            DECLARE @BacSiHienTai NVARCHAR(150);
            SELECT @BacSiHienTai = BacSi FROM dbo.LanKham WHERE MaLanKham = @MaLanKhamHienTai;
            IF ISNULL(NULLIF(LTRIM(RTRIM(@BacSiHienTai)), N''), N'Chưa phân công')
                <> ISNULL(NULLIF(LTRIM(RTRIM(@BacSi)), N''), N'Chưa phân công')
            BEGIN
                ROLLBACK;
                THROW 50015, N'Lịch hẹn này đã được bác sĩ khác nhận khám.', 1;
            END;
            COMMIT;
            SELECT @MaLanKhamHienTai AS MaLanKham;
            RETURN;
        END;
    END;
    DECLARE @DaTao TABLE (MaLanKham NVARCHAR(30));
    INSERT dbo.LanKham(MaBenhNhan,MaLichHen,BacSi,TrieuChung,ChanDoan,Mach,HuyetAp,NhietDo,LoiDan,TrangThai,
                       NhipTho,ChieuCaoCm,CanNangKg,MaICD10)
    OUTPUT inserted.MaLanKham INTO @DaTao
    VALUES(@MaBenhNhan,@MaLichHen,@BacSi,@TrieuChung,@ChanDoan,@Mach,@HuyetAp,@NhietDo,@LoiDan,
           COALESCE(NULLIF(@TrangThai,N''),N'Đang khám'),@NhipTho,@ChieuCaoCm,@CanNangKg,NULLIF(@MaICD10,N''));
    COMMIT;
    SELECT MaLanKham FROM @DaTao;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_LanKham_Sua
    @MaLanKham NVARCHAR(30), @BacSi NVARCHAR(150), @TrieuChung NVARCHAR(MAX)=NULL, @ChanDoan NVARCHAR(500)=NULL, @Mach INT=NULL, @HuyetAp NVARCHAR(30)=NULL, @NhietDo DECIMAL(4,1)=NULL, @LoiDan NVARCHAR(MAX)=NULL, @TrangThai NVARCHAR(40)
AS BEGIN SET NOCOUNT ON; UPDATE dbo.LanKham SET BacSi=@BacSi,TrieuChung=@TrieuChung,ChanDoan=@ChanDoan,Mach=@Mach,HuyetAp=@HuyetAp,NhietDo=@NhietDo,LoiDan=@LoiDan,TrangThai=@TrangThai WHERE MaLanKham=@MaLanKham AND DaXoa=0; IF @@ROWCOUNT=0 THROW 50001,N'Không tìm thấy lần khám.',1; END;
GO
/* Lưu kết quả khám và hồ sơ bệnh nhân cùng transaction để không có trạng thái lưu dở. */
CREATE OR ALTER PROCEDURE dbo.usp_LanKham_HoanTat
    @MaLanKham NVARCHAR(30), @BacSi NVARCHAR(150), @TrieuChung NVARCHAR(MAX)=NULL,
    @ChanDoan NVARCHAR(500)=NULL, @Mach INT=NULL, @HuyetAp NVARCHAR(30)=NULL,
    @NhietDo DECIMAL(4,1)=NULL, @LoiDan NVARCHAR(MAX)=NULL, @TrangThai NVARCHAR(40),
    @CapNhatHoSo BIT=0, @TienSu NVARCHAR(1000)=NULL, @DiUng NVARCHAR(1000)=NULL,
    @NguoiThucHien NVARCHAR(150)=NULL,@NhipTho INT=NULL,@ChieuCaoCm DECIMAL(5,2)=NULL,
    @CanNangKg DECIMAL(5,2)=NULL,@MaICD10 NVARCHAR(10)=NULL,@DiUngMucDo NVARCHAR(30)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaBenhNhan NVARCHAR(30), @MaLichHen NVARCHAR(30);
        SELECT @MaBenhNhan=MaBenhNhan, @MaLichHen=MaLichHen
        FROM dbo.LanKham WITH (UPDLOCK, HOLDLOCK)
        WHERE MaLanKham=@MaLanKham AND DaXoa=0;
        IF @MaBenhNhan IS NULL THROW 50001, N'Không tìm thấy lần khám.', 1;

        UPDATE dbo.LanKham
        SET BacSi=@BacSi, TrieuChung=@TrieuChung, ChanDoan=@ChanDoan, Mach=@Mach,
            HuyetAp=@HuyetAp, NhietDo=@NhietDo, NhipTho=@NhipTho, ChieuCaoCm=@ChieuCaoCm,
            CanNangKg=@CanNangKg,MaICD10=NULLIF(@MaICD10,N''),LoiDan=@LoiDan,TrangThai=@TrangThai
        WHERE MaLanKham=@MaLanKham AND DaXoa=0;

        IF @CapNhatHoSo=1
            UPDATE dbo.BenhNhan SET TienSu=NULLIF(LTRIM(RTRIM(@TienSu)), N''),
                                    DiUng=NULLIF(LTRIM(RTRIM(@DiUng)), N'')
                                    ,DiUngMucDo=NULLIF(LTRIM(RTRIM(@DiUngMucDo)),N'')
            WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0;

        IF @MaLichHen IS NOT NULL AND @TrangThai IN (N'Hoàn thành', N'Đã hoàn thành')
            UPDATE dbo.LichHen SET TrangThai=N'Hoàn thành'
            WHERE MaLichHen=@MaLichHen AND DaXoa=0;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_LanKham_Xoa @MaLanKham NVARCHAR(30) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaLichHen NVARCHAR(30), @MaBenhNhan NVARCHAR(30);
        SELECT @MaLichHen=MaLichHen,@MaBenhNhan=MaBenhNhan
        FROM dbo.LanKham WITH(UPDLOCK,HOLDLOCK)
        WHERE MaLanKham=@MaLanKham AND DaXoa=0;
        IF @MaBenhNhan IS NULL THROW 50001,N'Không tìm thấy lần khám.',1;
        IF EXISTS(SELECT 1 FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK)
                  WHERE MaLanKham=@MaLanKham AND DaXoa=0)
            THROW 50102,N'Lượt khám đã có hóa đơn, không thể xóa.',1;
        IF EXISTS(SELECT 1 FROM dbo.DonThuoc d
                  JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc=d.MaDonThuoc
                  JOIN dbo.KhoGiaoDich g ON g.MaChiTietDonThuoc=c.MaChiTiet
                  WHERE d.MaLanKham=@MaLanKham)
            THROW 50102,N'Lượt khám đã phát sinh giao dịch kho, không thể xóa.',1;
        UPDATE dbo.DonThuoc SET DaXoa=1,TrangThai=N'Đã hủy'
        WHERE MaLanKham=@MaLanKham AND DaXoa=0;
        UPDATE dbo.CanLamSang SET DaXoa=1 WHERE MaLanKham=@MaLanKham AND DaXoa=0;
        UPDATE dbo.LanKham SET DaXoa=1 WHERE MaLanKham=@MaLanKham AND DaXoa=0;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO


CREATE OR ALTER PROCEDURE dbo.usp_BenhNhan_NhapNhieu
    @DanhSachJson NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF ISJSON(@DanhSachJson) <> 1 THROW 50001, N'Danh sách nhập không phải JSON hợp lệ.', 1;

    DECLARE @SoDong INT = (SELECT COUNT(*) FROM OPENJSON(@DanhSachJson));
    IF @SoDong < 1 OR @SoDong > 500 THROW 50002, N'Số hồ sơ nhập phải từ 1 đến 500.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;
        IF EXISTS
        (
            SELECT 1
            FROM OPENJSON(@DanhSachJson) WITH (Phone VARCHAR(20) '$.Phone', Email VARCHAR(150) '$.Email') j
            JOIN dbo.BenhNhan b ON b.DaXoa = 0 AND
                ((NULLIF(LTRIM(RTRIM(j.Phone)), '') IS NOT NULL AND b.SoDienThoai = LTRIM(RTRIM(j.Phone))) OR
                 (NULLIF(LTRIM(RTRIM(j.Email)), '') IS NOT NULL AND b.Email = LTRIM(RTRIM(j.Email))))
        ) THROW 50003, N'Số điện thoại hoặc email đã tồn tại trong hệ thống.', 1;

        INSERT dbo.BenhNhan (HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng)
        SELECT LTRIM(RTRIM(j.Name)), j.DateOfBirth, NULLIF(j.Gender, ''), NULLIF(j.Phone, ''), NULLIF(j.Email, ''),
               NULLIF(j.Address, ''), NULLIF(j.History, ''), NULLIF(j.Allergy, '')
        FROM OPENJSON(@DanhSachJson)
        WITH
        (
            Name NVARCHAR(150) '$.Name', DateOfBirth DATE '$.DateOfBirth', Gender NVARCHAR(20) '$.Gender',
            Phone VARCHAR(20) '$.Phone', Email VARCHAR(150) '$.Email', Address NVARCHAR(300) '$.Address',
            History NVARCHAR(1000) '$.History', Allergy NVARCHAR(1000) '$.Allergy'
        ) j;
        IF @@ROWCOUNT <> @SoDong THROW 50004, N'Một hoặc nhiều hồ sơ không hợp lệ.', 1;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

/* Quyền theo nghiệp vụ đơn thuốc/thu phí: bác sĩ quản lý đơn, dược sĩ chỉ xem và thu tiền. */
UPDATE q
SET DuocXem=1, DuocThem=1, DuocSua=1, DuocXoa=0
FROM dbo.VaiTroQuyen q
JOIN dbo.VaiTro v ON v.MaVaiTro=q.MaVaiTro
WHERE v.TenVaiTro=N'Bác sĩ' AND q.MaChucNang=N'Đơn thuốc';

UPDATE q
SET DuocXem=1, DuocThem=0, DuocSua=0, DuocXoa=0
FROM dbo.VaiTroQuyen q
JOIN dbo.VaiTro v ON v.MaVaiTro=q.MaVaiTro
WHERE v.TenVaiTro=N'Dược sĩ' AND q.MaChucNang=N'Đơn thuốc';

UPDATE q
SET DuocXem=1, DuocThem=0, DuocSua=0, DuocXoa=0
FROM dbo.VaiTroQuyen q
JOIN dbo.VaiTro v ON v.MaVaiTro=q.MaVaiTro
WHERE v.TenVaiTro=N'Dược sĩ' AND q.MaChucNang=N'Hóa đơn';

UPDATE q
SET DuocXem=0,DuocThem=0,DuocSua=0,DuocXoa=0
FROM dbo.VaiTroQuyen q
JOIN dbo.VaiTro v ON v.MaVaiTro=q.MaVaiTro
WHERE v.TenVaiTro=N'Bác sĩ' AND q.MaChucNang=N'Kho thuốc';

UPDATE q
SET DuocXem=0,DuocThem=0,DuocSua=0,DuocXoa=0,NgayCapNhat=SYSUTCDATETIME()
FROM dbo.TaiKhoanQuyen q
JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=q.MaTaiKhoan
JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
WHERE v.TenVaiTro=N'Bác sĩ' AND q.MaChucNang=N'Kho thuốc';

/* Lịch mới do bệnh nhân đăng ký; lễ tân chỉ được tiếp nhận hoặc từ chối. */
UPDATE q
SET DuocThem = 0, NgayCapNhat = SYSUTCDATETIME()
FROM dbo.VaiTroQuyen q
INNER JOIN dbo.VaiTro v ON v.MaVaiTro = q.MaVaiTro
WHERE v.TenVaiTro = N'Lễ tân' AND q.MaChucNang = N'Lịch hẹn';

UPDATE q
SET DuocThem = 0, NgayCapNhat = SYSUTCDATETIME()
FROM dbo.TaiKhoanQuyen q
INNER JOIN dbo.TaiKhoan t ON t.MaTaiKhoan = q.MaTaiKhoan
INNER JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
WHERE v.TenVaiTro = N'Lễ tân' AND q.MaChucNang = N'Lịch hẹn';
GO

/* Additional report and payment procedures, including updated definitions. */
-- Repairs prescription API compatibility and adds a compact daily report query.
-- Safe to rerun: these statements only create or alter stored procedures.
USE PhongKhamm;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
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

/* Payment-date and advanced report procedures formerly in script 05. */
CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_ThanhToan
    @MaHoaDon NVARCHAR(30),
    @PhuongThucThanhToan NVARCHAR(50),
    @NguoiThucHien NVARCHAR(150)=N'System'
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NULLIF(LTRIM(RTRIM(@PhuongThucThanhToan)), N'') IS NULL
        THROW 50114, N'Phương thức thanh toán là bắt buộc.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @SoTien DECIMAL(18,2),@TrangThai NVARCHAR(40);
        SELECT @SoTien=TongTien,@TrangThai=TrangThai
        FROM dbo.HoaDon WITH (UPDLOCK,HOLDLOCK)
        WHERE MaHoaDon=@MaHoaDon AND DaXoa=0;
        IF @SoTien IS NULL
            THROW 50115,N'Hóa đơn không tồn tại.',1;
        IF @TrangThai<>N'Chưa thanh toán'
            THROW 50116,N'Hóa đơn đã được thanh toán hoặc không thể thanh toán.',1;
        IF EXISTS
        (
            SELECT 1 FROM dbo.HoaDonVnPayGiaoDich WITH(UPDLOCK,HOLDLOCK)
            WHERE MaHoaDon=@MaHoaDon AND TrangThai=N'PENDING' AND NgayHetHanUtc>SYSUTCDATETIME()
        )
            THROW 50117,N'Hóa đơn đang có giao dịch VNPay chờ xử lý. Hãy hoàn tất hoặc chờ giao dịch hết hạn.',1;

        UPDATE dbo.HoaDon
        SET TrangThai = N'Đã thanh toán',
            PhuongThucThanhToan = @PhuongThucThanhToan,
            NgayThanhToan = SYSUTCDATETIME()
        WHERE MaHoaDon=@MaHoaDon AND DaXoa=0 AND TrangThai=N'Chưa thanh toán';
        IF @@ROWCOUNT=0 THROW 50116,N'Hóa đơn đã được thanh toán hoặc không thể thanh toán.',1;
        IF @SoTien>0
            INSERT dbo.HoaDonThanhToan(MaHoaDon,LoaiGiaoDich,SoTien,PhuongThuc,LyDo,NguoiThucHien)
            VALUES(@MaHoaDon,N'THU',@SoTien,@PhuongThucThanhToan,N'Thanh toán hóa đơn',COALESCE(NULLIF(@NguoiThucHien,N''),N'System'));
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_VnPay_BatDauGiaoDich
    @MaHoaDon NVARCHAR(30),
    @MaThamChieu NVARCHAR(100),
    @SoTien DECIMAL(18,2),
    @NgayHetHanUtc DATETIME2
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @ResultCode NVARCHAR(30)=N'ERROR',@TongTien DECIMAL(18,2),@TrangThai NVARCHAR(40);

    BEGIN TRY
        BEGIN TRANSACTION;
        SELECT @TongTien=TongTien,@TrangThai=TrangThai
        FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK)
        WHERE MaHoaDon=@MaHoaDon AND DaXoa=0;

        IF @TongTien IS NULL
            SET @ResultCode=N'NOT_FOUND';
        ELSE IF @TrangThai<>N'Chưa thanh toán'
            SET @ResultCode=N'ALREADY_PAID';
        ELSE IF @TongTien<>@SoTien OR @SoTien<=0
            SET @ResultCode=N'AMOUNT_CHANGED';
        ELSE
        BEGIN
            UPDATE dbo.HoaDonVnPayGiaoDich
            SET TrangThai=N'EXPIRED',NgayHoanTatUtc=SYSUTCDATETIME()
            WHERE MaHoaDon=@MaHoaDon AND TrangThai=N'PENDING' AND NgayHetHanUtc<=SYSUTCDATETIME();

            IF EXISTS
            (
                SELECT 1 FROM dbo.HoaDonVnPayGiaoDich WITH(UPDLOCK,HOLDLOCK)
                WHERE MaHoaDon=@MaHoaDon AND TrangThai=N'PENDING' AND NgayHetHanUtc>SYSUTCDATETIME()
            )
                SET @ResultCode=N'PAYMENT_IN_PROGRESS';
            ELSE
            BEGIN
                INSERT dbo.HoaDonVnPayGiaoDich(MaHoaDon,MaThamChieu,SoTien,TrangThai,NgayHetHanUtc)
                VALUES(@MaHoaDon,@MaThamChieu,@SoTien,N'PENDING',@NgayHetHanUtc);
                SET @ResultCode=N'STARTED';
            END
        END

        COMMIT TRANSACTION;
        SELECT @ResultCode AS ResultCode;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_VnPay_XacNhanGiaoDich
    @MaHoaDon NVARCHAR(30),
    @MaThamChieu NVARCHAR(100),
    @SoTienDonViNho BIGINT,
    @MaPhanHoi NVARCHAR(10),
    @TrangThaiGiaoDich NVARCHAR(10),
    @MaGiaoDichVnpay NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @ResultCode NVARCHAR(30)=N'ERROR',@AttemptInvoice NVARCHAR(30),@AttemptAmount DECIMAL(18,2),
            @AttemptStatus NVARCHAR(20),@AttemptExpiry DATETIME2,@InvoiceAmount DECIMAL(18,2),@InvoiceStatus NVARCHAR(40);

    BEGIN TRY
        BEGIN TRANSACTION;
        SELECT @AttemptInvoice=MaHoaDon,@AttemptAmount=SoTien,@AttemptStatus=TrangThai,@AttemptExpiry=NgayHetHanUtc
        FROM dbo.HoaDonVnPayGiaoDich WITH(UPDLOCK,HOLDLOCK)
        WHERE MaThamChieu=@MaThamChieu;

        IF @AttemptInvoice IS NULL OR @AttemptInvoice<>@MaHoaDon
            SET @ResultCode=N'NOT_FOUND';
        ELSE IF @SoTienDonViNho<>CONVERT(BIGINT,@AttemptAmount*100)
            SET @ResultCode=N'AMOUNT_MISMATCH';
        ELSE IF @AttemptStatus=N'PAID'
            SET @ResultCode=N'ALREADY_CONFIRMED';
        ELSE IF @AttemptStatus=N'FAILED'
            SET @ResultCode=N'FAILED';
        ELSE IF @AttemptStatus=N'EXPIRED'
            SET @ResultCode=N'EXPIRED';
        ELSE IF @AttemptStatus<>N'PENDING'
            SET @ResultCode=N'ALREADY_CONFIRMED';
        ELSE IF @AttemptExpiry<=SYSUTCDATETIME()
        BEGIN
            UPDATE dbo.HoaDonVnPayGiaoDich
            SET TrangThai=N'EXPIRED',MaPhanHoi=@MaPhanHoi,MaGiaoDichVnpay=NULLIF(@MaGiaoDichVnpay,N''),NgayHoanTatUtc=SYSUTCDATETIME()
            WHERE MaThamChieu=@MaThamChieu;
            SET @ResultCode=N'EXPIRED';
        END
        ELSE IF @MaPhanHoi<>N'00' OR @TrangThaiGiaoDich<>N'00'
        BEGIN
            UPDATE dbo.HoaDonVnPayGiaoDich
            SET TrangThai=N'FAILED',MaPhanHoi=@MaPhanHoi,MaGiaoDichVnpay=NULLIF(@MaGiaoDichVnpay,N''),NgayHoanTatUtc=SYSUTCDATETIME()
            WHERE MaThamChieu=@MaThamChieu;
            SET @ResultCode=N'FAILED';
        END
        ELSE
        BEGIN
            SELECT @InvoiceAmount=TongTien,@InvoiceStatus=TrangThai
            FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK)
            WHERE MaHoaDon=@MaHoaDon AND DaXoa=0;

            IF @InvoiceAmount IS NULL
                SET @ResultCode=N'NOT_FOUND';
            ELSE IF @InvoiceAmount<>@AttemptAmount
            BEGIN
                UPDATE dbo.HoaDonVnPayGiaoDich
                SET TrangThai=N'FAILED',MaPhanHoi=@MaPhanHoi,MaGiaoDichVnpay=NULLIF(@MaGiaoDichVnpay,N''),NgayHoanTatUtc=SYSUTCDATETIME()
                WHERE MaThamChieu=@MaThamChieu;
                SET @ResultCode=N'AMOUNT_MISMATCH';
            END
            ELSE IF @InvoiceStatus<>N'Chưa thanh toán'
            BEGIN
                UPDATE dbo.HoaDonVnPayGiaoDich
                SET TrangThai=N'FAILED',MaPhanHoi=@MaPhanHoi,MaGiaoDichVnpay=NULLIF(@MaGiaoDichVnpay,N''),NgayHoanTatUtc=SYSUTCDATETIME()
                WHERE MaThamChieu=@MaThamChieu;
                SET @ResultCode=N'INVOICE_ALREADY_PAID';
            END
            ELSE
            BEGIN
                UPDATE dbo.HoaDon
                SET TrangThai=N'Đã thanh toán',PhuongThucThanhToan=N'VNPAY',NgayThanhToan=SYSUTCDATETIME()
                WHERE MaHoaDon=@MaHoaDon AND DaXoa=0 AND TrangThai=N'Chưa thanh toán';

                INSERT dbo.HoaDonThanhToan(MaHoaDon,LoaiGiaoDich,SoTien,PhuongThuc,MaGiaoDichNgoai,LyDo,NguoiThucHien)
                VALUES(@MaHoaDon,N'THU',@AttemptAmount,N'VNPAY',NULLIF(@MaGiaoDichVnpay,N''),N'Thanh toán qua cổng VNPay',N'VNPay IPN');

                UPDATE dbo.HoaDonVnPayGiaoDich
                SET TrangThai=N'PAID',MaPhanHoi=@MaPhanHoi,MaGiaoDichVnpay=NULLIF(@MaGiaoDichVnpay,N''),NgayHoanTatUtc=SYSUTCDATETIME()
                WHERE MaThamChieu=@MaThamChieu;
                SET @ResultCode=N'PAID';
            END
        END

        COMMIT TRANSACTION;
        SELECT @ResultCode AS ResultCode;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

/* Preserve payment evidence for invoices paid before this ledger was introduced. */
INSERT dbo.HoaDonThanhToan(MaHoaDon,LoaiGiaoDich,SoTien,PhuongThuc,LyDo,NguoiThucHien,ThoiGian)
SELECT h.MaHoaDon,N'THU',h.TongTien,COALESCE(NULLIF(h.PhuongThucThanhToan,N''),N'Không rõ'),
       N'Chuyển dữ liệu thanh toán cũ',N'System',COALESCE(h.NgayThanhToan,h.NgayLap)
FROM dbo.HoaDon h
WHERE h.DaXoa=0 AND h.TongTien>0 AND h.TrangThai IN (N'Đã thanh toán',N'Đã hoàn tiền')
  AND NOT EXISTS(SELECT 1 FROM dbo.HoaDonThanhToan p WHERE p.MaHoaDon=h.MaHoaDon AND p.LoaiGiaoDich=N'THU');
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_HoanTien
    @MaHoaDon NVARCHAR(30),@SoTien DECIMAL(18,2),@PhuongThuc NVARCHAR(50),
    @LyDo NVARCHAR(300),@NguoiThucHien NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF @SoTien<=0 OR NULLIF(LTRIM(RTRIM(@PhuongThuc)),N'') IS NULL
       OR NULLIF(LTRIM(RTRIM(@LyDo)),N'') IS NULL
        THROW 50131,N'Số tiền, phương thức và lý do hoàn tiền là bắt buộc.',1;

    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @TrangThai NVARCHAR(40),@DaThu DECIMAL(18,2),@DaHoan DECIMAL(18,2);
        SELECT @TrangThai=TrangThai
        FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK)
        WHERE MaHoaDon=@MaHoaDon AND DaXoa=0;
        IF @TrangThai IS NULL THROW 50115,N'Hóa đơn không tồn tại.',1;
        IF @TrangThai NOT IN (N'Đã thanh toán',N'Đã hoàn tiền')
            THROW 50130,N'Chỉ hoàn tiền cho hóa đơn đã thanh toán.',1;

        SELECT @DaThu=COALESCE(SUM(CASE WHEN LoaiGiaoDich=N'THU' THEN SoTien ELSE 0 END),0),
               @DaHoan=COALESCE(SUM(CASE WHEN LoaiGiaoDich=N'HOAN' THEN SoTien ELSE 0 END),0)
        FROM dbo.HoaDonThanhToan
        WHERE MaHoaDon=@MaHoaDon;
        IF @SoTien>@DaThu-@DaHoan
            THROW 50130,N'Số tiền hoàn vượt quá số tiền thực thu còn lại.',1;

        INSERT dbo.HoaDonThanhToan(MaHoaDon,LoaiGiaoDich,SoTien,PhuongThuc,LyDo,NguoiThucHien)
        VALUES(@MaHoaDon,N'HOAN',@SoTien,@PhuongThuc,@LyDo,@NguoiThucHien);
        IF @SoTien=@DaThu-@DaHoan
            UPDATE dbo.HoaDon SET TrangThai=N'Đã hoàn tiền' WHERE MaHoaDon=@MaHoaDon;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_DuyetGiamGia
    @MaHoaDon NVARCHAR(30),@TienGiam DECIMAL(18,2),@LyDo NVARCHAR(300),@NguoiDuyet NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF @TienGiam<0 OR NULLIF(LTRIM(RTRIM(@LyDo)),N'') IS NULL
        THROW 50131,N'Số tiền giảm và lý do hợp lệ là bắt buộc.',1;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @TrangThai NVARCHAR(40),@TamTinh DECIMAL(18,2);
        SELECT @TrangThai=TrangThai,@TamTinh=TienKham+TienThuoc+TienDichVu
        FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK)
        WHERE MaHoaDon=@MaHoaDon AND DaXoa=0;
        IF @TrangThai IS NULL THROW 50115,N'Hóa đơn không tồn tại.',1;
        IF @TrangThai<>N'Chưa thanh toán'
            THROW 50130,N'Chỉ duyệt giảm giá trước khi thanh toán.',1;
        IF @TienGiam>@TamTinh
            THROW 50131,N'Tiền giảm không thể lớn hơn tổng tiền trước giảm.',1;
        UPDATE dbo.HoaDon
        SET TienGiam=@TienGiam,TienGiamYeuCau=@TienGiam,LyDoGiam=@LyDo,
            NguoiDuyetGiam=@NguoiDuyet,ThoiGianDuyetGiam=SYSUTCDATETIME()
        WHERE MaHoaDon=@MaHoaDon;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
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
    SELECT ISNULL(k.BacSi, N'Chưa xác định') AS Doctor,
           COUNT_BIG(h.MaHoaDon) AS InvoiceCount,
           ISNULL(SUM(h.TienKham), 0) AS ExaminationFee,
           ISNULL(SUM(h.TienThuoc), 0) AS MedicineFee,
           ISNULL(SUM(h.TienDichVu), 0) AS ServiceFee,
           ISNULL(SUM(h.TongTien), 0) AS Total
    FROM dbo.HoaDon h
    LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham AND k.DaXoa = 0
    WHERE h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
      AND COALESCE(h.NgayThanhToan, h.NgayLap) >= @TuNgay
      AND COALESCE(h.NgayThanhToan, h.NgayLap) < DATEADD(DAY, 1, @DenNgay)
    GROUP BY ISNULL(k.BacSi, N'Chưa xác định')
    ORDER BY Total DESC, Doctor;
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

    IF @LoaiBaoCao = N'patient-activity'
    BEGIN
        ;WITH ValidVisits AS
        (
            SELECT k.MaBenhNhan,k.MaLichHen,k.NgayKham
            FROM dbo.LanKham k
            WHERE k.DaXoa=0
              AND (k.MaLichHen IS NULL OR EXISTS
                  (SELECT 1 FROM dbo.LichHen h WHERE h.MaLichHen=k.MaLichHen
                   AND h.DaXoa=0 AND h.TrangThai<>N'Không đến'))
        ), PeriodVisits AS
        (
            SELECT v.MaBenhNhan, COUNT_BIG(*) AS VisitCount
            FROM ValidVisits v
            WHERE v.NgayKham >= @TuNgay
              AND v.NgayKham < DATEADD(DAY, 1, @DenNgay)
            GROUP BY v.MaBenhNhan
        ), Classified AS
        (
            SELECT CASE WHEN EXISTS
            (
                SELECT 1 FROM ValidVisits prior
                WHERE prior.MaBenhNhan=visits.MaBenhNhan AND prior.NgayKham<@TuNgay
            ) THEN N'Bệnh nhân quay lại' ELSE N'Bệnh nhân mới' END AS PatientGroup,
            visits.MaBenhNhan,visits.VisitCount
            FROM PeriodVisits visits
        )
        SELECT PatientGroup AS [Label], SUM(VisitCount) AS [Count], COUNT_BIG(*) AS [Amount],
               CAST(0 AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               CAST(0 AS DECIMAL(18,2)) AS Total
        FROM Classified
        GROUP BY PatientGroup
        ORDER BY PatientGroup;
        RETURN;
    END;

    IF @LoaiBaoCao = N'top-drugs'
    BEGIN
        SELECT LTRIM(RTRIM(t.TenThuoc)) AS [Label], SUM(ct.SoLuong) AS [Count],
               COUNT(DISTINCT d.MaDonThuoc) AS [Amount], CAST(0 AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               CAST(0 AS DECIMAL(18,2)) AS Total
        FROM dbo.ChiTietDonThuoc ct
        JOIN dbo.DonThuoc d ON d.MaDonThuoc = ct.MaDonThuoc AND d.DaXoa = 0
        JOIN dbo.Thuoc t ON t.MaThuoc = ct.MaThuoc
        WHERE d.NgayKe >= @TuNgay AND d.NgayKe < DATEADD(DAY, 1, @DenNgay)
        GROUP BY LTRIM(RTRIM(t.TenThuoc))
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
           h.TienDichVu AS ServiceFee, h.TienGiam AS DiscountAmount,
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

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_XacNhan
    @MaDonThuoc NVARCHAR(30),
    @BacSi NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Doctor NVARCHAR(150),@Status NVARCHAR(40);
    SELECT @Doctor=BacSi,@Status=TrangThai
    FROM dbo.DonThuoc WITH (UPDLOCK,HOLDLOCK)
    WHERE MaDonThuoc=@MaDonThuoc AND DaXoa=0;
    IF @Doctor IS NULL THROW 50101,N'Đơn thuốc không tồn tại.',1;
    IF @Status IN (N'Đã cấp phát',N'Đã thanh toán')
        THROW 50102,N'Đơn thuốc đã được xử lý.',1;
    IF @Status NOT IN (N'Chờ xác nhận',N'Chờ thanh toán')
        THROW 50102,N'Đơn thuốc không ở trạng thái chờ xác nhận.',1;
    UPDATE dbo.DonThuoc
    SET DaXacNhan=1,TrangThai=N'Chờ cấp phát',BacSi=@BacSi
    WHERE MaDonThuoc=@MaDonThuoc AND DaXoa=0;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_KhoLo_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT l.MaLo AS LotId,l.MaThuoc AS DrugId,t.TenThuoc AS DrugName,
           l.SoLo AS BatchNumber,l.HanSuDung AS ExpiryDate,l.SoLuongTon AS Stock,
           l.DonGiaNhap AS PurchaseUnitPrice
    FROM dbo.ThuocLo l
    INNER JOIN dbo.Thuoc t ON t.MaThuoc=l.MaThuoc
    WHERE t.DangHoatDong=1 AND l.SoLuongTon>0
    ORDER BY CASE WHEN l.HanSuDung IS NULL THEN 1 ELSE 0 END,l.HanSuDung,l.MaLo;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Kho_CanhBao
AS
BEGIN
    SET NOCOUNT ON;
    SELECT l.MaLo AS LotId,l.MaThuoc AS DrugId,t.TenThuoc AS DrugName,
           l.SoLo AS BatchNumber,l.HanSuDung AS ExpiryDate,l.SoLuongTon AS Stock,
           CASE WHEN l.HanSuDung<CONVERT(DATE,SYSUTCDATETIME()) THEN N'HET_HAN' ELSE N'SAP_HET_HAN' END AS AlertType
    FROM dbo.ThuocLo l
    INNER JOIN dbo.Thuoc t ON t.MaThuoc=l.MaThuoc
    WHERE t.DangHoatDong=1 AND l.SoLuongTon>0
      AND l.HanSuDung<=DATEADD(DAY,30,CONVERT(DATE,SYSUTCDATETIME()))
    UNION ALL
    SELECT CONVERT(BIGINT,0),t.MaThuoc,t.TenThuoc,N'',t.HanSuDung,t.SoLuongTon,N'TON_THAP'
    FROM dbo.Thuoc t
    WHERE t.DangHoatDong=1 AND t.SoLuongTon<=5;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BangGiaKham_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT MaBangGia AS Id,COALESCE(BacSi,N'') AS Doctor,
           COALESCE(ChuyenKhoa,N'') AS Specialty,DonGia AS Price,DangApDung AS IsActive
    FROM dbo.BangGiaKham
    ORDER BY DangApDung DESC,ChuyenKhoa,BacSi,MaBangGia;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BangGiaKham_Them
    @BacSi NVARCHAR(150)=NULL,@ChuyenKhoa NVARCHAR(150)=NULL,@DonGia DECIMAL(18,2)
AS
BEGIN
    SET NOCOUNT ON;
    IF @DonGia<0 OR (NULLIF(LTRIM(RTRIM(@BacSi)),N'') IS NULL AND NULLIF(LTRIM(RTRIM(@ChuyenKhoa)),N'') IS NULL)
        THROW 50201,N'Phai chon bac si hoac chuyen khoa va don gia khong duoc am.',1;
    INSERT dbo.BangGiaKham(BacSi,ChuyenKhoa,DonGia,DangApDung)
    VALUES(NULLIF(LTRIM(RTRIM(@BacSi)),N''),NULLIF(LTRIM(RTRIM(@ChuyenKhoa)),N''),@DonGia,1);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_LuotKhamChuaThu
AS
BEGIN
    SET NOCOUNT ON;
    SELECT k.MaLanKham AS Id,k.MaBenhNhan AS PatientId,b.HoTen AS PatientName,
           k.NgayKham AS ExaminedAt,k.BacSi AS Doctor,COALESCE(k.ChanDoan,N'') AS Diagnosis
    FROM dbo.LanKham k
    INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan=k.MaBenhNhan
    WHERE k.DaXoa=0 AND b.DaXoa=0
      AND NOT EXISTS(SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=k.MaLanKham AND h.DaXoa=0)
    ORDER BY k.NgayKham DESC,k.MaLanKham DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_SandboxCheckout
    @MaHoaDon NVARCHAR(30),@PaymentId NVARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;
    IF NULLIF(LTRIM(RTRIM(@PaymentId)),N'') IS NULL
        THROW 50202,N'Sandbox payment ID is required.',1;
    SELECT MaHoaDon AS InvoiceId,@PaymentId AS PaymentId,TongTien AS Amount
    FROM dbo.HoaDon
    WHERE MaHoaDon=@MaHoaDon AND DaXoa=0 AND TrangThai=N'Chưa thanh toán';
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_SandboxWebhook
    @EventId NVARCHAR(100),@PaymentId NVARCHAR(100),@MaHoaDon NVARCHAR(30),
    @SoTien DECIMAL(18,2),@TrangThai NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NULLIF(LTRIM(RTRIM(@EventId)),N'') IS NULL
       OR NULLIF(LTRIM(RTRIM(@PaymentId)),N'') IS NULL OR @SoTien<=0
       OR @TrangThai<>N'SUCCEEDED'
        THROW 50203,N'Invalid sandbox payment event.',1;

    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @ExistingPaymentId NVARCHAR(100),@ExistingInvoiceId NVARCHAR(30),@ExistingAmount DECIMAL(18,2);
        SELECT @ExistingPaymentId=PaymentId,@ExistingInvoiceId=MaHoaDon,@ExistingAmount=SoTien
        FROM dbo.ThanhToanSandboxWebhook WITH(UPDLOCK,HOLDLOCK)
        WHERE EventId=@EventId;
        IF @ExistingPaymentId IS NOT NULL
        BEGIN
            IF @ExistingPaymentId<>@PaymentId OR @ExistingInvoiceId<>@MaHoaDon OR @ExistingAmount<>@SoTien
                THROW 50204,N'Event ID was already used with different data.',1;
            COMMIT TRANSACTION;
            RETURN;
        END;
        IF EXISTS(SELECT 1 FROM dbo.ThanhToanSandboxWebhook WITH(UPDLOCK,HOLDLOCK) WHERE PaymentId=@PaymentId)
            THROW 50204,N'Payment ID has already been processed.',1;

        DECLARE @InvoiceTotal DECIMAL(18,2);
        SELECT @InvoiceTotal=TongTien
        FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK)
        WHERE MaHoaDon=@MaHoaDon AND DaXoa=0 AND TrangThai=N'Chưa thanh toán';
        IF @InvoiceTotal IS NULL THROW 50205,N'Invoice is missing or no longer awaiting payment.',1;
        IF @InvoiceTotal<>@SoTien THROW 50206,N'Payment amount does not match invoice.',1;

        UPDATE dbo.HoaDon
        SET TrangThai=N'Đã thanh toán',PhuongThucThanhToan=N'Sandbox online',NgayThanhToan=SYSUTCDATETIME()
        WHERE MaHoaDon=@MaHoaDon AND TrangThai=N'Chưa thanh toán' AND DaXoa=0;
        INSERT dbo.HoaDonThanhToan(MaHoaDon,LoaiGiaoDich,SoTien,PhuongThuc,MaGiaoDichNgoai,LyDo,NguoiThucHien)
        VALUES(@MaHoaDon,N'THU',@SoTien,N'Sandbox online',@PaymentId,N'Sandbox payment',N'Sandbox webhook');
        INSERT dbo.ThanhToanSandboxWebhook(EventId,PaymentId,MaHoaDon,SoTien,TrangThai)
        VALUES(@EventId,@PaymentId,@MaHoaDon,@SoTien,@TrangThai);
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

/* Directory, clinician specialty/profile and recurring working schedule. */
CREATE OR ALTER PROCEDURE dbo.sp_Clinic_BacSiChuyenKhoa_DanhSach
    @ChuyenKhoa NVARCHAR(150)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.MaTaiKhoan AS AccountId,CONCAT(N'BS. ',t.HoTen) AS Doctor,
           ck.TenChuyenKhoa AS Specialty,ISNULL(bsck.HoSo,N'') AS Profile
    FROM dbo.BacSiChuyenKhoa bsck
    JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=bsck.MaTaiKhoan AND t.DangHoatDong=1
    JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro AND v.TenVaiTro=N'Bác sĩ'
    JOIN dbo.ChuyenKhoa ck ON ck.MaChuyenKhoa=bsck.MaChuyenKhoa AND ck.DangHoatDong=1
    WHERE (@ChuyenKhoa IS NULL OR @ChuyenKhoa=N'' OR ck.TenChuyenKhoa=@ChuyenKhoa)
    ORDER BY ck.TenChuyenKhoa,t.HoTen;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Clinic_BacSiChuyenKhoa_CapNhat
    @MaTaiKhoan NVARCHAR(20),@ChuyenKhoa NVARCHAR(150),@HoSo NVARCHAR(1000)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NOT EXISTS(SELECT 1 FROM dbo.TaiKhoan t JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
                  WHERE t.MaTaiKhoan=@MaTaiKhoan AND t.DangHoatDong=1 AND v.TenVaiTro=N'Bác sĩ')
        THROW 50301,N'Tài khoản bác sĩ không tồn tại hoặc không hoạt động.',1;
    IF NULLIF(LTRIM(RTRIM(@ChuyenKhoa)),N'') IS NULL
        THROW 50302,N'Chuyên khoa là bắt buộc.',1;
    BEGIN TRANSACTION;
    DECLARE @MaChuyenKhoa INT;
    SELECT @MaChuyenKhoa=MaChuyenKhoa FROM dbo.ChuyenKhoa WITH(UPDLOCK,HOLDLOCK)
    WHERE TenChuyenKhoa=LTRIM(RTRIM(@ChuyenKhoa));
    IF @MaChuyenKhoa IS NULL
    BEGIN
        INSERT dbo.ChuyenKhoa(TenChuyenKhoa) VALUES(LTRIM(RTRIM(@ChuyenKhoa)));
        SET @MaChuyenKhoa=CONVERT(INT,SCOPE_IDENTITY());
    END;
    IF EXISTS(SELECT 1 FROM dbo.BacSiChuyenKhoa WHERE MaTaiKhoan=@MaTaiKhoan AND MaChuyenKhoa=@MaChuyenKhoa)
        UPDATE dbo.BacSiChuyenKhoa SET HoSo=NULLIF(LTRIM(RTRIM(@HoSo)),N'')
        WHERE MaTaiKhoan=@MaTaiKhoan AND MaChuyenKhoa=@MaChuyenKhoa;
    ELSE
        INSERT dbo.BacSiChuyenKhoa(MaTaiKhoan,MaChuyenKhoa,HoSo)
        VALUES(@MaTaiKhoan,@MaChuyenKhoa,NULLIF(LTRIM(RTRIM(@HoSo)),N''));
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Clinic_BacSiLichLamViec_DanhSach
    @MaTaiKhoan NVARCHAR(20)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.MaTaiKhoan AS AccountId,CONCAT(N'BS. ',t.HoTen) AS Doctor,
           ck.TenChuyenKhoa AS Specialty,l.NgayTrongTuan AS DayOfWeek,
           l.GioBatDau AS StartTime,l.GioKetThuc AS EndTime,l.DangHoatDong AS IsActive
    FROM dbo.BacSiLichLamViec l
    JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=l.MaTaiKhoan
    LEFT JOIN dbo.BacSiChuyenKhoa bsck ON bsck.MaTaiKhoan=t.MaTaiKhoan
    LEFT JOIN dbo.ChuyenKhoa ck ON ck.MaChuyenKhoa=bsck.MaChuyenKhoa
    WHERE @MaTaiKhoan IS NULL OR t.MaTaiKhoan=@MaTaiKhoan
    ORDER BY t.HoTen,l.NgayTrongTuan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Clinic_BacSiLichLamViec_CapNhat
    @MaTaiKhoan NVARCHAR(20),@DanhSachJson NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF ISJSON(@DanhSachJson)<>1 THROW 50303,N'Danh sách lịch làm việc không hợp lệ.',1;
    IF NOT EXISTS(SELECT 1 FROM dbo.TaiKhoan t JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
                  WHERE t.MaTaiKhoan=@MaTaiKhoan AND t.DangHoatDong=1 AND v.TenVaiTro=N'Bác sĩ')
        THROW 50301,N'Tài khoản bác sĩ không tồn tại hoặc không hoạt động.',1;
    IF EXISTS(SELECT 1 FROM OPENJSON(@DanhSachJson) WITH(DayOfWeek TINYINT '$.DayOfWeek',StartTime TIME(0) '$.StartTime',EndTime TIME(0) '$.EndTime',IsActive BIT '$.IsActive')
              WHERE DayOfWeek>6 OR StartTime IS NULL OR EndTime IS NULL OR StartTime>=EndTime)
        THROW 50304,N'Giờ làm việc phải hợp lệ và không vượt qua nửa đêm.',1;
    BEGIN TRANSACTION;
    DELETE dbo.BacSiLichLamViec WHERE MaTaiKhoan=@MaTaiKhoan;
    INSERT dbo.BacSiLichLamViec(MaTaiKhoan,NgayTrongTuan,GioBatDau,GioKetThuc,DangHoatDong)
    SELECT @MaTaiKhoan,DayOfWeek,StartTime,EndTime,COALESCE(IsActive,1)
    FROM OPENJSON(@DanhSachJson) WITH(DayOfWeek TINYINT '$.DayOfWeek',StartTime TIME(0) '$.StartTime',EndTime TIME(0) '$.EndTime',IsActive BIT '$.IsActive');
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Clinic_LichHen_KhungGio
    @Ngay DATE,@ChuyenKhoa NVARCHAR(150),@BacSi NVARCHAR(150)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @Ngay IS NULL OR @Ngay<CONVERT(DATE,SYSUTCDATETIME())
        THROW 50305,N'Ngày tra cứu phải là hôm nay hoặc trong tương lai.',1;
    DECLARE @Thu TINYINT=(DATEPART(WEEKDAY,@Ngay)+@@DATEFIRST-2)%7;
    ;WITH Doctors AS
    (
        SELECT DISTINCT t.MaTaiKhoan,t.HoTen,ck.TenChuyenKhoa,l.GioBatDau,l.GioKetThuc
        FROM dbo.TaiKhoan t
        JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro AND v.TenVaiTro=N'Bác sĩ'
        JOIN dbo.BacSiChuyenKhoa bsck ON bsck.MaTaiKhoan=t.MaTaiKhoan
        JOIN dbo.ChuyenKhoa ck ON ck.MaChuyenKhoa=bsck.MaChuyenKhoa AND ck.DangHoatDong=1
        JOIN dbo.BacSiLichLamViec l ON l.MaTaiKhoan=t.MaTaiKhoan AND l.DangHoatDong=1 AND l.NgayTrongTuan=@Thu
        WHERE t.DangHoatDong=1 AND ck.TenChuyenKhoa=@ChuyenKhoa
          AND (@BacSi IS NULL OR @BacSi=N'' OR t.HoTen=@BacSi OR CONCAT(N'BS. ',t.HoTen)=@BacSi)
    ), Numbers AS
    (
        SELECT 0 AS N UNION ALL SELECT N+1 FROM Numbers WHERE N<47
    ), LocalSlots AS
    (
        SELECT DATEADD(MINUTE,n.N*30,DATEADD(SECOND,DATEDIFF(SECOND,CONVERT(TIME(0),'00:00'),d.GioBatDau),CONVERT(DATETIME2,@Ngay))) AS StartLocalAt,
               d.HoTen,d.TenChuyenKhoa
        FROM Doctors d CROSS JOIN Numbers n
        WHERE DATEADD(MINUTE,(n.N+1)*30,d.GioBatDau)<=d.GioKetThuc
    ), Slots AS
    (
        SELECT CONVERT(DATETIME2,(l.StartLocalAt AT TIME ZONE 'SE Asia Standard Time') AT TIME ZONE 'UTC') AS StartAt,
               l.HoTen,l.TenChuyenKhoa
        FROM LocalSlots l
    )
    SELECT s.StartAt,CONCAT(N'BS. ',s.HoTen) AS Doctor,s.TenChuyenKhoa AS Specialty
    FROM Slots s
    WHERE s.StartAt>SYSUTCDATETIME()
      AND NOT EXISTS
      (
          SELECT 1 FROM dbo.LichHen h
          WHERE h.DaXoa=0 AND h.BacSi IN(s.HoTen,CONCAT(N'BS. ',s.HoTen))
            AND h.TrangThai NOT IN(N'Đã hủy',N'Đã huỷ',N'Đã hủy bỏ',N'Đã từ chối',N'Không đến')
            AND s.StartAt<DATEADD(MINUTE,30,h.ThoiGianHen)
            AND DATEADD(MINUTE,30,s.StartAt)>h.ThoiGianHen
      )
    ORDER BY s.StartAt,s.HoTen
    OPTION(MAXRECURSION 50);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Clinic_LichHen_BenhNhanDoiLich
    @MaLichHen NVARCHAR(30),@MaBenhNhan NVARCHAR(30),@BacSi NVARCHAR(150),
    @ChuyenKhoa NVARCHAR(150),@ThoiGianHen DATETIME2,@LyDoKham NVARCHAR(500)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @Status NVARCHAR(40),@CurrentPatient NVARCHAR(30),@Now DATETIME2=SYSUTCDATETIME(),
                @ThoiGianHenLocal DATETIME2=CONVERT(DATETIME2,(@ThoiGianHen AT TIME ZONE 'UTC') AT TIME ZONE 'SE Asia Standard Time');
        SELECT @CurrentPatient=MaBenhNhan,@Status=TrangThai
        FROM dbo.LichHen WITH(UPDLOCK,HOLDLOCK) WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @CurrentPatient IS NULL THROW 50001,N'Không tìm thấy lịch hẹn.',1;
        IF @CurrentPatient<>@MaBenhNhan THROW 50306,N'Lịch hẹn không thuộc bệnh nhân đăng nhập.',1;
        IF @Status NOT IN(N'Chờ xác nhận',N'Đã xác nhận') OR @ThoiGianHen<=@Now
            THROW 50307,N'Lịch hẹn đã bắt đầu hoặc không thể đổi lịch.',1;
        IF EXISTS(SELECT 1 FROM dbo.LanKham WHERE MaLichHen=@MaLichHen AND DaXoa=0)
            THROW 50307,N'Lịch hẹn đã được mở hồ sơ khám, không thể đổi lịch.',1;
        IF NOT EXISTS
        (
            SELECT 1 FROM dbo.BacSiChuyenKhoa bsck
            JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=bsck.MaTaiKhoan AND t.DangHoatDong=1
            JOIN dbo.ChuyenKhoa ck ON ck.MaChuyenKhoa=bsck.MaChuyenKhoa AND ck.DangHoatDong=1
            JOIN dbo.BacSiLichLamViec l ON l.MaTaiKhoan=t.MaTaiKhoan AND l.DangHoatDong=1
             AND l.NgayTrongTuan=(DATEPART(WEEKDAY,@ThoiGianHenLocal)+@@DATEFIRST-2)%7
             AND CONVERT(TIME(0),@ThoiGianHenLocal)>=l.GioBatDau
             AND DATEADD(MINUTE,30,CONVERT(TIME(0),@ThoiGianHenLocal))<=l.GioKetThuc
            WHERE ck.TenChuyenKhoa=@ChuyenKhoa AND (t.HoTen=@BacSi OR CONCAT(N'BS. ',t.HoTen)=@BacSi)
        ) THROW 50308,N'Bác sĩ không có lịch làm việc trong khung giờ này.',1;
        IF EXISTS
        (
            SELECT 1 FROM dbo.LichHen h
            WHERE h.DaXoa=0 AND h.MaLichHen<>@MaLichHen AND h.BacSi IN
                (@BacSi,CASE WHEN LEFT(@BacSi,4)=N'BS. '
                             THEN SUBSTRING(@BacSi,5,150)
                             ELSE CONCAT(N'BS. ',@BacSi) END)
              AND h.TrangThai NOT IN(N'Đã hủy',N'Đã huỷ',N'Đã hủy bỏ',N'Đã từ chối',N'Không đến')
              AND @ThoiGianHen<DATEADD(MINUTE,30,h.ThoiGianHen)
              AND DATEADD(MINUTE,30,@ThoiGianHen)>h.ThoiGianHen
        ) THROW 50309,N'Khung giờ vừa được đặt bởi lịch hẹn khác.',1;
        UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
        WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
        UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
        WHERE MaLichHen=@MaLichHen AND TrangThai IN(N'CHO_GUI',N'DA_DAY_HANG_DOI');
        UPDATE dbo.LichHen SET BacSi=@BacSi,ChuyenKhoa=@ChuyenKhoa,ThoiGianHen=@ThoiGianHen,
            LyDoKham=@LyDoKham,TrangThai=N'Chờ xác nhận'
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        INSERT dbo.LichHenNhac(MaLichHen,Kenh,ThoiGianDuKien,DiaChiNhan,TrangThai,NoiDung)
        SELECT @MaLichHen,x.Kenh,m.ThoiGianDuKien,x.DiaChiNhan,N'CHO_GUI',m.NoiDung
        FROM dbo.BenhNhan b
        CROSS APPLY(SELECT N'EMAIL' AS Kenh,NULLIF(LTRIM(RTRIM(b.Email)),N'') AS DiaChiNhan
                    UNION ALL SELECT N'SMS',NULLIF(LTRIM(RTRIM(b.SoDienThoai)),N'')) x
        CROSS APPLY(VALUES(@Now,CONCAT(N'Lịch hẹn đã được đổi: ',@ChuyenKhoa,N', ',CONVERT(NVARCHAR(20),@ThoiGianHenLocal,120),N'.')),
                    (DATEADD(HOUR,-2,@ThoiGianHen),CONCAT(N'Nhắc bạn có lịch khám ',@ChuyenKhoa,N' vào ',CONVERT(NVARCHAR(20),@ThoiGianHenLocal,120),N'.'))) m(ThoiGianDuKien,NoiDung)
        WHERE b.MaBenhNhan=@MaBenhNhan AND b.DaXoa=0 AND x.DiaChiNhan IS NOT NULL AND m.ThoiGianDuKien>=@Now;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Clinic_LichHen_CheckIn @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.LichHen WITH(UPDLOCK)
    SET TrangThai=N'Đã tiếp nhận'
    WHERE MaLichHen=@MaLichHen AND DaXoa=0 AND TrangThai=N'Đã xác nhận'
      AND CONVERT(DATE,(ThoiGianHen AT TIME ZONE 'UTC') AT TIME ZONE 'SE Asia Standard Time')
          =CONVERT(DATE,(SYSUTCDATETIME() AT TIME ZONE 'UTC') AT TIME ZONE 'SE Asia Standard Time');
    IF @@ROWCOUNT=0 THROW 50310,N'Lịch hẹn không thể check-in: chưa xác nhận, không phải ngày hôm nay hoặc đã xử lý.',1;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_Clinic_LichHen_KhongDen @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.LichHen WITH(UPDLOCK)
    SET TrangThai=N'Không đến'
    WHERE MaLichHen=@MaLichHen AND DaXoa=0 AND ThoiGianHen<SYSUTCDATETIME()
      AND TrangThai IN(N'Đã xác nhận',N'Chờ xác nhận');
    IF @@ROWCOUNT=0 THROW 50311,N'Lịch hẹn chưa đến hạn hoặc đã được xử lý.',1;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_CanLamSang_ChiTiet @MaCanLamSang NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT c.MaCanLamSang AS Id,c.MaLanKham AS EncounterId,c.MaBenhNhan AS PatientId,
           c.LoaiXetNghiem AS Type,ISNULL(c.ChiDinh,N'') AS [Order],ISNULL(c.KetQua,N'') AS Result,
           ISNULL(c.DonVi,N'') AS Unit,c.TrangThai AS Status,c.NgayChiDinh AS OrderedAt,
           c.NgayThucHien AS PerformedAt,ISNULL(c.NguoiThucHien,N'') AS PerformedBy,
           ISNULL(c.TepKetQua,N'') AS ResultFile
    FROM dbo.CanLamSang c
    JOIN dbo.BenhNhan b ON b.MaBenhNhan=c.MaBenhNhan
    WHERE c.MaCanLamSang=@MaCanLamSang AND c.DaXoa=0 AND b.DaXoa=0;
END;
GO
