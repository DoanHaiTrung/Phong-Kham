SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF DB_ID(N'PhongKhamm') IS NULL CREATE DATABASE PhongKhamm;
GO
USE PhongKhamm;
GO

IF OBJECT_ID(N'dbo.BenhNhan', N'U') IS NULL
CREATE TABLE dbo.BenhNhan
(
    MaBenhNhan INT IDENTITY(1, 1) PRIMARY KEY,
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
    MaBenhNhan INT NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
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
    SELECT d.MaBenhNhan, N'Cập nhật', d.HoTen, d.NgaySinh, d.GioiTinh, d.SoDienThoai, d.Email,
           d.DiaChi, d.TienSu, d.DiUng, SUSER_SNAME()
    FROM deleted d;
END;
GO
IF OBJECT_ID(N'dbo.LichHen', N'U') IS NULL
CREATE TABLE dbo.LichHen
(
    MaLichHen INT IDENTITY(1, 1) PRIMARY KEY,
    MaBenhNhan INT NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    BacSi NVARCHAR(150) NOT NULL,
    ChuyenKhoa NVARCHAR(150) NULL,
    ThoiGianHen DATETIME2 NOT NULL,
    LyDoKham NVARCHAR(500) NULL,
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chờ xác nhận',
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.LanKham', N'U') IS NULL
CREATE TABLE dbo.LanKham
(
    MaLanKham INT IDENTITY(1, 1) PRIMARY KEY,
    MaBenhNhan INT NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    MaLichHen INT NULL REFERENCES dbo.LichHen(MaLichHen),
    BacSi NVARCHAR(150) NOT NULL,
    NgayKham DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    TrieuChung NVARCHAR(MAX) NULL,
    ChanDoan NVARCHAR(500) NULL,
    Mach INT NULL,
    HuyetAp NVARCHAR(30) NULL,
    NhietDo DECIMAL(4, 1) NULL,
    LoiDan NVARCHAR(MAX) NULL,
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Đang khám',
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.Thuoc', N'U') IS NULL
CREATE TABLE dbo.Thuoc
(
    MaThuoc INT IDENTITY(1, 1) PRIMARY KEY,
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
    MaDonThuoc INT IDENTITY(1, 1) PRIMARY KEY,
    MaLanKham INT NOT NULL REFERENCES dbo.LanKham(MaLanKham),
    MaBenhNhan INT NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    BacSi NVARCHAR(150) NOT NULL,
    ChanDoan NVARCHAR(500) NULL,
    LoiDan NVARCHAR(MAX) NULL,
    NgayKe DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chờ cấp phát',
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.ChiTietDonThuoc', N'U') IS NULL
CREATE TABLE dbo.ChiTietDonThuoc
(
    MaChiTiet INT IDENTITY(1, 1) PRIMARY KEY,
    MaDonThuoc INT NOT NULL REFERENCES dbo.DonThuoc(MaDonThuoc),
    MaThuoc INT NOT NULL REFERENCES dbo.Thuoc(MaThuoc),
    SoLuong INT NOT NULL,
    LieuDung NVARCHAR(300) NOT NULL,
    DuongDung NVARCHAR(100) NOT NULL,
    SoNgayDung INT NOT NULL
);
GO
IF OBJECT_ID(N'dbo.HoaDon', N'U') IS NULL
CREATE TABLE dbo.HoaDon
(
    MaHoaDon INT IDENTITY(1, 1) PRIMARY KEY,
    MaBenhNhan INT NOT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
    MaLanKham INT NULL REFERENCES dbo.LanKham(MaLanKham),
    TienKham DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TienThuoc DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TienDichVu DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TongTien AS (TienKham + TienThuoc + TienDichVu) PERSISTED,
    PhuongThucThanhToan NVARCHAR(50) NULL,
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chưa thanh toán',
    NgayLap DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    DaXoa BIT NOT NULL DEFAULT 0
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
    MaBenhNhan INT NULL REFERENCES dbo.BenhNhan(MaBenhNhan),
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
IF OBJECT_ID(N'dbo.TaiKhoanVaiTro', N'U') IS NULL
CREATE TABLE dbo.TaiKhoanVaiTro
(
    MaTaiKhoan INT NOT NULL REFERENCES dbo.TaiKhoan(MaTaiKhoan),
    MaVaiTro INT NOT NULL REFERENCES dbo.VaiTro(MaVaiTro),
    PRIMARY KEY (MaTaiKhoan, MaVaiTro)
);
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
    TrangThai NVARCHAR(30) NOT NULL DEFAULT N'Chờ gửi',
    NgayTao DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    NgayGui DATETIME2 NULL
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BenhNhan_HoTen' AND object_id = OBJECT_ID(N'dbo.BenhNhan')) CREATE INDEX IX_BenhNhan_HoTen ON dbo.BenhNhan(HoTen);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHen_ThoiGianHen' AND object_id = OBJECT_ID(N'dbo.LichHen')) CREATE INDEX IX_LichHen_ThoiGianHen ON dbo.LichHen(ThoiGianHen, TrangThai);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ThongBao_TrangThai' AND object_id = OBJECT_ID(N'dbo.ThongBao')) CREATE INDEX IX_ThongBao_TrangThai ON dbo.ThongBao(TrangThai, NgayTao);
GO

/*
   Mã nghiệp vụ dạng chuỗi.
   Các khóa INT hiện tại vẫn giữ nguyên để không phá khóa ngoại;
   các mã *Code cho phép nhập chuỗi riêng hoặc tự sinh theo tiền tố.
*/
IF COL_LENGTH(N'dbo.BenhNhan', N'MaBenhNhanCode') IS NULL ALTER TABLE dbo.BenhNhan ADD MaBenhNhanCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.LichHen', N'MaLichHenCode') IS NULL ALTER TABLE dbo.LichHen ADD MaLichHenCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.LanKham', N'MaLanKhamCode') IS NULL ALTER TABLE dbo.LanKham ADD MaLanKhamCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.Thuoc', N'MaThuocCode') IS NULL ALTER TABLE dbo.Thuoc ADD MaThuocCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.DonThuoc', N'MaDonThuocCode') IS NULL ALTER TABLE dbo.DonThuoc ADD MaDonThuocCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.ChiTietDonThuoc', N'MaChiTietCode') IS NULL ALTER TABLE dbo.ChiTietDonThuoc ADD MaChiTietCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.HoaDon', N'MaHoaDonCode') IS NULL ALTER TABLE dbo.HoaDon ADD MaHoaDonCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.AuditLog', N'MaAuditCode') IS NULL ALTER TABLE dbo.AuditLog ADD MaAuditCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.VaiTro', N'MaVaiTroCode') IS NULL ALTER TABLE dbo.VaiTro ADD MaVaiTroCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.TaiKhoan', N'MaTaiKhoanCode') IS NULL ALTER TABLE dbo.TaiKhoan ADD MaTaiKhoanCode NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.ThongBao', N'MaThongBaoCode') IS NULL ALTER TABLE dbo.ThongBao ADD MaThongBaoCode NVARCHAR(30) NULL;
GO

