SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF DB_ID(N'PhongKhamm') IS NOT NULL
BEGIN
    ALTER DATABASE PhongKhamm SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE PhongKhamm;
END;
CREATE DATABASE PhongKhamm;
GO
USE PhongKhamm;
GO
CREATE SEQUENCE dbo.Seq_BenhNhan AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_LichHen AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_LanKham AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_Thuoc AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_DonThuoc AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_ChiTietDonThuoc AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_CanLamSang AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_DichVu AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_HoaDonChiTiet AS INT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_KhoGiaoDich AS BIGINT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_LichHenNhac AS BIGINT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE dbo.Seq_HoaDon AS INT START WITH 1 INCREMENT BY 1;
GO

IF OBJECT_ID(N'dbo.BenhNhan', N'U') IS NULL
CREATE TABLE dbo.BenhNhan
(
    MaBenhNhan NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'BN', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_BenhNhan), 6))),
    HoTen NVARCHAR(150) NOT NULL,
    NgaySinh DATE NULL,
    GioiTinh NVARCHAR(20) NULL,
    SoDienThoai VARCHAR(20) NULL,
    Email VARCHAR(150) NULL,
    DiaChi NVARCHAR(300) NULL,
    TienSu NVARCHAR(1000) NULL,
    DiUng NVARCHAR(1000) NULL,
    NgayTao DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.BenhNhanLichSu', N'U') IS NULL
