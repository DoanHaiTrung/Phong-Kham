USE PhongKhamm;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF EXISTS
(
    SELECT 1
    FROM sys.check_constraints
    WHERE name = N'CK_DonThuoc_TrangThai'
      AND parent_object_id = OBJECT_ID(N'dbo.DonThuoc')
      AND definition NOT LIKE N'%Chờ cấp phát%'
)
    ALTER TABLE dbo.DonThuoc DROP CONSTRAINT CK_DonThuoc_TrangThai;
GO

UPDATE d
SET TrangThai = CASE
    WHEN d.TrangThai IN (N'Đã cấp phát', N'Đã thanh toán') THEN N'Đã cấp phát'
    WHEN d.TrangThai IN (N'Chưa cấp', N'Chưa cấp - Đã thanh toán')
         AND
         (
             d.TrangThai = N'Chưa cấp - Đã thanh toán'
             OR EXISTS
             (
                 SELECT 1 FROM dbo.AuditLog a
                 WHERE a.DoiTuong=N'Đơn thuốc' AND a.MaBanGhi=d.MaDonThuoc
                   AND a.HanhDong=N'Ghi nhận chưa cấp'
             )
             OR EXISTS
             (
                 SELECT 1 FROM dbo.HoaDon h
                 WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0
             )
         ) THEN N'Chưa cấp'
    ELSE N'Chờ cấp phát'
END
FROM dbo.DonThuoc d
WHERE d.TrangThai NOT IN (N'Chờ cấp phát', N'Đã cấp phát', N'Chưa cấp', N'Chờ thuốc', N'Cần đổi thuốc')
   OR
   (
       d.TrangThai=N'Chưa cấp'
       AND NOT EXISTS
       (
           SELECT 1 FROM dbo.AuditLog a
           WHERE a.DoiTuong=N'Đơn thuốc' AND a.MaBanGhi=d.MaDonThuoc
             AND a.HanhDong=N'Ghi nhận chưa cấp'
       )
       AND NOT EXISTS
       (
           SELECT 1 FROM dbo.HoaDon h
           WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0
       )
   );
GO
IF OBJECT_ID(N'dbo.CK_DonThuoc_TrangThai', N'C') IS NOT NULL
    ALTER TABLE dbo.DonThuoc DROP CONSTRAINT CK_DonThuoc_TrangThai;
GO
ALTER TABLE dbo.DonThuoc WITH CHECK ADD CONSTRAINT CK_DonThuoc_TrangThai
    CHECK (TrangThai IN (N'Chờ cấp phát', N'Chờ thuốc', N'Cần đổi thuốc', N'Chưa cấp', N'Đã cấp phát'));
GO
IF COL_LENGTH(N'dbo.DonThuoc', N'NgayChoThuoc') IS NULL ALTER TABLE dbo.DonThuoc ADD NgayChoThuoc DATETIME2 NULL;
IF COL_LENGTH(N'dbo.DonThuoc', N'DaBaoThuoc') IS NULL
    ALTER TABLE dbo.DonThuoc ADD DaBaoThuoc BIT NOT NULL CONSTRAINT DF_DonThuoc_DaBaoThuoc DEFAULT 0;
GO
/* Hóa đơn đã thu tiền thuốc của từng đơn (tiền dịch vụ và tiền thuốc có thể thu hai lần). */
IF COL_LENGTH(N'dbo.DonThuoc', N'MaHoaDonThuoc') IS NULL
BEGIN
    ALTER TABLE dbo.DonThuoc ADD MaHoaDonThuoc NVARCHAR(30) NULL;
    EXEC sys.sp_executesql N'UPDATE d SET MaHoaDonThuoc =
        (SELECT TOP (1) h.MaHoaDon FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TienThuoc>0)
        FROM dbo.DonThuoc d WHERE d.TrangThai=N''Đã cấp phát'';';
END;
GO

IF COL_LENGTH(N'dbo.LichHen',N'ThoiDiemTiepNhan') IS NULL
    ALTER TABLE dbo.LichHen ADD ThoiDiemTiepNhan DATETIME2 NULL;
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

IF COL_LENGTH(N'dbo.TaiKhoan', N'CCCD') IS NULL
    ALTER TABLE dbo.TaiKhoan ADD CCCD VARCHAR(12) NULL;
GO
/* Danh sách chuyên khoa khám dùng chung cho đặt lịch, dịch vụ và hồ sơ bác sĩ. */
CREATE OR ALTER VIEW dbo.vw_ChuyenKhoa
AS
SELECT ThuTu,Name FROM (VALUES
    (1,N'Nội tổng quát'),
    (2,N'Nhi khoa'),
    (3,N'Tai mũi họng'),
    (4,N'Da liễu'),
    (5,N'Sản phụ khoa'),
    (6,N'Mắt'),
    (7,N'Răng hàm mặt'),
    (8,N'Cơ xương khớp'),
    (9,N'Tim mạch'),
    (10,N'Thần kinh')) AS k(ThuTu,Name);
GO
IF COL_LENGTH(N'dbo.DichVu',N'ChuyenKhoa') IS NULL
    ALTER TABLE dbo.DichVu ADD ChuyenKhoa NVARCHAR(150) NULL;
GO
CREATE OR ALTER PROCEDURE dbo.sp_NhanVien_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT ISNULL(nv.MaNhanVien, N'') AS Id, t.MaTaiKhoan AS AccountId,
           ISNULL(t.TenDangNhap, N'') AS Username, t.HoTen AS Name,
           ISNULL(t.Email, N'') AS Email, ISNULL(t.SoDienThoai, N'') AS Phone,
           t.DangHoatDong AS IsActive, v.TenVaiTro AS Role,
           ISNULL(nv.ChucDanh, v.TenVaiTro) AS Position, ISNULL(nv.BoPhan, N'') AS Department,
           nv.NgayVaoLam AS StartDate, ISNULL(nv.DangLamViec, t.DangHoatDong) AS IsWorking, ISNULL(t.CCCD, N'') AS CitizenId,
           ISNULL(nv.HocVi, N'') AS Degree, nv.NgaySinh AS DateOfBirth, ISNULL(nv.GioiTinh, N'') AS Gender,
           ISNULL(nv.DiaChi, N'') AS Address, ISNULL(nv.ChungChiHanhNghe, N'') AS LicenseNumber,
           nv.SoNamKinhNghiem AS ExperienceYears, ISNULL(nv.GioiThieu, N'') AS Biography
    FROM dbo.TaiKhoan t
    INNER JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
    LEFT JOIN dbo.NhanVien nv ON nv.MaTaiKhoan=t.MaTaiKhoan
    WHERE v.TenVaiTro IN (N'Admin',N'Bác sĩ',N'Dược sĩ',N'Lễ tân')
      AND ISNULL(nv.DaXoa,0)=0
      AND (nv.MaNhanVien IS NOT NULL OR (v.TenVaiTro=N'Bác sĩ' AND t.DangHoatDong=1))
    ORDER BY t.HoTen, nv.MaNhanVien;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_NhanVien_Them
    @MaTaiKhoan NVARCHAR(20), @HoTen NVARCHAR(150), @Email VARCHAR(150)=NULL,
    @SoDienThoai VARCHAR(20)=NULL, @ChucDanh NVARCHAR(80), @BoPhan NVARCHAR(120)=NULL,
    @NgayVaoLam DATE=NULL, @DangLamViec BIT=1, @CCCD VARCHAR(12)=NULL,
    @HocVi NVARCHAR(100)=NULL, @NgaySinh DATE=NULL, @GioiTinh NVARCHAR(10)=NULL, @DiaChi NVARCHAR(250)=NULL,
    @ChungChiHanhNghe NVARCHAR(50)=NULL, @SoNamKinhNghiem INT=NULL, @GioiThieu NVARCHAR(1000)=NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan t JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
                   WHERE t.MaTaiKhoan=@MaTaiKhoan AND v.TenVaiTro IN (N'Admin',N'Bác sĩ',N'Dược sĩ',N'Lễ tân'))
        THROW 52001,N'Tài khoản không thuộc nhóm nhân sự hợp lệ.',1;
    IF EXISTS (SELECT 1 FROM dbo.NhanVien WHERE MaTaiKhoan=@MaTaiKhoan AND DaXoa=1)
        THROW 50153,N'Hồ sơ này đang trong thùng rác, hãy khôi phục.',1;
    IF EXISTS (SELECT 1 FROM dbo.NhanVien WHERE MaTaiKhoan=@MaTaiKhoan)
        THROW 52002,N'Tài khoản đã có hồ sơ nhân sự.',1;
    IF NULLIF(@CCCD,'') IS NOT NULL AND (LEN(@CCCD) NOT IN (9,12) OR @CCCD LIKE '%[^0-9]%')
        THROW 50002,N'CCCD phải gồm 9 hoặc 12 chữ số.',1;
    IF EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE CCCD=NULLIF(@CCCD,'') AND MaTaiKhoan<>@MaTaiKhoan)
        THROW 50012,N'CCCD này đã thuộc tài khoản khác.',1;
    IF EXISTS (SELECT 1 FROM dbo.TaiKhoan t JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
               WHERE t.MaTaiKhoan=@MaTaiKhoan AND v.TenVaiTro=N'Bác sĩ')
       AND NOT EXISTS (SELECT 1 FROM dbo.vw_ChuyenKhoa WHERE Name=@BoPhan)
        THROW 50144,N'Bác sĩ phải được chọn một chuyên khoa khám.',1;
    IF @NgaySinh > CAST(SYSUTCDATETIME() AS DATE) OR @NgaySinh < '1900-01-01'
        THROW 50145,N'Ngày sinh không hợp lệ.',1;
    IF @SoNamKinhNghiem < 0 OR @SoNamKinhNghiem > 80
        THROW 50146,N'Số năm kinh nghiệm không hợp lệ.',1;
    UPDATE dbo.TaiKhoan SET HoTen=@HoTen,Email=NULLIF(@Email,''),SoDienThoai=NULLIF(@SoDienThoai,''),CCCD=COALESCE(NULLIF(@CCCD,''),CCCD) WHERE MaTaiKhoan=@MaTaiKhoan;
    INSERT dbo.NhanVien(MaNhanVien,MaTaiKhoan,ChucDanh,BoPhan,NgayVaoLam,DangLamViec)
    VALUES(CONCAT(N'NV-',@MaTaiKhoan),@MaTaiKhoan,@ChucDanh,NULLIF(@BoPhan,N''),@NgayVaoLam,@DangLamViec);
    UPDATE dbo.NhanVien SET
        HocVi=CASE WHEN @HocVi IS NULL THEN HocVi ELSE NULLIF(@HocVi,N'') END,
        NgaySinh=COALESCE(@NgaySinh,NgaySinh),
        GioiTinh=CASE WHEN @GioiTinh IS NULL THEN GioiTinh ELSE NULLIF(@GioiTinh,N'') END,
        DiaChi=CASE WHEN @DiaChi IS NULL THEN DiaChi ELSE NULLIF(@DiaChi,N'') END,
        ChungChiHanhNghe=CASE WHEN @ChungChiHanhNghe IS NULL THEN ChungChiHanhNghe ELSE NULLIF(@ChungChiHanhNghe,N'') END,
        SoNamKinhNghiem=COALESCE(@SoNamKinhNghiem,SoNamKinhNghiem),
        GioiThieu=CASE WHEN @GioiThieu IS NULL THEN GioiThieu ELSE NULLIF(@GioiThieu,N'') END
    WHERE MaTaiKhoan=@MaTaiKhoan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_NhanVien_Sua
    @MaTaiKhoan NVARCHAR(20), @HoTen NVARCHAR(150), @Email VARCHAR(150)=NULL,
    @SoDienThoai VARCHAR(20)=NULL, @ChucDanh NVARCHAR(80), @BoPhan NVARCHAR(120)=NULL,
    @NgayVaoLam DATE=NULL, @DangLamViec BIT=1, @CCCD VARCHAR(12)=NULL,
    @HocVi NVARCHAR(100)=NULL, @NgaySinh DATE=NULL, @GioiTinh NVARCHAR(10)=NULL, @DiaChi NVARCHAR(250)=NULL,
    @ChungChiHanhNghe NVARCHAR(50)=NULL, @SoNamKinhNghiem INT=NULL, @GioiThieu NVARCHAR(1000)=NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan t JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
                   WHERE t.MaTaiKhoan=@MaTaiKhoan AND v.TenVaiTro IN (N'Admin',N'Bác sĩ',N'Dược sĩ',N'Lễ tân'))
        THROW 52003,N'Không tìm thấy hồ sơ nhân sự.',1;
    IF NULLIF(@CCCD,'') IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.TaiKhoan
        WHERE MaTaiKhoan=@MaTaiKhoan AND NULLIF(CCCD,'') IS NOT NULL AND CCCD<>@CCCD)
        THROW 50147, N'CCCD đã đăng ký, không được sửa.', 1;
    IF NULLIF(@CCCD,'') IS NOT NULL AND (LEN(@CCCD) NOT IN (9,12) OR @CCCD LIKE '%[^0-9]%')
        THROW 50002,N'CCCD phải gồm 9 hoặc 12 chữ số.',1;
    IF EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE CCCD=NULLIF(@CCCD,'') AND MaTaiKhoan<>@MaTaiKhoan)
        THROW 50012,N'CCCD này đã thuộc tài khoản khác.',1;
    IF EXISTS (SELECT 1 FROM dbo.TaiKhoan t JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
               WHERE t.MaTaiKhoan=@MaTaiKhoan AND v.TenVaiTro=N'Bác sĩ')
       AND NOT EXISTS (SELECT 1 FROM dbo.vw_ChuyenKhoa WHERE Name=@BoPhan)
        THROW 50144,N'Bác sĩ phải được chọn một chuyên khoa khám.',1;
    IF @NgaySinh > CAST(SYSUTCDATETIME() AS DATE) OR @NgaySinh < '1900-01-01'
        THROW 50145,N'Ngày sinh không hợp lệ.',1;
    IF @SoNamKinhNghiem < 0 OR @SoNamKinhNghiem > 80
        THROW 50146,N'Số năm kinh nghiệm không hợp lệ.',1;
    UPDATE dbo.TaiKhoan SET HoTen=@HoTen,Email=NULLIF(@Email,''),SoDienThoai=NULLIF(@SoDienThoai,''),CCCD=COALESCE(NULLIF(@CCCD,''),CCCD) WHERE MaTaiKhoan=@MaTaiKhoan;
    UPDATE dbo.NhanVien SET ChucDanh=@ChucDanh,BoPhan=NULLIF(@BoPhan,N''),NgayVaoLam=@NgayVaoLam,DangLamViec=@DangLamViec WHERE MaTaiKhoan=@MaTaiKhoan;
    IF @@ROWCOUNT=0
        INSERT dbo.NhanVien(MaNhanVien,MaTaiKhoan,ChucDanh,BoPhan,NgayVaoLam,DangLamViec)
        VALUES(CONCAT(N'NV-',@MaTaiKhoan),@MaTaiKhoan,@ChucDanh,NULLIF(@BoPhan,N''),@NgayVaoLam,@DangLamViec);
    UPDATE dbo.NhanVien SET
        HocVi=CASE WHEN @HocVi IS NULL THEN HocVi ELSE NULLIF(@HocVi,N'') END,
        NgaySinh=COALESCE(@NgaySinh,NgaySinh),
        GioiTinh=CASE WHEN @GioiTinh IS NULL THEN GioiTinh ELSE NULLIF(@GioiTinh,N'') END,
        DiaChi=CASE WHEN @DiaChi IS NULL THEN DiaChi ELSE NULLIF(@DiaChi,N'') END,
        ChungChiHanhNghe=CASE WHEN @ChungChiHanhNghe IS NULL THEN ChungChiHanhNghe ELSE NULLIF(@ChungChiHanhNghe,N'') END,
        SoNamKinhNghiem=COALESCE(@SoNamKinhNghiem,SoNamKinhNghiem),
        GioiThieu=CASE WHEN @GioiThieu IS NULL THEN GioiThieu ELSE NULLIF(@GioiThieu,N'') END
    WHERE MaTaiKhoan=@MaTaiKhoan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_NhanVien_Xoa @MaTaiKhoan NVARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Ten NVARCHAR(250), @Cu BIT;
    SELECT @Ten = t.HoTen, @Cu = t.DangHoatDong FROM dbo.NhanVien nv JOIN dbo.TaiKhoan t ON t.MaTaiKhoan = nv.MaTaiKhoan WHERE nv.MaTaiKhoan = @MaTaiKhoan AND nv.DaXoa = 0;
    IF @Ten IS NULL THROW 50001, N'Không tìm thấy dữ liệu cần xóa.', 1;
    INSERT dbo.ThungRac(Loai, MaBanGhi, TenHienThi, TrangThaiCu) VALUES (N'Nhân sự', @MaTaiKhoan, @Ten, @Cu);
    UPDATE dbo.NhanVien SET DaXoa = 1 WHERE MaTaiKhoan = @MaTaiKhoan;
    UPDATE dbo.TaiKhoan SET DangHoatDong = 0 WHERE MaTaiKhoan = @MaTaiKhoan;
    COMMIT;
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
           h.NgayDat AS BookedAt,
           ISNULL(h.ChuyenKhoa, N'Chưa phân loại') AS Specialty,
           h.BacSi AS Doctor,
           ISNULL(h.LyDoKham, N'') AS Reason,
           ISNULL(svc.ServiceSummary,N'') AS ServiceSummary,
           ISNULL(svc.ServiceTotal,0) AS ServiceTotal,
           h.TrangThai AS Status,
           CAST(CASE WHEN h.TrangThai IN (N'Không tới',N'Đã check-in') AND DATEDIFF(MINUTE,h.ThoiDiemTiepNhan,SYSUTCDATETIME())<=60
                     THEN 1 ELSE 0 END AS BIT) AS CanUndo
    FROM dbo.LichHen h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    OUTER APPLY
    (
        SELECT STRING_AGG(dv.TenDichVu,N', ') AS ServiceSummary,
               SUM(ldv.SoLuong*ldv.DonGia) AS ServiceTotal
        FROM dbo.LichHenDichVu ldv JOIN dbo.DichVu dv ON dv.MaDichVu=ldv.MaDichVu
        WHERE ldv.MaLichHen=h.MaLichHen
    ) svc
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
           h.NgayDat AS BookedAt,
           ISNULL(h.ChuyenKhoa, N'') AS Specialty,
           h.BacSi AS Doctor,
           ISNULL(h.LyDoKham, N'') AS Reason,
           ISNULL(svc.ServiceSummary,N'') AS ServiceSummary,
           ISNULL(svc.ServiceTotal,0) AS ServiceTotal,
           ISNULL(svc.ServiceCodes,N'') AS ServiceCodes,
           h.TrangThai AS Status,
           CAST(CASE WHEN h.TrangThai IN (N'Không tới',N'Đã check-in') AND DATEDIFF(MINUTE,h.ThoiDiemTiepNhan,SYSUTCDATETIME())<=60
                     THEN 1 ELSE 0 END AS BIT) AS CanUndo
    FROM dbo.LichHen h
    INNER JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    OUTER APPLY
    (
        SELECT STRING_AGG(dv.TenDichVu,N', ') AS ServiceSummary,
               SUM(ldv.SoLuong*ldv.DonGia) AS ServiceTotal,
               STRING_AGG(CONVERT(NVARCHAR(MAX),dv.MaDichVu),N',') AS ServiceCodes
        FROM dbo.LichHenDichVu ldv JOIN dbo.DichVu dv ON dv.MaDichVu=ldv.MaDichVu
        WHERE ldv.MaLichHen=h.MaLichHen
    ) svc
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
           ISNULL(CCCD, N'') AS CitizenId,
           NgaySinh AS DateOfBirth,
           GioiTinh AS Gender,
           SoDienThoai AS Phone,
           ISNULL(LienHeKhanCapHoTen, N'') AS EmergencyContactName,
           ISNULL(LienHeKhanCapSoDienThoai, '') AS EmergencyContactPhone,
           ISNULL(Email, N'') AS Email,
           ISNULL(DiaChi, N'') AS Address,
           ISNULL(TienSu, N'Không có') AS History,
           ISNULL(DiUng, N'Không có') AS Allergy,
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
           ISNULL(CCCD, N'') AS CitizenId,
           NgaySinh AS DateOfBirth,
           GioiTinh AS Gender,
           SoDienThoai AS Phone,
           ISNULL(LienHeKhanCapHoTen, N'') AS EmergencyContactName,
           ISNULL(LienHeKhanCapSoDienThoai, '') AS EmergencyContactPhone,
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
    WHERE MaThuoc = @MaThuoc AND DaXoa = 0;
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
           d.TrangThai AS Status,
           CASE
               WHEN d.MaHoaDonThuoc IS NOT NULL THEN
                    CASE WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaHoaDon=d.MaHoaDonThuoc AND h.TrangThai=N'Đã thanh toán')
                         THEN N'Đã thanh toán' ELSE N'Chưa thanh toán' END
               WHEN d.TrangThai<>N'Đã cấp phát' AND EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán')
                    THEN CASE WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán' AND h.TienThuoc>0)
                              THEN N'Đã thanh toán' ELSE N'Đã thu dịch vụ' END
               WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0)
                    THEN N'Chưa thanh toán'
               ELSE N'Chưa lập hóa đơn' END AS PaymentStatus,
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
           d.TrangThai AS Status,
           CASE
               WHEN d.MaHoaDonThuoc IS NOT NULL THEN
                    CASE WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaHoaDon=d.MaHoaDonThuoc AND h.TrangThai=N'Đã thanh toán')
                         THEN N'Đã thanh toán' ELSE N'Chưa thanh toán' END
               WHEN d.TrangThai<>N'Đã cấp phát' AND EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán')
                    THEN CASE WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán' AND h.TienThuoc>0)
                              THEN N'Đã thanh toán' ELSE N'Đã thu dịch vụ' END
               WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0)
                    THEN N'Chưa thanh toán'
               ELSE N'Chưa lập hóa đơn' END AS PaymentStatus,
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
        VALUES (@MaLanKham, @MaBenhNhan, @BacSi, @ChanDoan, @LoiDan, N'Chờ cấp phát');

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
        IF @TrangThai NOT IN (N'Chờ cấp phát', N'Cần đổi thuốc')
            THROW 50003, N'Chỉ được sửa đơn thuốc đang chờ cấp phát.', 1;
        IF EXISTS (SELECT 1 FROM dbo.HoaDon WITH (UPDLOCK, HOLDLOCK) WHERE MaLanKham=@MaLanKham AND DaXoa=0 AND TienThuoc>0)
            THROW 50003, N'Tiền thuốc đã lập hóa đơn; không thể sửa đơn thuốc.', 1;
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

        DELETE FROM dbo.KhoGiaoDich WHERE MaChiTietDonThuoc IN (SELECT MaChiTiet FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc=@MaDonThuoc);
        UPDATE dbo.DonThuoc SET ChanDoan=@ChanDoan, LoiDan=@LoiDan, TrangThai=N'Chờ cấp phát', NgayChoThuoc=NULL, DaBaoThuoc=0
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
    /* Xóa mềm: ẩn dữ liệu và đưa vào thùng rác, chưa xóa khỏi CSDL. */
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Ten NVARCHAR(250) = (SELECT b.HoTen FROM dbo.DonThuoc d WITH (UPDLOCK) JOIN dbo.BenhNhan b ON b.MaBenhNhan = d.MaBenhNhan WHERE d.MaDonThuoc = @MaDonThuoc AND d.DaXoa = 0);
    IF @Ten IS NULL THROW 50001, N'Không tìm thấy dữ liệu cần xóa.', 1;
    INSERT dbo.ThungRac(Loai, MaBanGhi, TenHienThi) VALUES (N'Đơn thuốc', @MaDonThuoc, @Ten);
    DECLARE @Ma INT = SCOPE_IDENTITY();
    INSERT dbo.ThungRacChiTiet(MaThungRac, Bang, Khoa)
    SELECT @Ma, N'DonThuoc', CONVERT(NVARCHAR(40), MaDonThuoc) FROM dbo.DonThuoc WHERE DaXoa = 0 AND MaDonThuoc = @MaDonThuoc
    UNION ALL SELECT @Ma, N'HoaDon', CONVERT(NVARCHAR(40), MaHoaDon) FROM dbo.HoaDon WHERE DaXoa = 0 AND MaLanKham IN (SELECT MaLanKham FROM dbo.DonThuoc WHERE MaDonThuoc = @MaDonThuoc);
    EXEC dbo.usp_ThungRac_DanhDau @Ma, 1;
    COMMIT;