UPDATE dbo.BenhNhan SET MaBenhNhanCode = CONCAT(N'BN', RIGHT(CONCAT(N'000000', MaBenhNhan), 6)) WHERE NULLIF(MaBenhNhanCode, N'') IS NULL;
UPDATE dbo.LichHen SET MaLichHenCode = CONCAT(N'LH', RIGHT(CONCAT(N'000000', MaLichHen), 6)) WHERE NULLIF(MaLichHenCode, N'') IS NULL;
UPDATE dbo.LanKham SET MaLanKhamCode = CONCAT(N'LK', RIGHT(CONCAT(N'000000', MaLanKham), 6)) WHERE NULLIF(MaLanKhamCode, N'') IS NULL;
UPDATE dbo.Thuoc SET MaThuocCode = CONCAT(N'TH', RIGHT(CONCAT(N'000000', MaThuoc), 6)) WHERE NULLIF(MaThuocCode, N'') IS NULL;
UPDATE dbo.DonThuoc SET MaDonThuocCode = CONCAT(N'DT', RIGHT(CONCAT(N'000000', MaDonThuoc), 6)) WHERE NULLIF(MaDonThuocCode, N'') IS NULL;
UPDATE dbo.ChiTietDonThuoc SET MaChiTietCode = CONCAT(N'CT', RIGHT(CONCAT(N'000000', MaChiTiet), 6)) WHERE NULLIF(MaChiTietCode, N'') IS NULL;
UPDATE dbo.HoaDon SET MaHoaDonCode = CONCAT(N'HD', RIGHT(CONCAT(N'000000', MaHoaDon), 6)) WHERE NULLIF(MaHoaDonCode, N'') IS NULL;
UPDATE dbo.AuditLog SET MaAuditCode = CONCAT(N'AL', RIGHT(CONCAT(N'000000', MaAudit), 6)) WHERE NULLIF(MaAuditCode, N'') IS NULL;
UPDATE dbo.VaiTro SET MaVaiTroCode = CONCAT(N'VT', RIGHT(CONCAT(N'000000', MaVaiTro), 6)) WHERE NULLIF(MaVaiTroCode, N'') IS NULL;
UPDATE dbo.TaiKhoan SET MaTaiKhoanCode = CONCAT(N'TK', RIGHT(CONCAT(N'000000', MaTaiKhoan), 6)) WHERE NULLIF(MaTaiKhoanCode, N'') IS NULL;
UPDATE dbo.ThongBao SET MaThongBaoCode = CONCAT(N'TB', RIGHT(CONCAT(N'000000', MaThongBao), 6)) WHERE NULLIF(MaThongBaoCode, N'') IS NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_BenhNhan_MaBenhNhanCode') CREATE UNIQUE INDEX UX_BenhNhan_MaBenhNhanCode ON dbo.BenhNhan(MaBenhNhanCode) WHERE MaBenhNhanCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_LichHen_MaLichHenCode') CREATE UNIQUE INDEX UX_LichHen_MaLichHenCode ON dbo.LichHen(MaLichHenCode) WHERE MaLichHenCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_LanKham_MaLanKhamCode') CREATE UNIQUE INDEX UX_LanKham_MaLanKhamCode ON dbo.LanKham(MaLanKhamCode) WHERE MaLanKhamCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Thuoc_MaThuocCode') CREATE UNIQUE INDEX UX_Thuoc_MaThuocCode ON dbo.Thuoc(MaThuocCode) WHERE MaThuocCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_DonThuoc_MaDonThuocCode') CREATE UNIQUE INDEX UX_DonThuoc_MaDonThuocCode ON dbo.DonThuoc(MaDonThuocCode) WHERE MaDonThuocCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_ChiTietDonThuoc_MaChiTietCode') CREATE UNIQUE INDEX UX_ChiTietDonThuoc_MaChiTietCode ON dbo.ChiTietDonThuoc(MaChiTietCode) WHERE MaChiTietCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_HoaDon_MaHoaDonCode') CREATE UNIQUE INDEX UX_HoaDon_MaHoaDonCode ON dbo.HoaDon(MaHoaDonCode) WHERE MaHoaDonCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_AuditLog_MaAuditCode') CREATE UNIQUE INDEX UX_AuditLog_MaAuditCode ON dbo.AuditLog(MaAuditCode) WHERE MaAuditCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_VaiTro_MaVaiTroCode') CREATE UNIQUE INDEX UX_VaiTro_MaVaiTroCode ON dbo.VaiTro(MaVaiTroCode) WHERE MaVaiTroCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_TaiKhoan_MaTaiKhoanCode') CREATE UNIQUE INDEX UX_TaiKhoan_MaTaiKhoanCode ON dbo.TaiKhoan(MaTaiKhoanCode) WHERE MaTaiKhoanCode IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_ThongBao_MaThongBaoCode') CREATE UNIQUE INDEX UX_ThongBao_MaThongBaoCode ON dbo.ThongBao(MaThongBaoCode) WHERE MaThongBaoCode IS NOT NULL;
GO

CREATE OR ALTER TRIGGER dbo.trg_BenhNhan_TaoMaCode ON dbo.BenhNhan AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE b SET MaBenhNhanCode = CONCAT(N'BN', RIGHT(CONCAT(N'000000', b.MaBenhNhan), 6))
    FROM dbo.BenhNhan b JOIN inserted i ON i.MaBenhNhan = b.MaBenhNhan
    WHERE NULLIF(b.MaBenhNhanCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_LichHen_TaoMaCode ON dbo.LichHen AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE h SET MaLichHenCode = CONCAT(N'LH', RIGHT(CONCAT(N'000000', h.MaLichHen), 6))
    FROM dbo.LichHen h JOIN inserted i ON i.MaLichHen = h.MaLichHen
    WHERE NULLIF(h.MaLichHenCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_LanKham_TaoMaCode ON dbo.LanKham AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE k SET MaLanKhamCode = CONCAT(N'LK', RIGHT(CONCAT(N'000000', k.MaLanKham), 6))
    FROM dbo.LanKham k JOIN inserted i ON i.MaLanKham = k.MaLanKham
    WHERE NULLIF(k.MaLanKhamCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_Thuoc_TaoMaCode ON dbo.Thuoc AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE t SET MaThuocCode = CONCAT(N'TH', RIGHT(CONCAT(N'000000', t.MaThuoc), 6))
    FROM dbo.Thuoc t JOIN inserted i ON i.MaThuoc = t.MaThuoc
    WHERE NULLIF(t.MaThuocCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_DonThuoc_TaoMaCode ON dbo.DonThuoc AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE d SET MaDonThuocCode = CONCAT(N'DT', RIGHT(CONCAT(N'000000', d.MaDonThuoc), 6))
    FROM dbo.DonThuoc d JOIN inserted i ON i.MaDonThuoc = d.MaDonThuoc
    WHERE NULLIF(d.MaDonThuocCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_ChiTietDonThuoc_TaoMaCode ON dbo.ChiTietDonThuoc AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE c SET MaChiTietCode = CONCAT(N'CT', RIGHT(CONCAT(N'000000', c.MaChiTiet), 6))
    FROM dbo.ChiTietDonThuoc c JOIN inserted i ON i.MaChiTiet = c.MaChiTiet
    WHERE NULLIF(c.MaChiTietCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_HoaDon_TaoMaCode ON dbo.HoaDon AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE h SET MaHoaDonCode = CONCAT(N'HD', RIGHT(CONCAT(N'000000', h.MaHoaDon), 6))
    FROM dbo.HoaDon h JOIN inserted i ON i.MaHoaDon = h.MaHoaDon
    WHERE NULLIF(h.MaHoaDonCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_AuditLog_TaoMaCode ON dbo.AuditLog AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE a SET MaAuditCode = CONCAT(N'AL', RIGHT(CONCAT(N'000000', a.MaAudit), 6))
    FROM dbo.AuditLog a JOIN inserted i ON i.MaAudit = a.MaAudit
    WHERE NULLIF(a.MaAuditCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_VaiTro_TaoMaCode ON dbo.VaiTro AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE v SET MaVaiTroCode = CONCAT(N'VT', RIGHT(CONCAT(N'000000', v.MaVaiTro), 6))
    FROM dbo.VaiTro v JOIN inserted i ON i.MaVaiTro = v.MaVaiTro
    WHERE NULLIF(v.MaVaiTroCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_TaiKhoan_TaoMaCode ON dbo.TaiKhoan AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE t
    SET MaTaiKhoanCode = CONCAT(N'TK', RIGHT(CONCAT(N'000000', t.MaTaiKhoan), 6)),
        MaBenhNhan = COALESCE(t.MaBenhNhan, t.MaTaiKhoan),
        Email = COALESCE(NULLIF(t.Email, ''), CONCAT('taikhoan', t.MaTaiKhoan, '@phongkham.local')),
        MaDatLaiMatKhau = COALESCE(NULLIF(t.MaDatLaiMatKhau, ''), 'CHUA_YEU_CAU'),
        HanDatLaiMatKhau = COALESCE(t.HanDatLaiMatKhau, CONVERT(DATETIME2, '2099-12-31'))
    FROM dbo.TaiKhoan t JOIN inserted i ON i.MaTaiKhoan = t.MaTaiKhoan
    WHERE NULLIF(t.MaTaiKhoanCode, N'') IS NULL;
END;
GO
CREATE OR ALTER TRIGGER dbo.trg_ThongBao_TaoMaCode ON dbo.ThongBao AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    UPDATE t SET MaThongBaoCode = CONCAT(N'TB', RIGHT(CONCAT(N'000000', t.MaThongBao), 6))
    FROM dbo.ThongBao t JOIN inserted i ON i.MaThongBao = t.MaThongBao
    WHERE NULLIF(t.MaThongBaoCode, N'') IS NULL;
END;
GO