CREATE TABLE dbo.BenhNhanLichSu
(
    MaLichSu BIGINT IDENTITY(1, 1) PRIMARY KEY,
    MaBenhNhan NVARCHAR(30) NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    HanhDong NVARCHAR(30) NOT NULL,
    HoTen NVARCHAR(150) NULL,
    NgaySinh DATE NULL,
    GioiTinh NVARCHAR(20) NULL,
    SoDienThoai VARCHAR(20) NULL,
    Email VARCHAR(150) NULL,
    DiaChi NVARCHAR(300) NULL,
    TienSu NVARCHAR(1000) NULL,
    DiUng NVARCHAR(1000) NULL,
    NguoiThayDoi NVARCHAR(150) NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
CREATE OR ALTER TRIGGER dbo.trg_BenhNhan_LuuLichSu
ON dbo.BenhNhan
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.BenhNhanLichSu
        (MaBenhNhan, HanhDong, HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng, NguoiThayDoi)
    SELECT d.MaBenhNhan, N'Cáº­p nháº­t', d.HoTen, d.NgaySinh, d.GioiTinh, d.SoDienThoai, d.Email,
           d.DiaChi, d.TienSu, d.DiUng, SUSER_SNAME()
    FROM deleted d;
END;
GO
IF OBJECT_ID(N'dbo.LichHen', N'U') IS NULL
CREATE TABLE dbo.LichHen
(
    MaLichHen NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'LH', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_LichHen), 6))),
    MaBenhNhan NVARCHAR(30) NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    BacSi NVARCHAR(150) NOT NULL,
    ChuyenKhoa NVARCHAR(150) NULL,
    ThoiGianHen DATETIME2 NOT NULL,
    LyDoKham NVARCHAR(500) NULL,
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chá» xÃ¡c nháº­n',
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.LanKham', N'U') IS NULL
CREATE TABLE dbo.LanKham
(
    MaLanKham NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'LK', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_LanKham), 6))),
    MaBenhNhan NVARCHAR(30) NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    MaLichHen NVARCHAR(30) NULL REFERENCES dbo.LichHen(MaLichHen),
    BacSi NVARCHAR(150) NOT NULL,
    NgayKham DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    TrieuChung NVARCHAR(MAX) NULL,
    ChanDoan NVARCHAR(500) NULL,
    Mach INT NULL,
    HuyetAp NVARCHAR(30) NULL,
    NhietDo DECIMAL(4, 1) NULL,
    LoiDan NVARCHAR(MAX) NULL,
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Äang khÃ¡m',
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.Thuoc', N'U') IS NULL
CREATE TABLE dbo.Thuoc
(
    MaThuoc NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'TH', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_Thuoc), 6))),
    TenThuoc NVARCHAR(200) NOT NULL,
    HoatChat NVARCHAR(200) NULL,
    HamLuong NVARCHAR(100) NULL,
    DonViTinh NVARCHAR(40) NOT NULL,
    SoLuongTon INT NOT NULL DEFAULT 0,
    HanSuDung DATE NULL,
    DonGia DECIMAL(18, 2) NOT NULL DEFAULT 0,
    DangHoatDong BIT NOT NULL DEFAULT 1
);
GO
IF OBJECT_ID(N'dbo.DonThuoc', N'U') IS NULL
CREATE TABLE dbo.DonThuoc
(
    MaDonThuoc NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'DT', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_DonThuoc), 6))),
    MaLanKham NVARCHAR(30) NOT NULL REFERENCES dbo.LanKham(MaLanKham),
    MaBenhNhan NVARCHAR(30) NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    BacSi NVARCHAR(150) NOT NULL,
    ChanDoan NVARCHAR(500) NULL,
    LoiDan NVARCHAR(MAX) NULL,
    NgayKe DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chá» cáº¥p phÃ¡t',
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.ChiTietDonThuoc', N'U') IS NULL
CREATE TABLE dbo.ChiTietDonThuoc
(
    MaChiTiet NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'CT', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_ChiTietDonThuoc), 6))),
    MaDonThuoc NVARCHAR(30) NOT NULL REFERENCES dbo.DonThuoc(MaDonThuoc),
    MaThuoc NVARCHAR(30) NOT NULL REFERENCES dbo.Thuoc(MaThuoc),
    SoLuong INT NOT NULL,
    LieuDung NVARCHAR(300) NOT NULL,
    DuongDung NVARCHAR(100) NOT NULL,
    SoNgayDung INT NOT NULL
);
GO
IF OBJECT_ID(N'dbo.CanLamSang', N'U') IS NULL
CREATE TABLE dbo.CanLamSang
(
    MaCanLamSang NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'CLS', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_CanLamSang), 6))),
    MaLanKham NVARCHAR(30) NOT NULL REFERENCES dbo.LanKham(MaLanKham),
    MaBenhNhan NVARCHAR(30) NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    LoaiXetNghiem NVARCHAR(150) NOT NULL,
    ChiDinh NVARCHAR(500) NULL,
    KetQua NVARCHAR(MAX) NULL,
    DonVi NVARCHAR(50) NULL,
    Gia DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Đã chỉ định',
    NgayChiDinh DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    NgayThucHien DATETIME2 NULL,
    NguoiThucHien NVARCHAR(150) NULL,
    TepKetQua NVARCHAR(500) NULL,
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.DichVu', N'U') IS NULL
CREATE TABLE dbo.DichVu
(
    MaDichVu NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'DV', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_DichVu), 6))),
    TenDichVu NVARCHAR(200) NOT NULL,
    NhomDichVu NVARCHAR(100) NULL,
    DonGia DECIMAL(18, 2) NOT NULL DEFAULT 0,
    DangHoatDong BIT NOT NULL DEFAULT 1
);
GO
IF OBJECT_ID(N'dbo.HoaDon', N'U') IS NULL
CREATE TABLE dbo.HoaDon
(
    MaHoaDon NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'HD', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_HoaDon), 6))),
    MaBenhNhan NVARCHAR(30) NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    MaLanKham NVARCHAR(30) NULL REFERENCES dbo.LanKham(MaLanKham),
    TienKham DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TienThuoc DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TienDichVu DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TongTien AS (TienKham + TienThuoc + TienDichVu) PERSISTED,
    PhuongThucThanhToan NVARCHAR(50) NULL,
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'ChÆ°a thanh toÃ¡n',
    NgayLap DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.HoaDonChiTiet', N'U') IS NULL
CREATE TABLE dbo.HoaDonChiTiet
(
    MaHoaDonChiTiet NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'HDCT', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_HoaDonChiTiet), 6))),
    MaHoaDon NVARCHAR(30) NOT NULL REFERENCES dbo.HoaDon(MaHoaDon),
    MaDichVu NVARCHAR(30) NULL REFERENCES dbo.DichVu(MaDichVu),
    MaThuoc NVARCHAR(30) NULL REFERENCES dbo.Thuoc(MaThuoc),
    NoiDung NVARCHAR(300) NOT NULL,
    SoLuong INT NOT NULL DEFAULT 1,
    DonGia DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ThanhTien AS (SoLuong * DonGia) PERSISTED,
    CONSTRAINT CK_HoaDonChiTiet_Loai CHECK ((MaDichVu IS NOT NULL AND MaThuoc IS NULL) OR (MaDichVu IS NULL AND MaThuoc IS NOT NULL)),
    CONSTRAINT CK_HoaDonChiTiet_SoLuong CHECK (SoLuong > 0),
    CONSTRAINT CK_HoaDonChiTiet_DonGia CHECK (DonGia >= 0)
);
GO
IF OBJECT_ID(N'dbo.KhoGiaoDich', N'U') IS NULL
CREATE TABLE dbo.KhoGiaoDich
(
    MaGiaoDich BIGINT NOT NULL PRIMARY KEY DEFAULT (NEXT VALUE FOR dbo.Seq_KhoGiaoDich),
    MaThuoc NVARCHAR(30) NOT NULL REFERENCES dbo.Thuoc(MaThuoc),
    MaChiTietDonThuoc NVARCHAR(30) NULL REFERENCES dbo.ChiTietDonThuoc(MaChiTiet),
    LoaiGiaoDich NVARCHAR(20) NOT NULL,
    SoLuong INT NOT NULL,
    TonTruoc INT NOT NULL,
    TonSau INT NOT NULL,
    LyDo NVARCHAR(300) NULL,
    NguoiThucHien NVARCHAR(150) NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_KhoGiaoDich_Loai CHECK (LoaiGiaoDich IN (N'NHAP', N'XUAT', N'DIEU_CHINH')),
    CONSTRAINT CK_KhoGiaoDich_SoLuong CHECK (SoLuong > 0),
    CONSTRAINT CK_KhoGiaoDich_Ton CHECK (TonTruoc >= 0 AND TonSau >= 0)
);
GO
IF OBJECT_ID(N'dbo.LichHenNhac', N'U') IS NULL
CREATE TABLE dbo.LichHenNhac
(
    MaNhac BIGINT NOT NULL PRIMARY KEY DEFAULT (NEXT VALUE FOR dbo.Seq_LichHenNhac),
    MaLichHen NVARCHAR(30) NOT NULL REFERENCES dbo.LichHen(MaLichHen),
    Kenh NVARCHAR(20) NOT NULL,
    ThoiGianDuKien DATETIME2 NOT NULL,
    DiaChiNhan NVARCHAR(150) NOT NULL,
    TrangThai NVARCHAR(30) NOT NULL DEFAULT N'CHO_GUI',
    SoLanThu INT NOT NULL DEFAULT 0,
    GuiLuc DATETIME2 NULL,
    NoiDung NVARCHAR(1000) NULL,
    CONSTRAINT CK_LichHenNhac_Kenh CHECK (Kenh IN (N'EMAIL', N'SMS', N'IN_APP'))
);
GO
IF OBJECT_ID(N'dbo.AuditLog', N'U') IS NULL
CREATE TABLE dbo.AuditLog
(
    MaAudit BIGINT IDENTITY(1, 1) PRIMARY KEY,
    NguoiThucHien NVARCHAR(150) NOT NULL,
    HanhDong NVARCHAR(50) NOT NULL,
    DoiTuong NVARCHAR(150) NOT NULL,
    MaBanGhi NVARCHAR(50) NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
IF OBJECT_ID(N'dbo.VaiTro', N'U') IS NULL
CREATE TABLE dbo.VaiTro
(
    MaVaiTro INT IDENTITY(1, 1) PRIMARY KEY,
    TenVaiTro NVARCHAR(50) NOT NULL UNIQUE,
    MoTa NVARCHAR(250) NULL
);
GO
IF OBJECT_ID(N'dbo.TaiKhoan', N'U') IS NULL
CREATE TABLE dbo.TaiKhoan
(
    MaTaiKhoan INT IDENTITY(1, 1) PRIMARY KEY,
    MaBenhNhan NVARCHAR(30) NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    MaVaiTro INT NULL,
    HoTen NVARCHAR(150) NOT NULL,
    Email VARCHAR(150) NULL UNIQUE,
    SoDienThoai VARCHAR(20) NULL UNIQUE,
    MatKhauBam VARCHAR(255) NOT NULL,
    MaDatLaiMatKhau VARCHAR(120) NULL,
    HanDatLaiMatKhau DATETIME2 NULL,
    DangHoatDong BIT NOT NULL DEFAULT 1,
    NgayTao DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
/* Mỗi tài khoản thuộc đúng một vai trò; migrate mô hình cũ nếu cần. */
IF COL_LENGTH(N'dbo.TaiKhoan', N'MaVaiTro') IS NULL
    ALTER TABLE dbo.TaiKhoan ADD MaVaiTro INT NULL;
IF OBJECT_ID(N'dbo.TaiKhoanVaiTro', N'U') IS NOT NULL
BEGIN
    UPDATE t
    SET MaVaiTro = tv.MaVaiTro
    FROM dbo.TaiKhoan t
    INNER JOIN
    (
        SELECT MaTaiKhoan, MIN(MaVaiTro) AS MaVaiTro
        FROM dbo.TaiKhoanVaiTro
        GROUP BY MaTaiKhoan
    ) tv ON tv.MaTaiKhoan = t.MaTaiKhoan
    WHERE t.MaVaiTro IS NULL;
    DROP TABLE dbo.TaiKhoanVaiTro;
END;
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_TaiKhoan_VaiTro')
    ALTER TABLE dbo.TaiKhoan ADD CONSTRAINT FK_TaiKhoan_VaiTro FOREIGN KEY (MaVaiTro) REFERENCES dbo.VaiTro(MaVaiTro);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_TaiKhoan_MaBenhNhan' AND object_id = OBJECT_ID(N'dbo.TaiKhoan'))
    CREATE UNIQUE INDEX UX_TaiKhoan_MaBenhNhan ON dbo.TaiKhoan(MaBenhNhan) WHERE MaBenhNhan IS NOT NULL;
GO
IF OBJECT_ID(N'dbo.TaiKhoanQuyen', N'U') IS NULL
CREATE TABLE dbo.TaiKhoanQuyen
(
    MaTaiKhoan INT NOT NULL REFERENCES dbo.TaiKhoan(MaTaiKhoan),
    MaChucNang NVARCHAR(50) NOT NULL,
    DuocXem BIT NOT NULL DEFAULT 0,
    DuocThem BIT NOT NULL DEFAULT 0,
    DuocSua BIT NOT NULL DEFAULT 0,
    DuocXoa BIT NOT NULL DEFAULT 0,
    NgayCapNhat DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_TaiKhoanQuyen PRIMARY KEY (MaTaiKhoan, MaChucNang)
);
GO
IF OBJECT_ID(N'dbo.ThongBao', N'U') IS NULL
CREATE TABLE dbo.ThongBao
(
    MaThongBao BIGINT IDENTITY(1, 1) PRIMARY KEY,
    MaTaiKhoan INT NULL REFERENCES dbo.TaiKhoan(MaTaiKhoan),
    Kenh NVARCHAR(20) NOT NULL,
    DiaChiNhan NVARCHAR(150) NOT NULL,
    TieuDe NVARCHAR(250) NOT NULL,
    NoiDung NVARCHAR(2000) NOT NULL,
    TrangThai NVARCHAR(30) NOT NULL DEFAULT N'Chá» gá»­i',
    NgayTao DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    NgayGui DATETIME2 NULL
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BenhNhan_HoTen' AND object_id = OBJECT_ID(N'dbo.BenhNhan')) CREATE INDEX IX_BenhNhan_HoTen ON dbo.BenhNhan(HoTen);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHen_ThoiGianHen' AND object_id = OBJECT_ID(N'dbo.LichHen')) CREATE INDEX IX_LichHen_ThoiGianHen ON dbo.LichHen(ThoiGianHen, TrangThai);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ThongBao_TrangThai' AND object_id = OBJECT_ID(N'dbo.ThongBao')) CREATE INDEX IX_ThongBao_TrangThai ON dbo.ThongBao(TrangThai, NgayTao);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CanLamSang_MaLanKham' AND object_id = OBJECT_ID(N'dbo.CanLamSang')) CREATE INDEX IX_CanLamSang_MaLanKham ON dbo.CanLamSang(MaLanKham, TrangThai);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HoaDonChiTiet_MaHoaDon' AND object_id = OBJECT_ID(N'dbo.HoaDonChiTiet')) CREATE INDEX IX_HoaDonChiTiet_MaHoaDon ON dbo.HoaDonChiTiet(MaHoaDon);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_KhoGiaoDich_MaThuoc' AND object_id = OBJECT_ID(N'dbo.KhoGiaoDich')) CREATE INDEX IX_KhoGiaoDich_MaThuoc ON dbo.KhoGiaoDich(MaThuoc, ThoiGian);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHenNhac_TrangThai' AND object_id = OBJECT_ID(N'dbo.LichHenNhac')) CREATE INDEX IX_LichHenNhac_TrangThai ON dbo.LichHenNhac(TrangThai, ThoiGianDuKien);
GO

/* Chuẩn hóa giá trị mặc định tiếng Việt để bản ghi mới không bị lỗi mã hóa. */
DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql = @sql + N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(dc.parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(dc.parent_object_id))
    + N' DROP CONSTRAINT ' + QUOTENAME(dc.name) + N';' + CHAR(13)
FROM sys.default_constraints dc
JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
WHERE (OBJECT_NAME(dc.parent_object_id) = N'LichHen' AND c.name = N'TrangThai')
   OR (OBJECT_NAME(dc.parent_object_id) = N'LanKham' AND c.name = N'TrangThai')
   OR (OBJECT_NAME(dc.parent_object_id) = N'DonThuoc' AND c.name = N'TrangThai')
   OR (OBJECT_NAME(dc.parent_object_id) = N'HoaDon' AND c.name = N'TrangThai')
   OR (OBJECT_NAME(dc.parent_object_id) = N'ThongBao' AND c.name = N'TrangThai');
IF @sql <> N'' EXEC sys.sp_executesql @sql;
ALTER TABLE dbo.LichHen ADD CONSTRAINT DF_LichHen_TrangThai DEFAULT N'Chờ xác nhận' FOR TrangThai;
ALTER TABLE dbo.LanKham ADD CONSTRAINT DF_LanKham_TrangThai DEFAULT N'Đang khám' FOR TrangThai;
ALTER TABLE dbo.DonThuoc ADD CONSTRAINT DF_DonThuoc_TrangThai DEFAULT N'Chờ cấp phát' FOR TrangThai;
ALTER TABLE dbo.HoaDon ADD CONSTRAINT DF_HoaDon_TrangThai DEFAULT N'Chưa thanh toán' FOR TrangThai;
ALTER TABLE dbo.ThongBao ADD CONSTRAINT DF_ThongBao_TrangThai DEFAULT N'Chờ gửi' FOR TrangThai;
GO