END;
GO

/* Lễ tân thu phí sau khi dược sĩ xác nhận cấp phát hoặc ghi nhận chưa cấp. */
CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_ThanhToan
    @MaDonThuoc NVARCHAR(30), @PhuongThucThanhToan NVARCHAR(50), @NguoiThucHien NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NULLIF(LTRIM(RTRIM(@PhuongThucThanhToan)),N'') IS NULL
        THROW 50114, N'Phương thức thanh toán là bắt buộc.', 1;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaLanKham NVARCHAR(30), @MaBenhNhan NVARCHAR(30), @TrangThai NVARCHAR(40),
                @HoaDonThuoc NVARCHAR(30), @DaThuDichVu BIT=0;
        SELECT @MaLanKham=MaLanKham, @MaBenhNhan=MaBenhNhan, @TrangThai=TrangThai, @HoaDonThuoc=MaHoaDonThuoc
        FROM dbo.DonThuoc WITH (UPDLOCK,HOLDLOCK)
        WHERE MaDonThuoc=@MaDonThuoc AND DaXoa=0;
        IF @MaLanKham IS NULL THROW 50101, N'Không tìm thấy đơn thuốc.', 1;
        IF @TrangThai NOT IN (N'Đã cấp phát',N'Chưa cấp',N'Chờ thuốc')
            THROW 50102, N'Trạng thái đơn thuốc không hợp lệ để thu phí.', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc=@MaDonThuoc)
            THROW 50103, N'Đơn thuốc không có chi tiết để thanh toán.', 1;

        DECLARE @MaHoaDon NVARCHAR(30), @TrangThaiHoaDon NVARCHAR(40), @TienKham DECIMAL(18,2)=NULL,
                @TienThuoc DECIMAL(18,2)=0, @TienDichVu DECIMAL(18,2)=0;
        /* Ưu tiên hóa đơn chưa thu; nếu chỉ còn hóa đơn đã thu thì lập hóa đơn thứ hai cho tiền thuốc. */
        SELECT TOP (1) @MaHoaDon=MaHoaDon, @TrangThaiHoaDon=TrangThai
        FROM dbo.HoaDon WITH (UPDLOCK,HOLDLOCK)
        WHERE MaLanKham=@MaLanKham AND DaXoa=0
        ORDER BY CASE WHEN TrangThai=N'Chưa thanh toán' THEN 0 ELSE 1 END;
        IF @TrangThaiHoaDon=N'Đã thanh toán'
        BEGIN
            IF @TrangThai<>N'Đã cấp phát' OR @HoaDonThuoc IS NOT NULL
                THROW 50116, N'Hóa đơn của lượt khám đã được thanh toán.', 1;
            SET @MaHoaDon=NULL;
            SET @DaThuDichVu=1;
        END;

        DECLARE @TinhThuoc BIT = CASE WHEN @TrangThai=N'Đã cấp phát' AND @HoaDonThuoc IS NULL THEN 1 ELSE 0 END;
        SET @TienKham=0;
        IF @TinhThuoc=1
            SELECT @TienThuoc=COALESCE(SUM(c.SoLuong*t.DonGia),0)
            FROM dbo.ChiTietDonThuoc c JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc
            WHERE c.MaDonThuoc=@MaDonThuoc;
        IF @DaThuDichVu=0
            SELECT @TienDichVu=COALESCE((SELECT SUM(Gia) FROM dbo.CanLamSang
                WHERE MaLanKham=@MaLanKham AND MaBenhNhan=@MaBenhNhan AND DaXoa=0),0)
                + COALESCE((SELECT SUM(ldv.SoLuong*ldv.DonGia)
                    FROM dbo.LanKham lk JOIN dbo.LichHenDichVu ldv ON ldv.MaLichHen=lk.MaLichHen
                    WHERE lk.MaLanKham=@MaLanKham),0);

        IF @MaHoaDon IS NULL
        BEGIN
            DECLARE @HoaDonMoi TABLE (MaHoaDon NVARCHAR(30));
            INSERT dbo.HoaDon(MaBenhNhan,MaLanKham,TienKham,TienThuoc,TienDichVu,TrangThai)
            OUTPUT inserted.MaHoaDon INTO @HoaDonMoi
            VALUES(@MaBenhNhan,@MaLanKham,@TienKham,@TienThuoc,@TienDichVu,N'Chưa thanh toán');
            SELECT @MaHoaDon=MaHoaDon FROM @HoaDonMoi;
            IF @DaThuDichVu=0
                INSERT dbo.HoaDonChiTiet(MaHoaDon,MaDichVu,NoiDung,SoLuong,DonGia)
                SELECT @MaHoaDon,dv.MaDichVu,dv.TenDichVu,ldv.SoLuong,ldv.DonGia
                FROM dbo.LanKham lk JOIN dbo.LichHenDichVu ldv ON ldv.MaLichHen=lk.MaLichHen
                JOIN dbo.DichVu dv ON dv.MaDichVu=ldv.MaDichVu
                WHERE lk.MaLanKham=@MaLanKham;
        END
        ELSE IF @TinhThuoc=1
            UPDATE dbo.HoaDon SET TienThuoc=TienThuoc+@TienThuoc WHERE MaHoaDon=@MaHoaDon;

        IF @TinhThuoc=1
        BEGIN
            IF COL_LENGTH(N'dbo.HoaDonChiTiet', N'LoaiKhoanThu') IS NULL
                INSERT dbo.HoaDonChiTiet(MaHoaDon,MaThuoc,NoiDung,SoLuong,DonGia)
                SELECT @MaHoaDon,c.MaThuoc,
                       LEFT(CONCAT(t.TenThuoc,N' ',COALESCE(t.HamLuong,N''),N' · ',c.LieuDung,N' · ',
                                   c.DuongDung,N' · ',c.SoNgayDung,N' ngày'),300),
                       c.SoLuong,t.DonGia
                FROM dbo.ChiTietDonThuoc c JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc
                WHERE c.MaDonThuoc=@MaDonThuoc;
            ELSE
                EXEC sys.sp_executesql
                    N'INSERT dbo.HoaDonChiTiet(MaHoaDon,MaThuoc,NoiDung,SoLuong,DonGia,LoaiKhoanThu)
                      SELECT @MaHoaDon,c.MaThuoc,
                             LEFT(CONCAT(t.TenThuoc,N'' '',COALESCE(t.HamLuong,N''''),N'' · '',c.LieuDung,N'' · '',
                                         c.DuongDung,N'' · '',c.SoNgayDung,N'' ngày''),300),
                             c.SoLuong,t.DonGia,N''THUOC''
                      FROM dbo.ChiTietDonThuoc c JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc
                      WHERE c.MaDonThuoc=@MaDonThuoc;',
                    N'@MaHoaDon NVARCHAR(30), @MaDonThuoc NVARCHAR(30)',
                    @MaHoaDon=@MaHoaDon, @MaDonThuoc=@MaDonThuoc;
            UPDATE dbo.DonThuoc SET MaHoaDonThuoc=@MaHoaDon WHERE MaDonThuoc=@MaDonThuoc;
        END;
        UPDATE dbo.HoaDon SET TrangThai=N'Đã thanh toán',PhuongThucThanhToan=@PhuongThucThanhToan
        WHERE MaHoaDon=@MaHoaDon AND DaXoa=0 AND TrangThai=N'Chưa thanh toán';

        INSERT dbo.AuditLog(NguoiThucHien,HanhDong,DoiTuong,MaBanGhi,ThoiGian)
        VALUES(@NguoiThucHien,N'Thu phí đơn thuốc',N'Đơn thuốc',@MaDonThuoc,SYSUTCDATETIME());
        COMMIT;
        SELECT @MaHoaDon AS InvoiceId;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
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
    DECLARE @TrangThai NVARCHAR(40), @MaLanKham NVARCHAR(30);
    SELECT @TrangThai = TrangThai, @MaLanKham = MaLanKham FROM dbo.DonThuoc WITH (UPDLOCK, HOLDLOCK)
    WHERE MaDonThuoc = @MaDonThuoc AND DaXoa = 0;
    IF @TrangThai IS NULL THROW 50101, N'[50101] Đơn thuốc không tồn tại.', 1;
    IF @TrangThai NOT IN (N'Chờ cấp phát', N'Chờ thuốc') THROW 50102, N'[50102] Đơn thuốc không ở trạng thái chờ cấp phát.', 1;
    IF EXISTS (SELECT 1 FROM dbo.HoaDon WHERE MaLanKham=@MaLanKham AND DaXoa=0 AND TrangThai=N'Đã thanh toán' AND TienThuoc>0)
        THROW 50116, N'[50116] Không thể cấp phát đơn thuốc đã thanh toán.', 1;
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
        UPDATE dbo.Thuoc SET SoLuongTon = SoLuongTon - @SoLuong WHERE MaThuoc = @MaThuoc;
        INSERT dbo.KhoGiaoDich (MaThuoc, MaChiTietDonThuoc, LoaiGiaoDich, SoLuong, TonTruoc, TonSau, LyDo, NguoiThucHien)
        VALUES (@MaThuoc, @MaChiTiet, N'XUAT', @SoLuong, @TonTruoc, @TonTruoc - @SoLuong,
                CONCAT(N'Cấp phát đơn thuốc ', @MaDonThuoc), @NguoiThucHien);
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
    SET @TienKham=0; -- Giá được lấy từ dịch vụ đã chọn ở LichHenDichVu.
    IF NOT EXISTS (SELECT 1 FROM dbo.BenhNhan WHERE MaBenhNhan = @MaBenhNhan AND DaXoa = 0)
        THROW 50111, N'[50111] Bệnh nhân không tồn tại.', 1;
    IF @MaLanKham IS NOT NULL AND NOT EXISTS
       (SELECT 1 FROM dbo.LanKham WHERE MaLanKham = @MaLanKham AND MaBenhNhan = @MaBenhNhan AND DaXoa = 0)
        THROW 50112, N'[50112] Lượt khám không tồn tại hoặc không thuộc bệnh nhân.', 1;
    IF @MaLanKham IS NOT NULL AND EXISTS
       (SELECT 1 FROM dbo.HoaDon WITH (UPDLOCK, HOLDLOCK) WHERE MaLanKham = @MaLanKham AND DaXoa = 0)
        THROW 50113, N'[50113] Lượt khám đã có hóa đơn.', 1;
    IF @MaLanKham IS NOT NULL AND EXISTS
       (SELECT 1 FROM dbo.DonThuoc WHERE MaLanKham=@MaLanKham AND DaXoa=0)
        THROW 50118, N'Lượt khám có đơn thuốc; dược sĩ phải xử lý cấp phát trước khi lễ tân thu phí.', 1;

    DECLARE @TienThuoc DECIMAL(18,2) = 0, @TienDichVu DECIMAL(18,2) = 0;
    SELECT @TienThuoc = COALESCE(SUM(c.SoLuong * t.DonGia), 0)
    FROM dbo.DonThuoc d JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc = d.MaDonThuoc
    JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
    WHERE d.MaBenhNhan = @MaBenhNhan AND d.DaXoa = 0 AND d.MaLanKham = @MaLanKham;
    SELECT @TienDichVu = COALESCE((SELECT SUM(Gia) FROM dbo.CanLamSang
        WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0 AND MaLanKham=@MaLanKham),0)
        + COALESCE((SELECT SUM(ldv.SoLuong*ldv.DonGia)
            FROM dbo.LanKham lk JOIN dbo.LichHenDichVu ldv ON ldv.MaLichHen=lk.MaLichHen
            WHERE lk.MaLanKham=@MaLanKham),0);

    DECLARE @HoaDonMoi TABLE (MaHoaDon NVARCHAR(30));
    INSERT dbo.HoaDon (MaBenhNhan, MaLanKham, TienKham, TienThuoc, TienDichVu, TrangThai)
    OUTPUT inserted.MaHoaDon INTO @HoaDonMoi
    VALUES (@MaBenhNhan, @MaLanKham, @TienKham, @TienThuoc, @TienDichVu, N'Chưa thanh toán');
    DECLARE @MaHoaDon NVARCHAR(30) = (SELECT TOP (1) MaHoaDon FROM @HoaDonMoi);
    IF COL_LENGTH(N'dbo.HoaDonChiTiet', N'LoaiKhoanThu') IS NULL
        INSERT dbo.HoaDonChiTiet (MaHoaDon, MaThuoc, NoiDung, SoLuong, DonGia)
        SELECT @MaHoaDon, c.MaThuoc, t.TenThuoc, c.SoLuong, t.DonGia
        FROM dbo.DonThuoc d JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc = d.MaDonThuoc
        JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
        WHERE d.MaBenhNhan = @MaBenhNhan AND d.DaXoa = 0 AND d.MaLanKham = @MaLanKham;
    ELSE
        EXEC sys.sp_executesql
            N'INSERT dbo.HoaDonChiTiet (MaHoaDon, MaThuoc, NoiDung, SoLuong, DonGia, LoaiKhoanThu)
              SELECT @MaHoaDon, c.MaThuoc, t.TenThuoc, c.SoLuong, t.DonGia, N''THUOC''
              FROM dbo.DonThuoc d JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc = d.MaDonThuoc
              JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
              WHERE d.MaBenhNhan = @MaBenhNhan AND d.DaXoa = 0 AND d.MaLanKham = @MaLanKham;',
            N'@MaHoaDon NVARCHAR(30), @MaBenhNhan NVARCHAR(30), @MaLanKham NVARCHAR(30)',
            @MaHoaDon=@MaHoaDon, @MaBenhNhan=@MaBenhNhan, @MaLanKham=@MaLanKham;
    INSERT dbo.HoaDonChiTiet(MaHoaDon,MaDichVu,NoiDung,SoLuong,DonGia)
    SELECT @MaHoaDon,dv.MaDichVu,dv.TenDichVu,ldv.SoLuong,ldv.DonGia
    FROM dbo.LanKham lk JOIN dbo.LichHenDichVu ldv ON ldv.MaLichHen=lk.MaLichHen
    JOIN dbo.DichVu dv ON dv.MaDichVu=ldv.MaDichVu
    WHERE lk.MaLanKham=@MaLanKham;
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
           EncounterId, EncounterCode, ExaminationFee, MedicineFee, ServiceFee,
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

IF COL_LENGTH(N'dbo.TaiKhoan', N'CCCD') IS NULL
    ALTER TABLE dbo.TaiKhoan ADD CCCD VARCHAR(12) NULL;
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
           v.TenVaiTro AS Role,
           ISNULL((SELECT TOP(1) nv.BoPhan FROM dbo.NhanVien nv WHERE nv.MaTaiKhoan = t.MaTaiKhoan), N'') AS Department,
           COALESCE(t.CCCD, (SELECT TOP(1) b.CCCD FROM dbo.BenhNhan b WHERE b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0), '') AS CitizenId,
           ISNULL(n.ChucDanh, N'') AS Position, ISNULL(n.HocVi, N'') AS Degree, n.NgaySinh AS DateOfBirth,
           ISNULL(n.GioiTinh, N'') AS Gender, ISNULL(n.DiaChi, N'') AS Address,
           ISNULL(n.ChungChiHanhNghe, N'') AS LicenseNumber, n.SoNamKinhNghiem AS ExperienceYears,
           ISNULL(n.GioiThieu, N'') AS Biography
    FROM dbo.TaiKhoan t
    JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
    OUTER APPLY (SELECT TOP(1) * FROM dbo.NhanVien nv WHERE nv.MaTaiKhoan = t.MaTaiKhoan) n
    WHERE t.MaTaiKhoan = @MaTaiKhoan AND t.DangHoatDong = 1;
END;
GO
/* Nhân sự tự sửa hồ sơ: không đổi được CCCD và vai trò. */
CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_TuSuaHoSo
    @MaTaiKhoan NVARCHAR(20), @HoTen NVARCHAR(150), @SoDienThoai VARCHAR(20) = NULL, @Email VARCHAR(150) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    SET @Email = NULLIF(LTRIM(RTRIM(@Email)), '');
    SET @SoDienThoai = NULLIF(LTRIM(RTRIM(@SoDienThoai)), '');
    BEGIN TRANSACTION;
    DECLARE @VaiTro NVARCHAR(50), @HoTenCu NVARCHAR(150);
    SELECT @VaiTro = v.TenVaiTro, @HoTenCu = t.HoTen
    FROM dbo.TaiKhoan t WITH (UPDLOCK, HOLDLOCK) JOIN dbo.VaiTro v ON v.MaVaiTro = t.MaVaiTro
    WHERE t.MaTaiKhoan = @MaTaiKhoan AND t.DangHoatDong = 1 AND v.TenVaiTro <> N'Bệnh nhân';
    IF @VaiTro IS NULL THROW 50001, N'Không tìm thấy tài khoản nhân sự.', 1;
    /* Lịch và hồ sơ khám gắn theo tên bác sĩ nên bác sĩ không tự đổi tên. */
    IF @VaiTro = N'Bác sĩ' AND @HoTen <> @HoTenCu
        THROW 50002, N'Họ tên bác sĩ do quản trị viên sửa.', 1;
    IF EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE MaTaiKhoan <> @MaTaiKhoan
               AND (SoDienThoai = @SoDienThoai OR Email = @Email))
        THROW 50012, N'Email hoặc số điện thoại đã được tài khoản khác sử dụng.', 1;
    UPDATE dbo.TaiKhoan SET HoTen = @HoTen, SoDienThoai = @SoDienThoai, Email = @Email WHERE MaTaiKhoan = @MaTaiKhoan;
    COMMIT;
END;
GO

DROP PROCEDURE IF EXISTS dbo.sp_TaiKhoan_CapNhatAnhDaiDien;
GO

CREATE OR ALTER PROCEDURE dbo.sp_TaiKhoan_DangKyBenhNhan
    @HoTen NVARCHAR(150), @CCCD VARCHAR(12), @Email VARCHAR(150), @SoDienThoai VARCHAR(20),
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

    IF EXISTS (SELECT 1 FROM dbo.BenhNhan WHERE CCCD=@CCCD AND DaXoa=0)
    BEGIN
        DECLARE @ExistingAccount NVARCHAR(20);
        SELECT @ExistingAccount=MaTaiKhoan FROM dbo.BenhNhan WHERE CCCD=@CCCD AND DaXoa=0;
        IF @ExistingAccount IS NOT NULL THROW 50012, N'CCCD này đã có tài khoản bệnh nhân.', 1;
        UPDATE dbo.BenhNhan
        SET MaTaiKhoan=@MaTaiKhoan, HoTen=@HoTen, Email=NULLIF(@Email,''), SoDienThoai=NULLIF(@SoDienThoai,'')
        WHERE CCCD=@CCCD AND DaXoa=0;
    END
    ELSE
    BEGIN
        INSERT dbo.BenhNhan (MaTaiKhoan, CCCD, HoTen, Email, SoDienThoai)
        VALUES (@MaTaiKhoan, @CCCD, @HoTen, @Email, @SoDienThoai);
    END;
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
      AND t.DangHoatDong = 1 AND t.SoLanSaiDatLaiMatKhau < 3
      AND ((@Email IS NOT NULL AND (t.Email = @Email OR EXISTS
              (SELECT 1 FROM dbo.BenhNhan b WHERE b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0 AND b.Email = @Email)))
        OR (@Phone IS NOT NULL AND (t.SoDienThoai = @Phone OR EXISTS
              (SELECT 1 FROM dbo.BenhNhan b WHERE b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0 AND b.SoDienThoai = @Phone))));
    IF @@ROWCOUNT > 0 SET @PasswordChanged = 1;
    ELSE
        UPDATE t
        SET SoLanSaiDatLaiMatKhau = SoLanSaiDatLaiMatKhau + 1,
            MaDatLaiMatKhau = CASE WHEN SoLanSaiDatLaiMatKhau + 1 >= 3 THEN NULL ELSE MaDatLaiMatKhau END,
            HanDatLaiMatKhau = CASE WHEN SoLanSaiDatLaiMatKhau + 1 >= 3 THEN NULL ELSE HanDatLaiMatKhau END
        FROM dbo.TaiKhoan t
        WHERE t.DangHoatDong = 1 AND t.MaDatLaiMatKhau IS NOT NULL
          AND t.HanDatLaiMatKhau > SYSUTCDATETIME() AND t.SoLanSaiDatLaiMatKhau < 3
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
        MaDatLaiMatKhau = CASE WHEN SoLanSaiDatLaiMatKhau + 1 >= 3 THEN NULL ELSE MaDatLaiMatKhau END,
        HanDatLaiMatKhau = CASE WHEN SoLanSaiDatLaiMatKhau + 1 >= 3 THEN NULL ELSE HanDatLaiMatKhau END
    FROM dbo.TaiKhoan t
    LEFT JOIN dbo.BenhNhan b ON b.MaTaiKhoan = t.MaTaiKhoan AND b.DaXoa = 0
    WHERE t.DangHoatDong = 1 AND t.MaDatLaiMatKhau IS NOT NULL
      AND t.HanDatLaiMatKhau > SYSUTCDATETIME() AND t.SoLanSaiDatLaiMatKhau < 3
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
          AND t.SoLanSaiDatLaiMatKhau < 3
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
    SELECT p.MaThongBao AS Id, p.Channel, p.Recipient, p.Subject, p.Body,
           b.HoTen AS PatientName, h.MaLichHen AS AppointmentCode, h.ChuyenKhoa AS Specialty,
           h.ThoiGianHen AS StartAt, h.BacSi AS Doctor,
           (SELECT STRING_AGG(dv.TenDichVu, N', ') FROM dbo.LichHenDichVu l
            JOIN dbo.DichVu dv ON dv.MaDichVu = l.MaDichVu WHERE l.MaLichHen = h.MaLichHen) AS ServiceSummary
    FROM @Picked p
    JOIN dbo.ThongBao t ON t.MaThongBao = p.MaThongBao
    LEFT JOIN dbo.LichHen h ON h.MaLichHen = t.MaLichHen
    LEFT JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan;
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
    EXEC dbo.sp_DonThuoc_XuLyChoThuoc;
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
                AND h.TrangThai NOT IN (N'Đã hủy', N'Không tới',N'Đã huỷ', N'Đã hủy bỏ', N'Đã từ chối')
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
            (N'Đơn thuốc'), (N'Kho thuốc'), (N'Hóa đơn'), (N'Danh mục dịch vụ & bảng giá'), (N'Báo cáo'),
            (N'Quản lý nhân sự'), (N'Tài khoản & phân quyền'), (N'Nhật ký hệ thống')
        ) AS DanhSach(MaChucNang)
    ), TaiKhoanVaiTro AS
    (
        SELECT MaVaiTro FROM dbo.TaiKhoan WHERE MaTaiKhoan = @MaTaiKhoan
    )
    SELECT c.MaChucNang AS Feature,
           ISNULL(q.DuocXem, ISNULL(vq.DuocXem, 0)) AS CanView,
           ISNULL(q.DuocThem, ISNULL(vq.DuocThem, 0)) AS CanCreate,
           ISNULL(q.DuocSua, ISNULL(vq.DuocSua, 0)) AS CanEdit,
           ISNULL(q.DuocXoa, ISNULL(vq.DuocXoa, 0)) AS CanDelete,
           /* 1 = Admin đã đặt riêng cho tài khoản này (được phép vượt vai trò). */
           CAST(CASE WHEN q.MaTaiKhoan IS NULL THEN 0 ELSE 1 END AS BIT) AS IsCustom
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
           d.TrangThai AS Status,
           CASE
               WHEN d.MaHoaDonThuoc IS NOT NULL THEN
                    CASE WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaHoaDon=d.MaHoaDonThuoc AND h.TrangThai=N'Đã thanh toán')
                         THEN N'Đã thanh toán' ELSE N'Chưa thanh toán' END
               WHEN d.TrangThai<>N'Đã cấp phát' AND EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán')
                    THEN CASE WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0 AND h.TrangThai=N'Đã thanh toán' AND h.TienThuoc>0)
                              THEN N'Đã thanh toán' ELSE N'Đã thu dịch vụ' END
               WHEN EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=d.MaLanKham AND h.DaXoa=0)
                    THEN N'Chưa thanh toán'
               ELSE N'Chưa lập hóa đơn' END AS PaymentStatus,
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
           h.TienDichVu AS ServiceFee, ISNULL(h.PhuongThucThanhToan, N'Chưa xác định') AS PaymentMethod,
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
           LienHeKhanCapHoTen AS EmergencyContactName,
           LienHeKhanCapSoDienThoai AS EmergencyContactPhone,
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
    @NguoiThucHien NVARCHAR(150), @HanhDong NVARCHAR(50), @DoiTuong NVARCHAR(150), @MaBanGhi NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.AuditLog (NguoiThucHien, HanhDong, DoiTuong, MaBanGhi, ThoiGian)
    VALUES (@NguoiThucHien, @HanhDong, @DoiTuong, @MaBanGhi, SYSUTCDATETIME());
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_BenhNhan_Them
    @HoTen NVARCHAR(150), @CCCD VARCHAR(12), @NgaySinh DATE = NULL, @GioiTinh NVARCHAR(20) = NULL,
    @SoDienThoai VARCHAR(20) = NULL, @Email VARCHAR(150) = NULL, @DiaChi NVARCHAR(300) = NULL,
    @TienSu NVARCHAR(1000) = NULL, @DiUng NVARCHAR(1000) = NULL,
    @TenDangNhap VARCHAR(50), @PasswordHash VARCHAR(255),
    @LienHeKhanCapHoTen NVARCHAR(150) = NULL, @LienHeKhanCapSoDienThoai VARCHAR(20) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @CCCD = NULLIF(LTRIM(RTRIM(@CCCD)), '');
    SET @HoTen = LTRIM(RTRIM(@HoTen));
    IF @HoTen = N'' THROW 50001, N'Họ tên bệnh nhân là bắt buộc.', 1;
    IF @CCCD IS NULL OR LEN(@CCCD) NOT IN (9, 12) OR @CCCD LIKE '%[^0-9]%'
        THROW 50002, N'CCCD phải gồm 9 hoặc 12 chữ số.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaBenhNhan NVARCHAR(30), @MaTaiKhoan NVARCHAR(20), @MaVaiTro NVARCHAR(20),
                @AccountCreated BIT = 0, @Username VARCHAR(50);

        SELECT @MaBenhNhan = MaBenhNhan, @MaTaiKhoan = MaTaiKhoan
        FROM dbo.BenhNhan WITH (UPDLOCK, HOLDLOCK)
        WHERE CCCD = @CCCD AND DaXoa = 0;

        IF @MaBenhNhan IS NULL
        BEGIN
            INSERT dbo.BenhNhan(CCCD,HoTen,NgaySinh,GioiTinh,SoDienThoai,LienHeKhanCapHoTen,
                LienHeKhanCapSoDienThoai,Email,DiaChi,TienSu,DiUng)
            VALUES(@CCCD,@HoTen,@NgaySinh,@GioiTinh,@SoDienThoai,@LienHeKhanCapHoTen,
                @LienHeKhanCapSoDienThoai,@Email,@DiaChi,@TienSu,@DiUng);
            SELECT @MaBenhNhan = MaBenhNhan FROM dbo.BenhNhan
            WHERE CCCD = @CCCD AND DaXoa = 0;
        END
        ELSE
        BEGIN
            UPDATE dbo.BenhNhan
            SET HoTen=@HoTen,NgaySinh=@NgaySinh,GioiTinh=@GioiTinh,SoDienThoai=@SoDienThoai,
                LienHeKhanCapHoTen=@LienHeKhanCapHoTen,LienHeKhanCapSoDienThoai=@LienHeKhanCapSoDienThoai,
                Email=@Email,DiaChi=@DiaChi,TienSu=@TienSu,DiUng=@DiUng
            WHERE MaBenhNhan=@MaBenhNhan;
        END;

        IF @MaTaiKhoan IS NULL
        BEGIN
            SET @Username = @TenDangNhap;
            IF EXISTS (SELECT 1 FROM dbo.TaiKhoan WITH (UPDLOCK, HOLDLOCK)
                       WHERE TenDangNhap=@Username OR (NULLIF(@Email,'') IS NOT NULL AND Email=@Email)
                          OR (NULLIF(@SoDienThoai,'') IS NOT NULL AND SoDienThoai=@SoDienThoai))
                THROW 50012, N'Tên đăng nhập, email hoặc số điện thoại đã được sử dụng.', 1;

            SELECT @MaVaiTro = MaVaiTro FROM dbo.VaiTro WHERE TenVaiTro = N'Bệnh nhân';
            IF @MaVaiTro IS NULL THROW 50013, N'Chưa cấu hình vai trò Bệnh nhân.', 1;
            SET @MaTaiKhoan = CONCAT(N'TK', UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 12)));
            INSERT dbo.TaiKhoan(MaTaiKhoan,TenDangNhap,MatKhau,MaVaiTro,HoTen,Email,SoDienThoai,DangHoatDong)
            VALUES(@MaTaiKhoan,@Username,@PasswordHash,@MaVaiTro,@HoTen,@Email,@SoDienThoai,1);
            UPDATE dbo.BenhNhan SET MaTaiKhoan=@MaTaiKhoan WHERE MaBenhNhan=@MaBenhNhan;
            SET @AccountCreated=1;
        END
        ELSE
        BEGIN
            SELECT @Username=TenDangNhap FROM dbo.TaiKhoan WHERE MaTaiKhoan=@MaTaiKhoan;
        END;

        COMMIT;
        SELECT @MaBenhNhan AS PatientId, @Username AS Username,
               @AccountCreated AS AccountCreated;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_BenhNhan_Sua
    @MaBenhNhan NVARCHAR(30), @HoTen NVARCHAR(150), @CCCD VARCHAR(12)=NULL, @NgaySinh DATE = NULL, @GioiTinh NVARCHAR(20) = NULL,
    @SoDienThoai VARCHAR(20) = NULL, @Email VARCHAR(150) = NULL, @DiaChi NVARCHAR(300) = NULL,
    @TienSu NVARCHAR(1000) = NULL, @DiUng NVARCHAR(1000) = NULL,
    @LienHeKhanCapHoTen NVARCHAR(150) = NULL, @LienHeKhanCapSoDienThoai VARCHAR(20) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @CCCD=NULLIF(LTRIM(RTRIM(@CCCD)), '');
    IF @CCCD IS NOT NULL AND (LEN(@CCCD) NOT IN (9,12) OR @CCCD LIKE '%[^0-9]%')
        THROW 50002, N'CCCD phải gồm 9 hoặc 12 chữ số.', 1;
    IF @CCCD IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.BenhNhan
        WHERE MaBenhNhan=@MaBenhNhan AND NULLIF(CCCD,'') IS NOT NULL AND CCCD<>@CCCD)
        THROW 50147, N'CCCD đã đăng ký, không được sửa.', 1;
    UPDATE dbo.BenhNhan SET HoTen=@HoTen,CCCD=COALESCE(NULLIF(CCCD,''),@CCCD),NgaySinh=@NgaySinh,GioiTinh=@GioiTinh,SoDienThoai=@SoDienThoai,
      LienHeKhanCapHoTen=@LienHeKhanCapHoTen,LienHeKhanCapSoDienThoai=@LienHeKhanCapSoDienThoai,
      Email=@Email,DiaChi=@DiaChi,TienSu=@TienSu,DiUng=@DiUng WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0;
    IF @@ROWCOUNT=0 THROW 50001, N'Không tìm thấy bệnh nhân.', 1;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_BenhNhan_Xoa @MaBenhNhan NVARCHAR(30)
AS
BEGIN
    /* Xóa mềm: ẩn dữ liệu và đưa vào thùng rác, chưa xóa khỏi CSDL. */
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Ten NVARCHAR(250) = (SELECT HoTen FROM dbo.BenhNhan WITH (UPDLOCK) WHERE MaBenhNhan = @MaBenhNhan AND DaXoa = 0);
    IF @Ten IS NULL THROW 50001, N'Không tìm thấy dữ liệu cần xóa.', 1;
    INSERT dbo.ThungRac(Loai, MaBanGhi, TenHienThi) VALUES (N'Bệnh nhân', @MaBenhNhan, @Ten);
    DECLARE @Ma INT = SCOPE_IDENTITY();
    INSERT dbo.ThungRacChiTiet(MaThungRac, Bang, Khoa)
    SELECT @Ma, N'BenhNhan', CONVERT(NVARCHAR(40), MaBenhNhan) FROM dbo.BenhNhan WHERE DaXoa = 0 AND MaBenhNhan = @MaBenhNhan
    UNION ALL SELECT @Ma, N'LichHen', CONVERT(NVARCHAR(40), MaLichHen) FROM dbo.LichHen WHERE DaXoa = 0 AND MaBenhNhan = @MaBenhNhan
    UNION ALL SELECT @Ma, N'LanKham', CONVERT(NVARCHAR(40), MaLanKham) FROM dbo.LanKham WHERE DaXoa = 0 AND MaBenhNhan = @MaBenhNhan
    UNION ALL SELECT @Ma, N'DonThuoc', CONVERT(NVARCHAR(40), MaDonThuoc) FROM dbo.DonThuoc WHERE DaXoa = 0 AND MaBenhNhan = @MaBenhNhan
    UNION ALL SELECT @Ma, N'CanLamSang', CONVERT(NVARCHAR(40), MaCanLamSang) FROM dbo.CanLamSang WHERE DaXoa = 0 AND MaBenhNhan = @MaBenhNhan
    UNION ALL SELECT @Ma, N'HoaDon', CONVERT(NVARCHAR(40), MaHoaDon) FROM dbo.HoaDon WHERE DaXoa = 0 AND MaBenhNhan = @MaBenhNhan;
    UPDATE dbo.ThongBao SET TrangThai = N'Đã hủy', NoiDung = N'' WHERE TrangThai = N'Chờ gửi' AND MaLichHen IN (SELECT MaLichHen FROM dbo.LichHen WHERE MaBenhNhan = @MaBenhNhan);
    UPDATE dbo.LichHenNhac SET TrangThai = N'HUY' WHERE TrangThai IN (N'CHO_GUI', N'DA_DAY_HANG_DOI') AND MaLichHen IN (SELECT MaLichHen FROM dbo.LichHen WHERE MaBenhNhan = @MaBenhNhan);
    EXEC dbo.usp_ThungRac_DanhDau @Ma, 1;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Thuoc_Them
    @TenThuoc NVARCHAR(200), @HoatChat NVARCHAR(200)=NULL, @HamLuong NVARCHAR(100)=NULL, @DonViTinh NVARCHAR(40),
    @SoLuongTon INT=0, @HanSuDung DATE=NULL, @DonGia DECIMAL(18,2)=0, @DangHoatDong BIT=1
AS
BEGIN
    SET NOCOUNT ON;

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
    @MaThuoc NVARCHAR(30), @TenThuoc NVARCHAR(200), @HoatChat NVARCHAR(200)=NULL, @HamLuong NVARCHAR(100)=NULL, @DonViTinh NVARCHAR(40), @SoLuongTon INT, @HanSuDung DATE=NULL, @DonGia DECIMAL(18,2), @DangHoatDong BIT
AS BEGIN SET NOCOUNT ON; UPDATE dbo.Thuoc SET TenThuoc=@TenThuoc,HoatChat=@HoatChat,HamLuong=@HamLuong,DonViTinh=@DonViTinh,SoLuongTon=@SoLuongTon,HanSuDung=@HanSuDung,DonGia=@DonGia,DangHoatDong=@DangHoatDong WHERE MaThuoc=@MaThuoc; IF @@ROWCOUNT=0 THROW 50001,N'Không tìm thấy thuốc.',1; END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_Thuoc_Xoa @MaThuoc NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Ten NVARCHAR(250), @Cu BIT;
    SELECT @Ten = TenThuoc, @Cu = DangHoatDong FROM dbo.Thuoc WHERE MaThuoc = @MaThuoc AND DaXoa = 0;
    IF @Ten IS NULL THROW 50001, N'Không tìm thấy dữ liệu cần xóa.', 1;
    INSERT dbo.ThungRac(Loai, MaBanGhi, TenHienThi, TrangThaiCu) VALUES (N'Thuốc', @MaThuoc, @Ten, @Cu);
    UPDATE dbo.Thuoc SET DaXoa = 1, DangHoatDong = 0 WHERE MaThuoc = @MaThuoc;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_KhoGiaoDich_Them
    @MaThuoc NVARCHAR(30),
    @LoaiGiaoDich NVARCHAR(20),
    @SoLuong INT,
    @LyDo NVARCHAR(300),
    @NguoiThucHien NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF @LoaiGiaoDich NOT IN (N'NHAP', N'XUAT') OR @SoLuong <= 0
        THROW 50120, N'[50120] Loại giao dịch hoặc số lượng không hợp lệ.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @TonTruoc INT, @TonSau INT;
        SELECT @TonTruoc = SoLuongTon
        FROM dbo.Thuoc WITH (UPDLOCK, HOLDLOCK)
        WHERE MaThuoc = @MaThuoc AND DangHoatDong = 1;
        IF @TonTruoc IS NULL THROW 50001, N'Không tìm thấy thuốc đang hoạt động.', 1;
        IF @LoaiGiaoDich = N'XUAT' AND @TonTruoc < @SoLuong
            THROW 50105, N'[50105] Tồn kho không đủ để xuất số lượng yêu cầu.', 1;

        SET @TonSau = CASE WHEN @LoaiGiaoDich = N'NHAP' THEN @TonTruoc + @SoLuong ELSE @TonTruoc - @SoLuong END;
        UPDATE dbo.Thuoc SET SoLuongTon = @TonSau WHERE MaThuoc = @MaThuoc;
        INSERT dbo.KhoGiaoDich (MaThuoc, LoaiGiaoDich, SoLuong, TonTruoc, TonSau, LyDo, NguoiThucHien)
        VALUES (@MaThuoc, @LoaiGiaoDich, @SoLuong, @TonTruoc, @TonSau, NULLIF(LTRIM(RTRIM(@LyDo)), N''), @NguoiThucHien);
        COMMIT;
    END TRY
    BEGIN CATCH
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
          AND h.TrangThai NOT IN (N'Đã hủy',N'Không tới',N'Đã huỷ',N'Đã hủy bỏ')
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
            AND h.TrangThai NOT IN (N'Đã hủy',N'Không tới',N'Đã huỷ',N'Đã hủy bỏ')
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
    @NguoiThucHien NVARCHAR(150)=NULL, @DanhSachDichVuJson NVARCHAR(MAX)=N'[]'
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @LockResult INT,
            @NgayBatDauUtc DATETIME2,
            @NgayKetThucUtc DATETIME2,
            @LockKey NVARCHAR(255);
        SET @NgayBatDauUtc=DATEADD(HOUR,-7,CONVERT(DATETIME2,CONVERT(date,DATEADD(HOUR,7,@ThoiGianHen))));
        SET @LockKey=CONCAT(N'LichHen:BenhNhan:',@MaBenhNhan,':',CONVERT(CHAR(8),DATEADD(HOUR,7,@ThoiGianHen),112));
        SET @NgayKetThucUtc=DATEADD(DAY,1,@NgayBatDauUtc);
        EXEC @LockResult=sys.sp_getapplock @Resource=@LockKey,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
        IF @LockResult<0 THROW 50130,N'Không thể khóa lịch hẹn. Vui lòng thử lại.',1;
        /* Lễ tân đặt cho người đang đứng tại quầy được lấy giờ hiện tại (lệch tối đa 15 phút). */
        IF @ThoiGianHen<DATEADD(MINUTE,-15,SYSUTCDATETIME()) THROW 50131,N'Thời gian khám phải ở tương lai.',1;
        IF EXISTS(SELECT 1 FROM dbo.LichHen WITH(UPDLOCK,HOLDLOCK)
                  WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0
                    AND ThoiGianHen>=@NgayBatDauUtc AND ThoiGianHen<@NgayKetThucUtc
                    AND TrangThai NOT IN(N'Đã hủy',N'Không tới',N'Đã huỷ',N'Đã từ chối'))
            THROW 50132,N'Bạn đã đăng ký lịch khám trong ngày này. Vui lòng chỉnh sửa lịch hiện có.',1;
        IF ISJSON(COALESCE(@DanhSachDichVuJson,N'[]'))<>1
            THROW 50133,N'Danh sách dịch vụ không hợp lệ.',1;
        IF EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@DanhSachDichVuJson,N'[]')) j
                  LEFT JOIN dbo.DichVu d ON d.MaDichVu=TRY_CONVERT(NVARCHAR(30),j.value)
                  WHERE d.MaDichVu IS NULL OR d.DangHoatDong=0)
            THROW 50134,N'Có dịch vụ không tồn tại hoặc đã ngừng hoạt động.',1;
        IF EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@DanhSachDichVuJson,N'[]')) j
                  JOIN dbo.DichVu d ON d.MaDichVu=TRY_CONVERT(NVARCHAR(30),j.value)
                  WHERE d.ChuyenKhoa IS NOT NULL AND d.ChuyenKhoa<>ISNULL(@ChuyenKhoa,N''))
            THROW 50137,N'Có dịch vụ không thuộc chuyên khoa đã chọn.',1;

        DECLARE @DaTao TABLE (MaLichHen NVARCHAR(30));
        INSERT dbo.LichHen(MaBenhNhan,BacSi,ChuyenKhoa,ThoiGianHen,LyDoKham,TrangThai)
        OUTPUT inserted.MaLichHen INTO @DaTao
        VALUES(@MaBenhNhan,N'Chưa phân công',@ChuyenKhoa,@ThoiGianHen,@LyDoKham,N'Đã đặt lịch');

        INSERT dbo.LichHenDichVu(MaLichHen,MaDichVu,SoLuong,DonGia)
        SELECT d.MaLichHen,dv.MaDichVu,1,dv.DonGia
        FROM @DaTao d
        CROSS APPLY OPENJSON(COALESCE(@DanhSachDichVuJson,N'[]')) j
        JOIN dbo.DichVu dv ON dv.MaDichVu=TRY_CONVERT(NVARCHAR(30),j.value) AND dv.DangHoatDong=1;

        DECLARE @Now DATETIME2=SYSUTCDATETIME();
        INSERT dbo.LichHenNhac(MaLichHen,Kenh,ThoiGianDuKien,DiaChiNhan,TrangThai,NoiDung)
        SELECT d.MaLichHen,x.Kenh,m.ThoiGianDuKien,x.DiaChiNhan,N'CHO_GUI',m.NoiDung
        FROM @DaTao d JOIN dbo.BenhNhan b ON b.MaBenhNhan=@MaBenhNhan
        CROSS APPLY (SELECT N'EMAIL' Kenh,NULLIF(LTRIM(RTRIM(b.Email)),N'') DiaChiNhan
                     UNION ALL SELECT N'SMS',NULLIF(LTRIM(RTRIM(b.SoDienThoai)),N'')) x
        CROSS APPLY (VALUES(@Now,CONCAT(N'Bạn đã đặt lịch khám ',COALESCE(NULLIF(@ChuyenKhoa,N''),N'tại phòng khám'),N' vào ',CONVERT(NVARCHAR(16),DATEADD(HOUR,7,@ThoiGianHen),120),N'.')),
                            (DATEADD(HOUR,-24,@ThoiGianHen),CONCAT(N'Nhắc bạn có lịch khám ',COALESCE(NULLIF(@ChuyenKhoa,N''),N'tại phòng khám'),N' vào ',CONVERT(NVARCHAR(16),DATEADD(HOUR,7,@ThoiGianHen),120),N'.'))) m(ThoiGianDuKien,NoiDung)
        WHERE x.DiaChiNhan IS NOT NULL AND m.ThoiGianDuKien>=@Now;
        COMMIT;
        SELECT d.MaLichHen,h.BacSi,h.TrangThai FROM @DaTao d JOIN dbo.LichHen h ON h.MaLichHen=d.MaLichHen;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK; THROW;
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
        DECLARE @TrangThaiMoi NVARCHAR(40)=COALESCE(NULLIF(@TrangThai,N''),N'Đã đặt lịch');
        DECLARE @MaBenhNhan NVARCHAR(30);
        DECLARE @Now DATETIME2=SYSUTCDATETIME();
        IF NOT EXISTS(SELECT 1 FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK) WHERE MaLichHen=@MaLichHen AND DaXoa=0)
            THROW 50001,N'Không tìm thấy lịch hẹn.',1;

        SELECT @MaBenhNhan=MaBenhNhan FROM dbo.LichHen WHERE MaLichHen=@MaLichHen;
        UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
        WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
        UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
        WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');
        UPDATE dbo.LichHen
        SET BacSi=N'Chưa phân công',ChuyenKhoa=@ChuyenKhoa,ThoiGianHen=@ThoiGianHen,
            LyDoKham=@LyDoKham,TrangThai=@TrangThaiMoi
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        /* Đổi chuyên khoa thì bỏ dịch vụ của khoa cũ (dịch vụ dùng chung được giữ). */
        DELETE l FROM dbo.LichHenDichVu l JOIN dbo.DichVu d ON d.MaDichVu=l.MaDichVu
        WHERE l.MaLichHen=@MaLichHen AND d.ChuyenKhoa IS NOT NULL AND d.ChuyenKhoa<>ISNULL(@ChuyenKhoa,N'');

        IF @TrangThaiMoi NOT IN (N'Đã hủy',N'Không tới',N'Đã huỷ',N'Đã hủy bỏ',N'Đã từ chối')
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
                    (@Now, CONCAT(N'Lịch khám của bạn đã được cập nhật: ', COALESCE(NULLIF(@ChuyenKhoa,N''),N'tại phòng khám'), N', lúc ', CONVERT(NVARCHAR(16),DATEADD(HOUR,7,@ThoiGianHen),120), N'.')),
                    (DATEADD(HOUR, -24, @ThoiGianHen), CONCAT(N'Nhắc bạn có lịch khám ', COALESCE(NULLIF(@ChuyenKhoa,N''),N'tại phòng khám'), N' vào ', CONVERT(NVARCHAR(16),DATEADD(HOUR,7,@ThoiGianHen),120), N'.'))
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
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @AssignedDoctor NVARCHAR(150),@Status NVARCHAR(40),@Doctor NVARCHAR(150)=LTRIM(RTRIM(@BacSi));
        IF LEFT(@Doctor,4)=N'BS. ' SET @Doctor=SUBSTRING(@Doctor,5,150);
        SELECT @AssignedDoctor=BacSi,@Status=TrangThai
        FROM dbo.LichHen WITH(UPDLOCK,HOLDLOCK) WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF @AssignedDoctor IS NULL THROW 50001,N'Lịch hẹn không tồn tại.',1;
        IF @Status NOT IN(N'Đã check-in',N'Đang khám')
            THROW 50016,N'Bệnh nhân chưa được lễ tân check-in hoặc hồ sơ không ở trạng thái chờ khám.',1;
        IF @AssignedDoctor NOT IN(N'',N'Chưa phân công',@Doctor,N'BS. '+@Doctor)
            THROW 50017,N'Hồ sơ đã được bác sĩ khác tiếp nhận.',1;
        UPDATE dbo.LichHen SET BacSi=@Doctor,TrangThai=N'Đang khám'
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        UPDATE dbo.LanKham SET BacSi=@Doctor,TrangThai=N'Đang khám'
        WHERE MaLichHen=@MaLichHen AND DaXoa=0
          AND ISNULL(NULLIF(LTRIM(RTRIM(BacSi)),N''),N'Chưa phân công') IN(N'Chưa phân công',@Doctor,N'BS. '+@Doctor);
        IF @@ROWCOUNT=0 THROW 50018,N'Không tìm thấy lượt khám được lễ tân tạo cho lịch này.',1;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK; THROW;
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
        IF @Status NOT IN (N'Đã đặt lịch')
            THROW 50016,N'Lịch này đã được check-in hoặc đã đóng.',1;

        UPDATE dbo.LichHen SET TrangThai=N'Đã check-in',ThoiDiemTiepNhan=SYSUTCDATETIME()
        WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        IF NOT EXISTS
        (
            SELECT 1 FROM dbo.LanKham WITH (UPDLOCK,HOLDLOCK)
            WHERE MaLichHen=@MaLichHen AND DaXoa=0
        )
            INSERT dbo.LanKham(MaBenhNhan,MaLichHen,BacSi,TrangThai)
            SELECT MaBenhNhan,MaLichHen,N'Chưa phân công',N'Chờ bác sĩ'
            FROM dbo.LichHen WHERE MaLichHen=@MaLichHen AND DaXoa=0;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LichHen_KhongToi
    @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    UPDATE dbo.LichHen SET TrangThai=N'Không tới',ThoiDiemTiepNhan=SYSUTCDATETIME()
    WHERE MaLichHen=@MaLichHen AND DaXoa=0 AND TrangThai=N'Đã đặt lịch';
    IF @@ROWCOUNT=0 THROW 50161,N'Chỉ đánh dấu không tới cho lịch đang ở trạng thái Đã đặt lịch.',1;
    UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N'' WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
    UPDATE dbo.LichHenNhac SET TrangThai=N'HUY' WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');
    COMMIT;
END;
GO

/* Bấm nhầm thì được hoàn tác trong 60 phút. */
CREATE OR ALTER PROCEDURE dbo.sp_LichHen_HoanTac
    @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @TrangThai NVARCHAR(40),@Luc DATETIME2,@MaBenhNhan NVARCHAR(30),@ThoiGianHen DATETIME2;
    SELECT @TrangThai=TrangThai,@Luc=ThoiDiemTiepNhan,@MaBenhNhan=MaBenhNhan,@ThoiGianHen=ThoiGianHen
    FROM dbo.LichHen WITH (UPDLOCK,HOLDLOCK) WHERE MaLichHen=@MaLichHen AND DaXoa=0;
    IF @TrangThai IS NULL THROW 50001,N'Không tìm thấy lịch hẹn.',1;
    IF @TrangThai NOT IN (N'Không tới',N'Đã check-in') THROW 50161,N'Lịch này không có gì để hoàn tác.',1;
    IF @Luc IS NULL OR DATEDIFF(MINUTE,@Luc,SYSUTCDATETIME())>60
        THROW 50162,N'Đã quá 1 giờ, không hoàn tác được. Bệnh nhân cần đặt lịch mới.',1;
    IF @TrangThai=N'Đã check-in'
    BEGIN
        IF EXISTS(SELECT 1 FROM dbo.LanKham WHERE MaLichHen=@MaLichHen AND DaXoa=0 AND TrangThai<>N'Chờ bác sĩ')
            THROW 50163,N'Bác sĩ đã nhận khám, không hoàn tác được.',1;
        UPDATE dbo.LanKham SET DaXoa=1 WHERE MaLichHen=@MaLichHen AND DaXoa=0;
    END
    ELSE IF EXISTS(SELECT 1 FROM dbo.LichHen WHERE MaBenhNhan=@MaBenhNhan AND MaLichHen<>@MaLichHen AND DaXoa=0
                   AND CONVERT(date,DATEADD(HOUR,7,ThoiGianHen))=CONVERT(date,DATEADD(HOUR,7,@ThoiGianHen))
                   AND TrangThai NOT IN (N'Đã hủy',N'Không tới',N'Đã huỷ',N'Đã từ chối'))
        THROW 50132,N'Bệnh nhân đã đặt lịch khác trong ngày này.',1;
    UPDATE dbo.LichHen SET TrangThai=N'Đã đặt lịch',ThoiDiemTiepNhan=NULL WHERE MaLichHen=@MaLichHen;
    UPDATE dbo.LichHenNhac SET TrangThai=N'CHO_GUI'
    WHERE MaLichHen=@MaLichHen AND TrangThai=N'HUY' AND ThoiGianDuKien>SYSUTCDATETIME() AND @TrangThai=N'Không tới';
    COMMIT;
END;
GO

DROP PROCEDURE IF EXISTS dbo.usp_LichHen_TiepNhanTuChoi;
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
        IF @Status<>N'Đã đặt lịch' THROW 50016,N'Lịch hẹn không còn chờ xác nhận.',1;

        INSERT dbo.LichHenTuChoi(MaLichHen,BacSi,LyDo)
        SELECT @MaLichHen,@BacSiChuan,NULLIF(LTRIM(RTRIM(@LyDo)),N'')
        WHERE NOT EXISTS(SELECT 1 FROM dbo.LichHenTuChoi WHERE MaLichHen=@MaLichHen AND BacSi=@BacSiChuan);

        EXEC dbo.usp_LichHen_ChonBacSi @MaLichHen,@BacSiChuan,@Specialty,@StartAt,@NewDoctor OUTPUT;
        UPDATE dbo.LichHen
        SET BacSi=COALESCE(@NewDoctor,N'Chưa phân công'),
            TrangThai=CASE WHEN @NewDoctor IS NULL THEN N'Đã đặt lịch' ELSE N'Đã đặt lịch' END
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
    /* Xóa mềm: ẩn dữ liệu và đưa vào thùng rác, chưa xóa khỏi CSDL. */
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Ten NVARCHAR(250) = (SELECT CONCAT(b.HoTen, N' - ', h.ChuyenKhoa) FROM dbo.LichHen h WITH (UPDLOCK) JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan WHERE h.MaLichHen = @MaLichHen AND h.DaXoa = 0);
    IF @Ten IS NULL THROW 50001, N'Không tìm thấy dữ liệu cần xóa.', 1;
    INSERT dbo.ThungRac(Loai, MaBanGhi, TenHienThi) VALUES (N'Lịch hẹn', @MaLichHen, @Ten);
    DECLARE @Ma INT = SCOPE_IDENTITY();
    INSERT dbo.ThungRacChiTiet(MaThungRac, Bang, Khoa)
    SELECT @Ma, N'LichHen', CONVERT(NVARCHAR(40), MaLichHen) FROM dbo.LichHen WHERE DaXoa = 0 AND MaLichHen = @MaLichHen
    UNION ALL SELECT @Ma, N'LanKham', CONVERT(NVARCHAR(40), MaLanKham) FROM dbo.LanKham WHERE DaXoa = 0 AND MaLichHen = @MaLichHen
    UNION ALL SELECT @Ma, N'DonThuoc', CONVERT(NVARCHAR(40), MaDonThuoc) FROM dbo.DonThuoc WHERE DaXoa = 0 AND MaLanKham IN (SELECT MaLanKham FROM dbo.LanKham WHERE MaLichHen = @MaLichHen AND DaXoa = 0)
    UNION ALL SELECT @Ma, N'CanLamSang', CONVERT(NVARCHAR(40), MaCanLamSang) FROM dbo.CanLamSang WHERE DaXoa = 0 AND MaLanKham IN (SELECT MaLanKham FROM dbo.LanKham WHERE MaLichHen = @MaLichHen AND DaXoa = 0)
    UNION ALL SELECT @Ma, N'HoaDon', CONVERT(NVARCHAR(40), MaHoaDon) FROM dbo.HoaDon WHERE DaXoa = 0 AND MaLanKham IN (SELECT MaLanKham FROM dbo.LanKham WHERE MaLichHen = @MaLichHen AND DaXoa = 0);
    UPDATE dbo.ThongBao SET TrangThai = N'Đã hủy', NoiDung = N'' WHERE TrangThai = N'Chờ gửi' AND MaLichHen = @MaLichHen;
    UPDATE dbo.LichHenNhac SET TrangThai = N'HUY' WHERE TrangThai IN (N'CHO_GUI', N'DA_DAY_HANG_DOI') AND MaLichHen = @MaLichHen;
    EXEC dbo.usp_ThungRac_DanhDau @Ma, 1;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_LanKham_Them
    @MaBenhNhan NVARCHAR(30), @MaLichHen NVARCHAR(30)=NULL, @BacSi NVARCHAR(150), @TrieuChung NVARCHAR(MAX)=NULL, @ChanDoan NVARCHAR(500)=NULL, @Mach INT=NULL, @HuyetAp NVARCHAR(30)=NULL, @NhietDo DECIMAL(4,1)=NULL, @LoiDan NVARCHAR(MAX)=NULL, @TrangThai NVARCHAR(40)=NULL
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
    INSERT dbo.LanKham(MaBenhNhan,MaLichHen,BacSi,TrieuChung,ChanDoan,Mach,HuyetAp,NhietDo,LoiDan,TrangThai)
    OUTPUT inserted.MaLanKham INTO @DaTao
    VALUES(@MaBenhNhan,@MaLichHen,@BacSi,@TrieuChung,@ChanDoan,@Mach,@HuyetAp,@NhietDo,@LoiDan,COALESCE(NULLIF(@TrangThai,N''),N'Đang khám'));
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
    @NguoiThucHien NVARCHAR(150)=NULL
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
            HuyetAp=@HuyetAp, NhietDo=@NhietDo, LoiDan=@LoiDan, TrangThai=@TrangThai
        WHERE MaLanKham=@MaLanKham AND DaXoa=0;

        IF @CapNhatHoSo=1
            UPDATE dbo.BenhNhan SET TienSu=NULLIF(LTRIM(RTRIM(@TienSu)), N''),
                                    DiUng=NULLIF(LTRIM(RTRIM(@DiUng)), N'')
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
CREATE OR ALTER PROCEDURE dbo.usp_LanKham_Xoa @MaLanKham NVARCHAR(30)
AS
BEGIN
    /* Xóa mềm: ẩn dữ liệu và đưa vào thùng rác, chưa xóa khỏi CSDL. */
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Ten NVARCHAR(250) = (SELECT b.HoTen FROM dbo.LanKham k WITH (UPDLOCK) JOIN dbo.BenhNhan b ON b.MaBenhNhan = k.MaBenhNhan WHERE k.MaLanKham = @MaLanKham AND k.DaXoa = 0);
    IF @Ten IS NULL THROW 50001, N'Không tìm thấy dữ liệu cần xóa.', 1;
    INSERT dbo.ThungRac(Loai, MaBanGhi, TenHienThi) VALUES (N'Lượt khám', @MaLanKham, @Ten);
    DECLARE @Ma INT = SCOPE_IDENTITY();
    INSERT dbo.ThungRacChiTiet(MaThungRac, Bang, Khoa)
    SELECT @Ma, N'LanKham', CONVERT(NVARCHAR(40), MaLanKham) FROM dbo.LanKham WHERE DaXoa = 0 AND MaLanKham = @MaLanKham
    UNION ALL SELECT @Ma, N'LichHen', CONVERT(NVARCHAR(40), MaLichHen) FROM dbo.LichHen WHERE DaXoa = 0 AND MaLichHen IN (SELECT MaLichHen FROM dbo.LanKham WHERE MaLanKham = @MaLanKham)
    UNION ALL SELECT @Ma, N'DonThuoc', CONVERT(NVARCHAR(40), MaDonThuoc) FROM dbo.DonThuoc WHERE DaXoa = 0 AND MaLanKham IN (@MaLanKham)
    UNION ALL SELECT @Ma, N'CanLamSang', CONVERT(NVARCHAR(40), MaCanLamSang) FROM dbo.CanLamSang WHERE DaXoa = 0 AND MaLanKham IN (@MaLanKham)
    UNION ALL SELECT @Ma, N'HoaDon', CONVERT(NVARCHAR(40), MaHoaDon) FROM dbo.HoaDon WHERE DaXoa = 0 AND MaLanKham IN (@MaLanKham);
    UPDATE dbo.ThongBao SET TrangThai = N'Đã hủy', NoiDung = N'' WHERE TrangThai = N'Chờ gửi' AND MaLichHen IN (SELECT MaLichHen FROM dbo.LanKham WHERE MaLanKham = @MaLanKham);
    UPDATE dbo.LichHenNhac SET TrangThai = N'HUY' WHERE TrangThai IN (N'CHO_GUI', N'DA_DAY_HANG_DOI') AND MaLichHen IN (SELECT MaLichHen FROM dbo.LanKham WHERE MaLanKham = @MaLanKham);
    EXEC dbo.usp_ThungRac_DanhDau @Ma, 1;
    COMMIT;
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

        INSERT dbo.BenhNhan (HoTen, CCCD, NgaySinh, GioiTinh, SoDienThoai, LienHeKhanCapHoTen,
            LienHeKhanCapSoDienThoai, Email, DiaChi, TienSu, DiUng)
        SELECT LTRIM(RTRIM(j.Name)), NULLIF(j.CitizenId, ''), j.DateOfBirth, NULLIF(j.Gender, ''), NULLIF(j.Phone, ''),
               NULLIF(j.EmergencyContactName, ''), NULLIF(j.EmergencyContactPhone, ''), NULLIF(j.Email, ''),
               NULLIF(j.Address, ''), NULLIF(j.History, ''), NULLIF(j.Allergy, '')
        FROM OPENJSON(@DanhSachJson)
        WITH
        (
            Name NVARCHAR(150) '$.Name', CitizenId VARCHAR(12) '$.CitizenId', DateOfBirth DATE '$.DateOfBirth', Gender NVARCHAR(20) '$.Gender',
            Phone VARCHAR(20) '$.Phone', EmergencyContactName NVARCHAR(150) '$.EmergencyContactName',
            EmergencyContactPhone VARCHAR(20) '$.EmergencyContactPhone', Email VARCHAR(150) '$.Email', Address NVARCHAR(300) '$.Address',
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
               SUM(CASE WHEN h.TrangThai = N'Không tới' THEN 1 ELSE 0 END) AS [Amount],
               CAST(100.0 * SUM(CASE WHEN h.TrangThai = N'Không tới' THEN 1 ELSE 0 END) /
                   NULLIF(COUNT_BIG(*), 0) AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               CAST(0 AS DECIMAL(18,2)) AS Total
        FROM dbo.LichHen h
        WHERE h.DaXoa = 0 AND h.ThoiGianHen < SYSUTCDATETIME()
          AND h.ThoiGianHen >= @TuNgay AND h.ThoiGianHen < DATEADD(DAY, 1, @DenNgay)
          AND h.TrangThai IN (N'Đã check-in', N'Đang khám', N'Hoàn thành', N'Không tới')
        GROUP BY CONVERT(DATE, h.ThoiGianHen)
        ORDER BY CONVERT(DATE, h.ThoiGianHen);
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
CREATE OR ALTER PROCEDURE dbo.sp_BaoCao_PhanTichTheoNgay
    @LoaiBaoCao NVARCHAR(40)
AS
BEGIN
    SET NOCOUNT ON;

    IF @LoaiBaoCao = N'revenue-by-service'
    BEGIN
        SELECT CONVERT(DATE, COALESCE(h.NgayThanhToan, h.NgayLap)) AS [Day], c.LoaiXetNghiem AS [Label],
               COUNT(DISTINCT h.MaHoaDon) AS [Count],
               CAST(0 AS DECIMAL(9,2)) AS [Amount], CAST(0 AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               SUM(c.Gia) AS Total
        FROM dbo.CanLamSang c
        JOIN dbo.HoaDon h ON h.MaLanKham = c.MaLanKham
        WHERE c.DaXoa = 0 AND h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
        GROUP BY CONVERT(DATE, COALESCE(h.NgayThanhToan, h.NgayLap)), c.LoaiXetNghiem
        ORDER BY [Day];
        RETURN;
    END;

    IF @LoaiBaoCao = N'revenue-by-doctor'
    BEGIN
        SELECT CONVERT(DATE, COALESCE(h.NgayThanhToan, h.NgayLap)) AS [Day], ISNULL(k.BacSi, N'Chưa xác định') AS [Label],
               COUNT_BIG(h.MaHoaDon) AS [Count],
               CAST(0 AS DECIMAL(18,2)) AS [Amount], CAST(0 AS DECIMAL(9,2)) AS [Rate],
               SUM(h.TienKham) AS ExaminationFee, SUM(h.TienThuoc) AS MedicineFee,
               SUM(h.TienDichVu) AS ServiceFee, SUM(h.TongTien) AS Total
        FROM dbo.HoaDon h
        LEFT JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham AND k.DaXoa = 0
        WHERE h.DaXoa = 0 AND h.TrangThai = N'Đã thanh toán'
        GROUP BY CONVERT(DATE, COALESCE(h.NgayThanhToan, h.NgayLap)), ISNULL(k.BacSi, N'Chưa xác định')
        ORDER BY [Day];
        RETURN;
    END;

    IF @LoaiBaoCao = N'no-show-rate'
    BEGIN
        SELECT CONVERT(DATE, h.ThoiGianHen) AS [Day], CONVERT(NVARCHAR(10), CONVERT(DATE, h.ThoiGianHen), 23) AS [Label],
               COUNT_BIG(*) AS [Count],
               SUM(CASE WHEN h.TrangThai = N'Không tới' THEN 1 ELSE 0 END) AS [Amount],
               CAST(100.0 * SUM(CASE WHEN h.TrangThai = N'Không tới' THEN 1 ELSE 0 END) /
                   NULLIF(COUNT_BIG(*), 0) AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               CAST(0 AS DECIMAL(18,2)) AS Total
        FROM dbo.LichHen h
        WHERE h.DaXoa = 0 AND h.ThoiGianHen < SYSUTCDATETIME()
          AND h.TrangThai IN (N'Đã check-in', N'Đang khám', N'Hoàn thành', N'Không tới')
        GROUP BY CONVERT(DATE, h.ThoiGianHen)
        ORDER BY [Day];
        RETURN;
    END;

    IF @LoaiBaoCao = N'top-drugs'
    BEGIN
        SELECT CONVERT(DATE, d.NgayKe) AS [Day], LTRIM(RTRIM(t.TenThuoc)) AS [Label], SUM(ct.SoLuong) AS [Count],
               COUNT(DISTINCT d.MaDonThuoc) AS [Amount], CAST(0 AS DECIMAL(9,2)) AS [Rate],
               CAST(0 AS DECIMAL(18,2)) AS ExaminationFee,
               CAST(0 AS DECIMAL(18,2)) AS MedicineFee,
               CAST(0 AS DECIMAL(18,2)) AS ServiceFee,
               CAST(0 AS DECIMAL(18,2)) AS Total
        FROM dbo.ChiTietDonThuoc ct
        JOIN dbo.DonThuoc d ON d.MaDonThuoc = ct.MaDonThuoc AND d.DaXoa = 0
        JOIN dbo.Thuoc t ON t.MaThuoc = ct.MaThuoc
        GROUP BY CONVERT(DATE, d.NgayKe), LTRIM(RTRIM(t.TenThuoc))
        ORDER BY [Day];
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

CREATE OR ALTER PROCEDURE dbo.usp_LichHen_BenhNhanSua
    @MaLichHen NVARCHAR(30), @MaBenhNhan NVARCHAR(30),
    @ChuyenKhoa NVARCHAR(150), @ThoiGianHen DATETIME2,
    @LyDoKham NVARCHAR(500)=NULL, @DanhSachDichVuJson NVARCHAR(MAX)=N'[]'
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @LockResult INT,@NgayDat DATETIME2,@TrangThai NVARCHAR(40),
            @NgayBatDauUtc DATETIME2=DATEADD(HOUR,-7,CONVERT(DATETIME2,CONVERT(date,DATEADD(HOUR,7,@ThoiGianHen)))),
            @NgayKetThucUtc DATETIME2,@LockKey NVARCHAR(255);
        SET @NgayKetThucUtc=DATEADD(DAY,1,@NgayBatDauUtc);
        SET @LockKey=CONCAT(N'LichHen:BenhNhan:',@MaBenhNhan,':',CONVERT(CHAR(8),DATEADD(HOUR,7,@ThoiGianHen),112));
        EXEC @LockResult=sys.sp_getapplock
            @Resource=@LockKey,
            @LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
        IF @LockResult<0 THROW 50130,N'Không thể khóa lịch hẹn. Vui lòng thử lại.',1;
        SELECT @NgayDat=NgayDat,@TrangThai=TrangThai
        FROM dbo.LichHen WITH(UPDLOCK,HOLDLOCK)
        WHERE MaLichHen=@MaLichHen AND MaBenhNhan=@MaBenhNhan AND DaXoa=0;
        IF @NgayDat IS NULL THROW 50001,N'Không tìm thấy lịch hẹn thuộc tài khoản của bạn.',1;
        IF DATEDIFF(SECOND,@NgayDat,SYSUTCDATETIME())>1800
            THROW 50135,N'Đã quá 30 phút kể từ lúc đăng ký, không thể sửa lịch.',1;
        IF @TrangThai NOT IN(N'Đã đặt lịch')
            THROW 50136,N'Lịch đã được lễ tân tiếp nhận, không thể sửa.',1;
        IF @ThoiGianHen<=SYSUTCDATETIME() THROW 50131,N'Thời gian khám phải ở tương lai.',1;
        IF EXISTS(SELECT 1 FROM dbo.LichHen WITH(UPDLOCK,HOLDLOCK)
                  WHERE MaBenhNhan=@MaBenhNhan AND MaLichHen<>@MaLichHen AND DaXoa=0
                    AND ThoiGianHen>=@NgayBatDauUtc AND ThoiGianHen<@NgayKetThucUtc
                    AND TrangThai NOT IN(N'Đã hủy',N'Không tới',N'Đã huỷ',N'Đã từ chối'))
            THROW 50132,N'Bạn đã đăng ký lịch khám trong ngày này.',1;
        IF ISJSON(COALESCE(@DanhSachDichVuJson,N'[]'))<>1
            THROW 50133,N'Danh sách dịch vụ không hợp lệ.',1;
        IF EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@DanhSachDichVuJson,N'[]')) j
                  LEFT JOIN dbo.DichVu d ON d.MaDichVu=TRY_CONVERT(NVARCHAR(30),j.value)
                  WHERE d.MaDichVu IS NULL OR d.DangHoatDong=0)
            THROW 50134,N'Có dịch vụ không tồn tại hoặc đã ngừng hoạt động.',1;
        IF EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@DanhSachDichVuJson,N'[]')) j
                  JOIN dbo.DichVu d ON d.MaDichVu=TRY_CONVERT(NVARCHAR(30),j.value)
                  WHERE d.ChuyenKhoa IS NOT NULL AND d.ChuyenKhoa<>ISNULL(@ChuyenKhoa,N''))
            THROW 50137,N'Có dịch vụ không thuộc chuyên khoa đã chọn.',1;
        UPDATE dbo.LichHen SET ChuyenKhoa=@ChuyenKhoa,ThoiGianHen=@ThoiGianHen,LyDoKham=@LyDoKham,
            BacSi=N'Chưa phân công'
        WHERE MaLichHen=@MaLichHen AND MaBenhNhan=@MaBenhNhan AND DaXoa=0;
        IF EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@DanhSachDichVuJson,N'[]')))
        BEGIN
            DELETE FROM dbo.LichHenDichVu WHERE MaLichHen=@MaLichHen;
            INSERT dbo.LichHenDichVu(MaLichHen,MaDichVu,SoLuong,DonGia)
            SELECT @MaLichHen,dv.MaDichVu,1,dv.DonGia
            FROM OPENJSON(COALESCE(@DanhSachDichVuJson,N'[]')) j
            JOIN dbo.DichVu dv ON dv.MaDichVu=TRY_CONVERT(NVARCHAR(30),j.value) AND dv.DangHoatDong=1;
        END
        UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
        WHERE MaLichHen=@MaLichHen AND TrangThai IN(N'CHO_GUI',N'DA_DAY_HANG_DOI');
        DECLARE @Now DATETIME2=SYSUTCDATETIME();
        INSERT dbo.LichHenNhac(MaLichHen,Kenh,ThoiGianDuKien,DiaChiNhan,TrangThai,NoiDung)
        SELECT @MaLichHen,x.Kenh,m.ThoiGianDuKien,x.DiaChiNhan,N'CHO_GUI',m.NoiDung
        FROM dbo.BenhNhan b
        CROSS APPLY(SELECT N'EMAIL' Kenh,NULLIF(LTRIM(RTRIM(b.Email)),N'') DiaChiNhan
                    UNION ALL SELECT N'SMS',NULLIF(LTRIM(RTRIM(b.SoDienThoai)),N'')) x
        CROSS APPLY(VALUES(@Now,CONCAT(N'Lịch khám của bạn đã được cập nhật: ',@ChuyenKhoa,N' lúc ',CONVERT(NVARCHAR(16),DATEADD(HOUR,7,@ThoiGianHen),120))),
                          (DATEADD(HOUR,-24,@ThoiGianHen),CONCAT(N'Nhắc bạn có lịch khám ',@ChuyenKhoa,N' lúc ',CONVERT(NVARCHAR(16),DATEADD(HOUR,7,@ThoiGianHen),120)))) m(ThoiGianDuKien,NoiDung)
        WHERE b.MaBenhNhan=@MaBenhNhan AND x.DiaChiNhan IS NOT NULL AND m.ThoiGianDuKien>=@Now;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK; THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_DanhDauChuaCap
    @MaDonThuoc NVARCHAR(30), @NguoiThucHien NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    UPDATE dbo.DonThuoc WITH(UPDLOCK,ROWLOCK)
    SET TrangThai=N'Chưa cấp'
    WHERE MaDonThuoc=@MaDonThuoc AND DaXoa=0 AND TrangThai IN (N'Chờ cấp phát', N'Chờ thuốc', N'Cần đổi thuốc');
    IF @@ROWCOUNT=0 THROW 50102,N'Đơn thuốc không còn ở trạng thái chờ cấp phát.',1;
    INSERT dbo.AuditLog(NguoiThucHien,HanhDong,DoiTuong,MaBanGhi,ThoiGian)
    VALUES(@NguoiThucHien,N'Ghi nhận chưa cấp',N'Đơn thuốc',@MaDonThuoc,SYSUTCDATETIME());
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_DichVu_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT MaDichVu AS Id,TenDichVu AS Name,ISNULL(NhomDichVu,N'') AS [Group],
           DonGia AS Price,DangHoatDong AS IsActive,ISNULL(ChuyenKhoa,N'') AS Specialty
    FROM dbo.DichVu WHERE DangHoatDong=1 ORDER BY NhomDichVu,TenDichVu;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_DichVu_ChiTiet @MaDichVu NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT MaDichVu AS Id,TenDichVu AS Name,ISNULL(NhomDichVu,N'') AS [Group],
           DonGia AS Price,DangHoatDong AS IsActive,ISNULL(ChuyenKhoa,N'') AS Specialty
    FROM dbo.DichVu WHERE MaDichVu=@MaDichVu AND DaXoa=0;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_DichVu_Them
    @TenDichVu NVARCHAR(200),@NhomDichVu NVARCHAR(100)=NULL,@DonGia DECIMAL(18,2),@ChuyenKhoa NVARCHAR(150)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF NULLIF(LTRIM(RTRIM(@TenDichVu)),N'') IS NULL OR @DonGia<0
        THROW 50140,N'Tên dịch vụ hoặc giá không hợp lệ.',1;
    IF NULLIF(@ChuyenKhoa,N'') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.vw_ChuyenKhoa WHERE Name=@ChuyenKhoa)
        THROW 50140,N'Chuyên khoa không hợp lệ.',1;
    INSERT dbo.DichVu(TenDichVu,NhomDichVu,DonGia,DangHoatDong,ChuyenKhoa)
    VALUES(LTRIM(RTRIM(@TenDichVu)),NULLIF(LTRIM(RTRIM(@NhomDichVu)),N''),@DonGia,1,NULLIF(@ChuyenKhoa,N''));
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_DichVu_Sua
    @MaDichVu NVARCHAR(30),@TenDichVu NVARCHAR(200),@NhomDichVu NVARCHAR(100)=NULL,
    @DonGia DECIMAL(18,2),@DangHoatDong BIT,@ChuyenKhoa NVARCHAR(150)=NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @DonGia<0 OR NULLIF(LTRIM(RTRIM(@TenDichVu)),N'') IS NULL
        THROW 50140,N'Tên dịch vụ hoặc giá không hợp lệ.',1;
    IF NULLIF(@ChuyenKhoa,N'') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.vw_ChuyenKhoa WHERE Name=@ChuyenKhoa)
        THROW 50140,N'Chuyên khoa không hợp lệ.',1;
    /* NULL = giữ nguyên chuyên khoa; chuỗi rỗng = dùng chung mọi khoa. */
    UPDATE dbo.DichVu SET TenDichVu=@TenDichVu,NhomDichVu=@NhomDichVu,
        DonGia=@DonGia,DangHoatDong=@DangHoatDong,
        ChuyenKhoa=CASE WHEN @ChuyenKhoa IS NULL THEN ChuyenKhoa ELSE NULLIF(@ChuyenKhoa,N'') END
    WHERE MaDichVu=@MaDichVu;
    IF @@ROWCOUNT=0 THROW 50001,N'Không tìm thấy dịch vụ.',1;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_DichVu_Xoa @MaDichVu NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Ten NVARCHAR(250), @Cu BIT;
    SELECT @Ten = TenDichVu, @Cu = DangHoatDong FROM dbo.DichVu WHERE MaDichVu = @MaDichVu AND DaXoa = 0;
    IF @Ten IS NULL THROW 50001, N'Không tìm thấy dữ liệu cần xóa.', 1;
    INSERT dbo.ThungRac(Loai, MaBanGhi, TenHienThi, TrangThaiCu) VALUES (N'Dịch vụ', @MaDichVu, @Ten, @Cu);
    UPDATE dbo.DichVu SET DaXoa = 1, DangHoatDong = 0 WHERE MaDichVu = @MaDichVu;
    COMMIT;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_ChuyenKhoa_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    /* Chuyên khoa khám kèm tên các bác sĩ đang làm việc ở khoa đó. */
    SELECT k.Name, ISNULL(bs.Doctors,N'') AS Doctors
    FROM dbo.vw_ChuyenKhoa k
    OUTER APPLY
    (
        SELECT STRING_AGG(CONVERT(NVARCHAR(MAX),t.HoTen),N', ') AS Doctors
        FROM dbo.NhanVien nv
        JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=nv.MaTaiKhoan
        JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro AND v.TenVaiTro=N'Bác sĩ'
        WHERE nv.BoPhan=k.Name AND t.DangHoatDong=1 AND nv.DangLamViec=1 AND nv.DaXoa=0
    ) bs
    ORDER BY k.ThuTu;
END;
GO
/* Quyền tối thiểu phục vụ luồng: lễ tân xem/thu phí đơn; dược sĩ xem/xác nhận cấp phát. */
DECLARE @RoleReception NVARCHAR(20)=(SELECT TOP(1) MaVaiTro FROM dbo.VaiTro WHERE TenVaiTro=N'Lễ tân');
DECLARE @RolePharmacy NVARCHAR(20)=(SELECT TOP(1) MaVaiTro FROM dbo.VaiTro WHERE TenVaiTro=N'Dược sĩ');
IF @RoleReception IS NOT NULL
BEGIN
    IF NOT EXISTS(SELECT 1 FROM dbo.VaiTroQuyen WHERE MaVaiTro=@RoleReception AND MaChucNang=N'Đơn thuốc')
        INSERT dbo.VaiTroQuyen(MaVaiTro,MaChucNang,DuocXem,DuocThem,DuocSua,DuocXoa)
        VALUES(@RoleReception,N'Đơn thuốc',1,0,1,0);
    ELSE
        UPDATE dbo.VaiTroQuyen SET DuocXem=1,DuocThem=0,DuocSua=1,DuocXoa=0,NgayCapNhat=SYSUTCDATETIME()
        WHERE MaVaiTro=@RoleReception AND MaChucNang=N'Đơn thuốc';
END;
IF @RolePharmacy IS NOT NULL
    UPDATE dbo.VaiTroQuyen SET DuocXem=1,DuocThem=0,DuocSua=1,DuocXoa=0,NgayCapNhat=SYSUTCDATETIME()
    WHERE MaVaiTro=@RolePharmacy AND MaChucNang=N'Đơn thuốc';
GO

/* Lễ tân tra hồ sơ bệnh nhân theo CCCD khi đặt lịch hộ. */
CREATE OR ALTER PROCEDURE dbo.sp_BenhNhan_TraCuuCCCD @CCCD VARCHAR(12)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP(1) b.MaBenhNhan AS Id, b.HoTen AS Name, b.CCCD AS CitizenId, b.NgaySinh AS DateOfBirth,
           ISNULL(b.GioiTinh, N'') AS Gender, ISNULL(b.SoDienThoai, '') AS Phone,
           ISNULL(b.LienHeKhanCapHoTen, N'') AS EmergencyContactName,
           ISNULL(b.LienHeKhanCapSoDienThoai, '') AS EmergencyContactPhone,
           ISNULL(b.Email, '') AS Email, ISNULL(b.DiaChi, N'') AS Address,
           ISNULL(b.TienSu, N'') AS History, ISNULL(b.DiUng, N'') AS Allergy,
           ISNULL(t.TenDangNhap, '') AS Username
    FROM dbo.BenhNhan b
    LEFT JOIN dbo.TaiKhoan t ON t.MaTaiKhoan = b.MaTaiKhoan
    WHERE b.CCCD = @CCCD AND b.DaXoa = 0;
END;
GO

/* Bệnh nhân chọn kênh nhắc (SMS hoặc EMAIL) cho một lịch hẹn. Thời điểm gửi: trước 24 giờ,
   nếu đã qua thì trước 2 giờ, nếu vẫn qua thì gửi ngay. ThoiGianHen lưu theo UTC, nội dung ghi giờ Việt Nam. */
CREATE OR ALTER PROCEDURE dbo.sp_LichHen_DatNhac
    @MaLichHen NVARCHAR(30), @MaBenhNhan NVARCHAR(30), @Kenh NVARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @Kenh NOT IN (N'SMS', N'EMAIL') THROW 50141, N'Kênh nhắc không hợp lệ.', 1;
    BEGIN TRANSACTION;
    DECLARE @ThoiGianHen DATETIME2, @ChuyenKhoa NVARCHAR(150), @TrangThai NVARCHAR(40),
            @DiaChi NVARCHAR(150), @Now DATETIME2 = SYSUTCDATETIME();
    SELECT @ThoiGianHen = h.ThoiGianHen, @ChuyenKhoa = h.ChuyenKhoa, @TrangThai = h.TrangThai,
           @DiaChi = NULLIF(LTRIM(RTRIM(CASE WHEN @Kenh = N'SMS' THEN b.SoDienThoai ELSE b.Email END)), '')
    FROM dbo.LichHen h WITH (UPDLOCK, HOLDLOCK)
    JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
    WHERE h.MaLichHen = @MaLichHen AND h.MaBenhNhan = @MaBenhNhan AND h.DaXoa = 0 AND b.DaXoa = 0;
    IF @ThoiGianHen IS NULL THROW 50001, N'Không tìm thấy lịch hẹn thuộc tài khoản của bạn.', 1;
    IF @ThoiGianHen <= @Now OR @TrangThai IN (N'Đã hủy', N'Không tới',N'Đã huỷ', N'Đã hủy bỏ', N'Đã từ chối', N'Hoàn thành', N'Đã hoàn thành')
        THROW 50142, N'Lịch này đã qua hoặc đã đóng nên không thể đặt nhắc.', 1;
    IF @DiaChi IS NULL THROW 50143, N'Hồ sơ chưa có số điện thoại hoặc email cho kênh nhắc đã chọn.', 1;

    DECLARE @GuiLuc DATETIME2 = CASE
        WHEN DATEADD(HOUR, -24, @ThoiGianHen) > @Now THEN DATEADD(HOUR, -24, @ThoiGianHen)
        WHEN DATEADD(HOUR, -2, @ThoiGianHen) > @Now THEN DATEADD(HOUR, -2, @ThoiGianHen)
        ELSE @Now END;
    DECLARE @NoiDung NVARCHAR(1000) = CONCAT(N'Nhắc bạn có lịch khám ',
        COALESCE(NULLIF(@ChuyenKhoa, N''), N'tại phòng khám'), N' vào ',
        CONVERT(NVARCHAR(16), DATEADD(HOUR, 7, @ThoiGianHen), 120), N'.');

    /* Bỏ các nhắc chưa đến hạn để chỉ còn kênh bệnh nhân vừa chọn. */
    UPDATE dbo.LichHenNhac SET TrangThai = N'HUY'
    WHERE MaLichHen = @MaLichHen AND TrangThai = N'CHO_GUI' AND ThoiGianDuKien > @Now;

    /* Không tạo trùng khi bấm nhiều lần (tránh gửi lặp SMS). */
    IF EXISTS (SELECT 1 FROM dbo.LichHenNhac WHERE MaLichHen = @MaLichHen AND Kenh = @Kenh
               AND DiaChiNhan = @DiaChi AND NoiDung = @NoiDung AND TrangThai IN (N'CHO_GUI', N'DA_DAY_HANG_DOI')
               AND (@GuiLuc = @Now OR ThoiGianDuKien = @GuiLuc))
        SELECT TOP (1) @GuiLuc = ThoiGianDuKien FROM dbo.LichHenNhac
        WHERE MaLichHen = @MaLichHen AND Kenh = @Kenh AND DiaChiNhan = @DiaChi AND NoiDung = @NoiDung
          AND TrangThai IN (N'CHO_GUI', N'DA_DAY_HANG_DOI') ORDER BY ThoiGianDuKien DESC;
    ELSE
        INSERT dbo.LichHenNhac (MaLichHen, Kenh, ThoiGianDuKien, DiaChiNhan, TrangThai, NoiDung)
        VALUES (@MaLichHen, @Kenh, @GuiLuc, @DiaChi, N'CHO_GUI', @NoiDung);
    COMMIT;
    SELECT @Kenh AS Channel, @DiaChi AS Recipient, @GuiLuc AS SendAt;
END;
GO

/* Bệnh nhân tự sửa hồ sơ: chỉ họ tên, ngày sinh, điện thoại, email. Không đụng tới CCCD. */
CREATE OR ALTER PROCEDURE dbo.sp_BenhNhan_TuSuaHoSo
    @MaBenhNhan NVARCHAR(30), @HoTen NVARCHAR(150), @NgaySinh DATE = NULL,
    @SoDienThoai VARCHAR(20), @Email VARCHAR(150) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    SET @Email = NULLIF(LTRIM(RTRIM(@Email)), '');
    BEGIN TRANSACTION;
    DECLARE @MaTaiKhoan NVARCHAR(20), @Found BIT = 0;
    SELECT @MaTaiKhoan = MaTaiKhoan, @Found = 1 FROM dbo.BenhNhan WITH (UPDLOCK, HOLDLOCK)
    WHERE MaBenhNhan = @MaBenhNhan AND DaXoa = 0;
    IF @Found = 0 THROW 50001, N'Không tìm thấy bệnh nhân.', 1;
    IF EXISTS (SELECT 1 FROM dbo.TaiKhoan WITH (UPDLOCK, HOLDLOCK)
               WHERE (@MaTaiKhoan IS NULL OR MaTaiKhoan <> @MaTaiKhoan)
                 AND (SoDienThoai = @SoDienThoai OR Email = @Email))
        THROW 50012, N'Email hoặc số điện thoại đã được tài khoản khác sử dụng.', 1;

    UPDATE dbo.BenhNhan SET HoTen = @HoTen, NgaySinh = @NgaySinh, SoDienThoai = @SoDienThoai, Email = @Email
    WHERE MaBenhNhan = @MaBenhNhan;
    UPDATE dbo.TaiKhoan SET HoTen = @HoTen, SoDienThoai = @SoDienThoai, Email = @Email
    WHERE MaTaiKhoan = @MaTaiKhoan;

    /* Các nhắc chưa gửi chuyển sang địa chỉ mới. */
    UPDATE n SET DiaChiNhan = CASE WHEN n.Kenh = N'SMS' THEN @SoDienThoai ELSE @Email END
    FROM dbo.LichHenNhac n JOIN dbo.LichHen h ON h.MaLichHen = n.MaLichHen
    WHERE h.MaBenhNhan = @MaBenhNhan AND n.TrangThai = N'CHO_GUI'
      AND (n.Kenh = N'SMS' OR (n.Kenh = N'EMAIL' AND @Email IS NOT NULL));
    UPDATE n SET TrangThai = N'HUY'
    FROM dbo.LichHenNhac n JOIN dbo.LichHen h ON h.MaLichHen = n.MaLichHen
    WHERE h.MaBenhNhan = @MaBenhNhan AND n.TrangThai = N'CHO_GUI' AND n.Kenh = N'EMAIL' AND @Email IS NULL;
    COMMIT;
END;
GO

/* Thuốc nào trong đơn không đủ tồn kho (thuốc ngừng hoạt động coi như còn 0). */
CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_ThieuThuoc @MaDonThuoc NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT CONCAT(t.TenThuoc, N' ', t.HamLuong) AS DrugName, SUM(c.SoLuong) AS Needed,
           IIF(t.DangHoatDong = 1, t.SoLuongTon, 0) AS InStock
    FROM dbo.ChiTietDonThuoc c JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
    WHERE c.MaDonThuoc = @MaDonThuoc
    GROUP BY t.MaThuoc, t.TenThuoc, t.HamLuong, t.DangHoatDong, t.SoLuongTon
    HAVING SUM(c.SoLuong) > IIF(t.DangHoatDong = 1, t.SoLuongTon, 0);
END;
GO

/* Dược sĩ chọn hướng xử lý khi thiếu thuốc. Không trừ kho, không phát lẻ. */
CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_ChuyenTrangThai
    @MaDonThuoc NVARCHAR(30), @TrangThai NVARCHAR(40), @NguoiThucHien NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @TrangThai NOT IN (N'Chờ thuốc', N'Cần đổi thuốc') THROW 50151, N'Trạng thái không hợp lệ.', 1;
    BEGIN TRANSACTION;
    UPDATE dbo.DonThuoc WITH (UPDLOCK, ROWLOCK)
    SET TrangThai = @TrangThai, DaBaoThuoc = 0,
        NgayChoThuoc = IIF(@TrangThai = N'Chờ thuốc', SYSUTCDATETIME(), NULL)
    WHERE MaDonThuoc = @MaDonThuoc AND DaXoa = 0 AND TrangThai IN (N'Chờ cấp phát', N'Chờ thuốc') AND TrangThai <> @TrangThai;
    IF @@ROWCOUNT = 0 THROW 50102, N'Đơn thuốc không còn ở trạng thái xử lý được.', 1;
    INSERT dbo.AuditLog(NguoiThucHien, HanhDong, DoiTuong, MaBanGhi, ThoiGian)
    VALUES (@NguoiThucHien, @TrangThai, N'Đơn thuốc', @MaDonThuoc, SYSUTCDATETIME());
    COMMIT;
END;
GO

/* Chạy định kỳ: đóng đơn chờ quá 7 ngày; báo bệnh nhân khi kho đã đủ cả đơn. */
CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_XuLyChoThuoc
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @HetHan TABLE (MaDonThuoc NVARCHAR(30));
    DECLARE @CoThuoc TABLE (MaDonThuoc NVARCHAR(30), MaBenhNhan NVARCHAR(30), NgayChoThuoc DATETIME2);
    BEGIN TRANSACTION;
    UPDATE dbo.DonThuoc SET TrangThai = N'Chưa cấp'
    OUTPUT inserted.MaDonThuoc INTO @HetHan
    WHERE DaXoa = 0 AND TrangThai = N'Chờ thuốc' AND NgayChoThuoc < DATEADD(DAY, -7, SYSUTCDATETIME());
    INSERT dbo.AuditLog(NguoiThucHien, HanhDong, DoiTuong, MaBanGhi, ThoiGian)
    SELECT N'Hệ thống', N'Ghi nhận chưa cấp', N'Đơn thuốc', MaDonThuoc, SYSUTCDATETIME() FROM @HetHan;

    UPDATE d SET DaBaoThuoc = 1
    OUTPUT inserted.MaDonThuoc, inserted.MaBenhNhan, inserted.NgayChoThuoc INTO @CoThuoc
    FROM dbo.DonThuoc d
    WHERE d.DaXoa = 0 AND d.TrangThai = N'Chờ thuốc' AND d.DaBaoThuoc = 0
      AND NOT EXISTS
      (
          SELECT 1 FROM dbo.ChiTietDonThuoc c JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
          WHERE c.MaDonThuoc = d.MaDonThuoc
          GROUP BY t.MaThuoc, t.DangHoatDong, t.SoLuongTon
          HAVING SUM(c.SoLuong) > IIF(t.DangHoatDong = 1, t.SoLuongTon, 0)
      );
    INSERT dbo.ThongBao (Kenh, DiaChiNhan, TieuDe, NoiDung, TrangThai)
    SELECT x.Kenh, x.DiaChi, N'Thuốc của bạn đã có tại Yuna',
           CONCAT(N'Đơn thuốc ', c.MaDonThuoc, N' đã đủ thuốc. Mời bạn đến lấy trước ngày ',
                  CONVERT(NVARCHAR(10), DATEADD(HOUR, 7, DATEADD(DAY, 7, c.NgayChoThuoc)), 103), N'.'),
           N'Chờ gửi'
    FROM @CoThuoc c JOIN dbo.BenhNhan b ON b.MaBenhNhan = c.MaBenhNhan
    CROSS APPLY (VALUES (N'EMAIL', NULLIF(LTRIM(RTRIM(b.Email)), '')),
                        (N'SMS', NULLIF(LTRIM(RTRIM(b.SoDienThoai)), ''))) x(Kenh, DiaChi)
    WHERE x.DiaChi IS NOT NULL;
    COMMIT;
END;
GO

/* Bỏ bước lễ tân xác nhận: lịch đặt xong là thành công. */
UPDATE dbo.LichHen SET TrangThai=N'Đã đặt lịch' WHERE TrangThai IN (N'Chờ xác nhận',N'Chờ phân công',N'Đã xác nhận');
UPDATE dbo.LichHen SET TrangThai=N'Không tới' WHERE TrangThai=N'Không đến';
GO

GO
/* ===== Thùng rác: khôi phục và dọn sau 30 ngày ===== */
CREATE OR ALTER PROCEDURE dbo.usp_ThungRac_DanhDau @MaThungRac INT, @DaXoa BIT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE x SET DaXoa = @DaXoa FROM dbo.BenhNhan x JOIN dbo.ThungRacChiTiet c
        ON c.Bang = N'BenhNhan' AND c.Khoa = CONVERT(NVARCHAR(40), x.MaBenhNhan) WHERE c.MaThungRac = @MaThungRac;
    UPDATE x SET DaXoa = @DaXoa FROM dbo.LichHen x JOIN dbo.ThungRacChiTiet c
        ON c.Bang = N'LichHen' AND c.Khoa = CONVERT(NVARCHAR(40), x.MaLichHen) WHERE c.MaThungRac = @MaThungRac;
    UPDATE x SET DaXoa = @DaXoa FROM dbo.LanKham x JOIN dbo.ThungRacChiTiet c
        ON c.Bang = N'LanKham' AND c.Khoa = CONVERT(NVARCHAR(40), x.MaLanKham) WHERE c.MaThungRac = @MaThungRac;
    UPDATE x SET DaXoa = @DaXoa FROM dbo.DonThuoc x JOIN dbo.ThungRacChiTiet c
        ON c.Bang = N'DonThuoc' AND c.Khoa = CONVERT(NVARCHAR(40), x.MaDonThuoc) WHERE c.MaThungRac = @MaThungRac;
    UPDATE x SET DaXoa = @DaXoa FROM dbo.CanLamSang x JOIN dbo.ThungRacChiTiet c
        ON c.Bang = N'CanLamSang' AND c.Khoa = CONVERT(NVARCHAR(40), x.MaCanLamSang) WHERE c.MaThungRac = @MaThungRac;
    UPDATE x SET DaXoa = @DaXoa FROM dbo.HoaDon x JOIN dbo.ThungRacChiTiet c
        ON c.Bang = N'HoaDon' AND c.Khoa = CONVERT(NVARCHAR(40), x.MaHoaDon) WHERE c.MaThungRac = @MaThungRac;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_ThungRac_DanhSach
AS
BEGIN
    SET NOCOUNT ON;
    SELECT MaThungRac AS Id, Loai AS Type, MaBanGhi AS Code, TenHienThi AS Name, NgayXoa AS DeletedAt,
           CASE WHEN DATEDIFF(DAY, NgayXoa, SYSUTCDATETIME()) >= 30 THEN 0
                ELSE 30 - DATEDIFF(DAY, NgayXoa, SYSUTCDATETIME()) END AS DaysLeft
    FROM dbo.ThungRac
    ORDER BY NgayXoa DESC, MaThungRac DESC;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_ThungRac_KhoiPhuc @MaThungRac INT
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @Loai NVARCHAR(20), @Khoa NVARCHAR(40), @Cu BIT;
    SELECT @Loai = Loai, @Khoa = MaBanGhi, @Cu = TrangThaiCu
    FROM dbo.ThungRac WITH (UPDLOCK) WHERE MaThungRac = @MaThungRac;
    IF @Loai IS NULL THROW 50001, N'Không tìm thấy mục trong thùng rác.', 1;

    /* Dữ liệu cha còn trong thùng rác thì phải khôi phục cha trước. */
    IF EXISTS (SELECT 1 FROM dbo.ThungRacChiTiet c
               JOIN dbo.LichHen h ON c.Bang = N'LichHen' AND c.Khoa = h.MaLichHen
               JOIN dbo.BenhNhan b ON b.MaBenhNhan = h.MaBenhNhan
               WHERE c.MaThungRac = @MaThungRac AND b.DaXoa = 1 AND @Loai <> N'Bệnh nhân')
       OR EXISTS (SELECT 1 FROM dbo.ThungRacChiTiet c
               JOIN dbo.LanKham k ON c.Bang = N'LanKham' AND c.Khoa = k.MaLanKham
               JOIN dbo.BenhNhan b ON b.MaBenhNhan = k.MaBenhNhan
               WHERE c.MaThungRac = @MaThungRac AND b.DaXoa = 1 AND @Loai <> N'Bệnh nhân')
       OR (@Loai = N'Đơn thuốc' AND EXISTS (SELECT 1 FROM dbo.DonThuoc d JOIN dbo.LanKham k ON k.MaLanKham = d.MaLanKham
               WHERE d.MaDonThuoc = @Khoa AND k.DaXoa = 1))
        THROW 50151, N'Hãy khôi phục bệnh nhân hoặc lượt khám liên quan trước.', 1;

    EXEC dbo.usp_ThungRac_DanhDau @MaThungRac, 0;
    IF @Loai = N'Thuốc' UPDATE dbo.Thuoc SET DaXoa = 0, DangHoatDong = ISNULL(@Cu, 1) WHERE MaThuoc = @Khoa;
    IF @Loai = N'Dịch vụ' UPDATE dbo.DichVu SET DaXoa = 0, DangHoatDong = ISNULL(@Cu, 1) WHERE MaDichVu = @Khoa;
    IF @Loai = N'Nhân sự'
    BEGIN
        UPDATE dbo.NhanVien SET DaXoa = 0 WHERE MaTaiKhoan = @Khoa;
        UPDATE dbo.TaiKhoan SET DangHoatDong = ISNULL(@Cu, 1) WHERE MaTaiKhoan = @Khoa;
    END;
    DELETE FROM dbo.ThungRac WHERE MaThungRac = @MaThungRac;
    COMMIT;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_ThungRac_DonDep
AS
BEGIN
    /* Xóa cứng những mục đã nằm trong thùng rác quá 30 ngày. API gọi định kỳ. */
    SET NOCOUNT ON;
    DECLARE @Ma INT, @Loai NVARCHAR(20), @Khoa NVARCHAR(40);
    DECLARE ds CURSOR LOCAL STATIC FOR
        SELECT MaThungRac, Loai, MaBanGhi FROM dbo.ThungRac
        WHERE NgayXoa < DATEADD(DAY, -30, SYSUTCDATETIME()) ORDER BY NgayXoa;
    OPEN ds;
    FETCH NEXT FROM ds INTO @Ma, @Loai, @Khoa;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        BEGIN TRY
            IF @Loai = N'Bệnh nhân' AND EXISTS (SELECT 1 FROM dbo.BenhNhan WHERE MaBenhNhan = @Khoa AND DaXoa = 1)
                EXEC dbo.usp_BenhNhan_XoaCung @Khoa;
            IF @Loai = N'Lịch hẹn' AND EXISTS (SELECT 1 FROM dbo.LichHen WHERE MaLichHen = @Khoa AND DaXoa = 1)
                EXEC dbo.usp_LichHen_XoaCung @Khoa;
            IF @Loai = N'Lượt khám' AND EXISTS (SELECT 1 FROM dbo.LanKham WHERE MaLanKham = @Khoa AND DaXoa = 1)
                EXEC dbo.usp_LanKham_XoaCung @Khoa;
            IF @Loai = N'Đơn thuốc' AND EXISTS (SELECT 1 FROM dbo.DonThuoc WHERE MaDonThuoc = @Khoa AND DaXoa = 1)
                EXEC dbo.sp_DonThuoc_XoaCung @Khoa;
            /* Thuốc, dịch vụ đã từng nằm trong đơn hoặc hóa đơn thì giữ ẩn vĩnh viễn để chứng từ cũ không mất dòng. */
            IF @Loai = N'Thuốc'
               AND NOT EXISTS (SELECT 1 FROM dbo.ChiTietDonThuoc WHERE MaThuoc = @Khoa)
               AND NOT EXISTS (SELECT 1 FROM dbo.HoaDonChiTiet WHERE MaThuoc = @Khoa)
            BEGIN
                DELETE FROM dbo.KhoGiaoDich WHERE MaThuoc = @Khoa;
                DELETE FROM dbo.Thuoc WHERE MaThuoc = @Khoa AND DaXoa = 1;
            END;
            IF @Loai = N'Dịch vụ' AND NOT EXISTS (SELECT 1 FROM dbo.LichHenDichVu WHERE MaDichVu = @Khoa)
                DELETE FROM dbo.DichVu WHERE MaDichVu = @Khoa AND DaXoa = 1;
            IF @Loai = N'Nhân sự' DELETE FROM dbo.NhanVien WHERE MaTaiKhoan = @Khoa AND DaXoa = 1;
            DELETE FROM dbo.ThungRac WHERE MaThungRac = @Ma;
        END TRY
        BEGIN CATCH
            IF XACT_STATE() <> 0 ROLLBACK; /* Giữ lại mục lỗi, lần dọn sau thử lại. */
        END CATCH;
        FETCH NEXT FROM ds INTO @Ma, @Loai, @Khoa;
    END;
    CLOSE ds; DEALLOCATE ds;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_BenhNhan_XoaCung @MaBenhNhan NVARCHAR(30) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        IF NOT EXISTS (SELECT 1 FROM dbo.BenhNhan WHERE MaBenhNhan=@MaBenhNhan)
            THROW 50001,N'Không tìm thấy bệnh nhân.',1;
        DELETE FROM dbo.HoaDonChiTiet WHERE MaHoaDon IN (SELECT MaHoaDon FROM dbo.HoaDon WHERE MaBenhNhan=@MaBenhNhan);
        DELETE FROM dbo.HoaDon WHERE MaBenhNhan=@MaBenhNhan;
        DELETE FROM dbo.KhoGiaoDich WHERE MaChiTietDonThuoc IN
            (SELECT c.MaChiTiet FROM dbo.ChiTietDonThuoc c INNER JOIN dbo.DonThuoc d ON d.MaDonThuoc=c.MaDonThuoc INNER JOIN dbo.LanKham l ON l.MaLanKham=d.MaLanKham WHERE l.MaBenhNhan=@MaBenhNhan);
        DELETE FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc IN (SELECT d.MaDonThuoc FROM dbo.DonThuoc d INNER JOIN dbo.LanKham l ON l.MaLanKham=d.MaLanKham WHERE l.MaBenhNhan=@MaBenhNhan);
        DELETE FROM dbo.DonThuoc WHERE MaLanKham IN (SELECT MaLanKham FROM dbo.LanKham WHERE MaBenhNhan=@MaBenhNhan);
        DELETE FROM dbo.CanLamSang WHERE MaBenhNhan=@MaBenhNhan;
        DELETE FROM dbo.LanKham WHERE MaBenhNhan=@MaBenhNhan;
        DELETE FROM dbo.LichHenNhac WHERE MaLichHen IN (SELECT MaLichHen FROM dbo.LichHen WHERE MaBenhNhan=@MaBenhNhan);
        DELETE FROM dbo.LichHenTuChoi WHERE MaLichHen IN (SELECT MaLichHen FROM dbo.LichHen WHERE MaBenhNhan=@MaBenhNhan);
        DELETE FROM dbo.LichHen WHERE MaBenhNhan=@MaBenhNhan;
        DELETE FROM dbo.BenhNhanLichSu WHERE MaBenhNhan=@MaBenhNhan;
        DELETE FROM dbo.BenhNhan WHERE MaBenhNhan=@MaBenhNhan;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_LichHen_XoaCung @MaLichHen NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @LockResult INT;
        EXEC @LockResult=sys.sp_getapplock @Resource=N'LichHen:PhanCong:GLOBAL',
             @LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
        IF @LockResult<0 THROW 50015,N'Không thể khóa lịch để hủy.',1;
        UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
        WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
        UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
        WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');
        DELETE FROM dbo.HoaDonChiTiet WHERE MaHoaDon IN (SELECT MaHoaDon FROM dbo.HoaDon WHERE MaLanKham IN (SELECT MaLanKham FROM dbo.LanKham WHERE MaLichHen=@MaLichHen));
        DELETE FROM dbo.HoaDon WHERE MaLanKham IN (SELECT MaLanKham FROM dbo.LanKham WHERE MaLichHen=@MaLichHen);
        DELETE FROM dbo.KhoGiaoDich WHERE MaChiTietDonThuoc IN (SELECT c.MaChiTiet FROM dbo.ChiTietDonThuoc c INNER JOIN dbo.DonThuoc d ON d.MaDonThuoc=c.MaDonThuoc INNER JOIN dbo.LanKham l ON l.MaLanKham=d.MaLanKham WHERE l.MaLichHen=@MaLichHen);
        DELETE FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc IN (SELECT d.MaDonThuoc FROM dbo.DonThuoc d INNER JOIN dbo.LanKham l ON l.MaLanKham=d.MaLanKham WHERE l.MaLichHen=@MaLichHen);
        DELETE FROM dbo.DonThuoc WHERE MaLanKham IN (SELECT MaLanKham FROM dbo.LanKham WHERE MaLichHen=@MaLichHen);
        DELETE FROM dbo.CanLamSang WHERE MaLanKham IN (SELECT MaLanKham FROM dbo.LanKham WHERE MaLichHen=@MaLichHen);
        DELETE FROM dbo.LanKham WHERE MaLichHen=@MaLichHen;
        DELETE FROM dbo.LichHenNhac WHERE MaLichHen=@MaLichHen;
        DELETE FROM dbo.LichHenTuChoi WHERE MaLichHen=@MaLichHen;
        DELETE FROM dbo.LichHen WHERE MaLichHen=@MaLichHen;
        IF @@ROWCOUNT=0 THROW 50001,N'Không tìm thấy lịch hẹn.',1;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_LanKham_XoaCung @MaLanKham NVARCHAR(30) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaLichHen NVARCHAR(30), @MaBenhNhan NVARCHAR(30);
        SELECT @MaLichHen=MaLichHen,@MaBenhNhan=MaBenhNhan FROM dbo.LanKham WHERE MaLanKham=@MaLanKham;
        IF @MaBenhNhan IS NULL THROW 50001,N'Không tìm thấy lần khám.',1;
        DELETE FROM dbo.HoaDonChiTiet WHERE MaHoaDon IN (SELECT MaHoaDon FROM dbo.HoaDon WHERE MaLanKham=@MaLanKham);
        DELETE FROM dbo.HoaDon WHERE MaLanKham=@MaLanKham;
        DELETE FROM dbo.KhoGiaoDich WHERE MaChiTietDonThuoc IN (SELECT c.MaChiTiet FROM dbo.ChiTietDonThuoc c INNER JOIN dbo.DonThuoc d ON d.MaDonThuoc=c.MaDonThuoc WHERE d.MaLanKham=@MaLanKham);
        DELETE FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc IN (SELECT MaDonThuoc FROM dbo.DonThuoc WHERE MaLanKham=@MaLanKham);
        DELETE FROM dbo.DonThuoc WHERE MaLanKham=@MaLanKham;
        DELETE FROM dbo.CanLamSang WHERE MaLanKham=@MaLanKham;
        DELETE FROM dbo.LanKham WHERE MaLanKham=@MaLanKham;
        IF @MaLichHen IS NOT NULL
        BEGIN
            UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
            WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
            DELETE FROM dbo.LichHenNhac WHERE MaLichHen=@MaLichHen;
            DELETE FROM dbo.LichHenTuChoi WHERE MaLichHen=@MaLichHen;
            DELETE FROM dbo.LichHen WHERE MaLichHen=@MaLichHen;
        END;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_XoaCung @MaDonThuoc NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaLanKham NVARCHAR(30), @TrangThai NVARCHAR(40);
        SELECT @MaLanKham=MaLanKham, @TrangThai=TrangThai
        FROM dbo.DonThuoc WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonThuoc=@MaDonThuoc;
        IF @MaLanKham IS NULL THROW 50001, N'Không tìm thấy đơn thuốc.', 1;
        DELETE FROM dbo.HoaDonChiTiet WHERE MaHoaDon IN (SELECT MaHoaDon FROM dbo.HoaDon WHERE MaLanKham=@MaLanKham);
        DELETE FROM dbo.HoaDon WHERE MaLanKham=@MaLanKham;
        DELETE FROM dbo.KhoGiaoDich WHERE MaChiTietDonThuoc IN (SELECT MaChiTiet FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc=@MaDonThuoc);
        DELETE FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc=@MaDonThuoc;
        DELETE FROM dbo.DonThuoc WHERE MaDonThuoc=@MaDonThuoc;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO
