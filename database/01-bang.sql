SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
GO

/* Khởi tạo an toàn: tuyệt đối không xóa CSDL đã có dữ liệu. */
IF DB_ID(N'PhongKhamm') IS NULL CREATE DATABASE PhongKhamm;
GO
ALTER DATABASE PhongKhamm SET AUTO_CLOSE OFF;
GO
USE PhongKhamm;
GO
IF OBJECT_ID(N'dbo.Seq_BenhNhan', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_BenhNhan AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_LichHen', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_LichHen AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_LanKham', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_LanKham AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_Thuoc', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_Thuoc AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_DonThuoc', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_DonThuoc AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_ChiTietDonThuoc', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_ChiTietDonThuoc AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_CanLamSang', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_CanLamSang AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_DichVu', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_DichVu AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_HoaDonChiTiet', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_HoaDonChiTiet AS INT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_KhoGiaoDich', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_KhoGiaoDich AS BIGINT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_LichHenNhac', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_LichHenNhac AS BIGINT START WITH 1 INCREMENT BY 1;
IF OBJECT_ID(N'dbo.Seq_HoaDon', N'SO') IS NULL CREATE SEQUENCE dbo.Seq_HoaDon AS INT START WITH 1 INCREMENT BY 1;
GO

IF OBJECT_ID(N'dbo.BenhNhan', N'U') IS NULL
CREATE TABLE dbo.BenhNhan
(
    MaBenhNhan NVARCHAR(30) NOT NULL PRIMARY KEY DEFAULT (CONCAT(N'BN', RIGHT(CONCAT(N'000000', NEXT VALUE FOR dbo.Seq_BenhNhan), 6))),
    MaTaiKhoan NVARCHAR(20) NULL,
    HoTen NVARCHAR(150) NOT NULL,
    NgaySinh DATE NULL,
    GioiTinh NVARCHAR(20) NULL,
    SoDienThoai VARCHAR(20) NULL,
    Email VARCHAR(150) NULL,
    DiaChi NVARCHAR(300) NULL,
    TienSu NVARCHAR(1000) NULL,
    DiUng NVARCHAR(1000) NULL,
    Cccd VARCHAR(20) NULL,
    LienHeKhanCapHoTen NVARCHAR(150) NULL,
    LienHeKhanCapSoDienThoai VARCHAR(20) NULL,
    DiUngMucDo NVARCHAR(30) NULL,
    NgayTao DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.BenhNhan') AND name = N'IX_BenhNhan_ActivePage')
    CREATE NONCLUSTERED INDEX IX_BenhNhan_ActivePage
        ON dbo.BenhNhan(MaBenhNhan)
        INCLUDE (HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng)
        WHERE DaXoa = 0;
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
    Cccd VARCHAR(20) NULL,
    LienHeKhanCapHoTen NVARCHAR(150) NULL,
    LienHeKhanCapSoDienThoai VARCHAR(20) NULL,
    DiUngMucDo NVARCHAR(30) NULL,
    NguoiThayDoi NVARCHAR(150) NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
IF COL_LENGTH(N'dbo.BenhNhan', N'Cccd') IS NULL ALTER TABLE dbo.BenhNhan ADD Cccd VARCHAR(20) NULL;
IF COL_LENGTH(N'dbo.BenhNhan', N'LienHeKhanCapHoTen') IS NULL ALTER TABLE dbo.BenhNhan ADD LienHeKhanCapHoTen NVARCHAR(150) NULL;
IF COL_LENGTH(N'dbo.BenhNhan', N'LienHeKhanCapSoDienThoai') IS NULL ALTER TABLE dbo.BenhNhan ADD LienHeKhanCapSoDienThoai VARCHAR(20) NULL;
IF COL_LENGTH(N'dbo.BenhNhan', N'DiUngMucDo') IS NULL ALTER TABLE dbo.BenhNhan ADD DiUngMucDo NVARCHAR(30) NULL;
IF COL_LENGTH(N'dbo.BenhNhanLichSu', N'Cccd') IS NULL ALTER TABLE dbo.BenhNhanLichSu ADD Cccd VARCHAR(20) NULL;
IF COL_LENGTH(N'dbo.BenhNhanLichSu', N'LienHeKhanCapHoTen') IS NULL ALTER TABLE dbo.BenhNhanLichSu ADD LienHeKhanCapHoTen NVARCHAR(150) NULL;
IF COL_LENGTH(N'dbo.BenhNhanLichSu', N'LienHeKhanCapSoDienThoai') IS NULL ALTER TABLE dbo.BenhNhanLichSu ADD LienHeKhanCapSoDienThoai VARCHAR(20) NULL;
IF COL_LENGTH(N'dbo.BenhNhanLichSu', N'DiUngMucDo') IS NULL ALTER TABLE dbo.BenhNhanLichSu ADD DiUngMucDo NVARCHAR(30) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.BenhNhan') AND name=N'UX_BenhNhan_Cccd')
    CREATE UNIQUE INDEX UX_BenhNhan_Cccd ON dbo.BenhNhan(Cccd) WHERE Cccd IS NOT NULL AND DaXoa=0;
GO
/* Tách batch sau khi bổ sung cột để trigger được compile theo schema mới. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.BenhNhanLichSu') AND name = N'IX_BenhNhanLichSu_BenhNhan_ThoiGian')
    CREATE NONCLUSTERED INDEX IX_BenhNhanLichSu_BenhNhan_ThoiGian
        ON dbo.BenhNhanLichSu(MaBenhNhan, ThoiGian DESC, MaLichSu DESC)
        INCLUDE (HanhDong, HoTen, NguoiThayDoi);
GO
CREATE OR ALTER TRIGGER dbo.trg_BenhNhan_LuuLichSu
ON dbo.BenhNhan
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.BenhNhanLichSu
        (MaBenhNhan, HanhDong, HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng,
         Cccd, LienHeKhanCapHoTen, LienHeKhanCapSoDienThoai, DiUngMucDo, NguoiThayDoi)
    SELECT d.MaBenhNhan, N'Cập nhật', d.HoTen, d.NgaySinh, d.GioiTinh, d.SoDienThoai, d.Email,
           d.DiaChi, d.TienSu, d.DiUng, d.Cccd, d.LienHeKhanCapHoTen,
           d.LienHeKhanCapSoDienThoai, d.DiUngMucDo, SUSER_SNAME()
    FROM deleted d
    INNER JOIN inserted i ON i.MaBenhNhan = d.MaBenhNhan
    WHERE EXISTS
    (
        SELECT i.HoTen, i.NgaySinh, i.GioiTinh, i.SoDienThoai, i.Email, i.DiaChi, i.TienSu, i.DiUng,
               i.Cccd, i.LienHeKhanCapHoTen, i.LienHeKhanCapSoDienThoai, i.DiUngMucDo
        EXCEPT
        SELECT d.HoTen, d.NgaySinh, d.GioiTinh, d.SoDienThoai, d.Email, d.DiaChi, d.TienSu, d.DiUng,
               d.Cccd, d.LienHeKhanCapHoTen, d.LienHeKhanCapSoDienThoai, d.DiUngMucDo
    );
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
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chờ xác nhận',
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF OBJECT_ID(N'dbo.LichHenTuChoi', N'U') IS NULL
CREATE TABLE dbo.LichHenTuChoi
(
    MaTuChoi BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    MaLichHen NVARCHAR(30) NOT NULL REFERENCES dbo.LichHen(MaLichHen),
    BacSi NVARCHAR(150) NOT NULL,
    LyDo NVARCHAR(500) NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UX_LichHenTuChoi_MaLichHen_BacSi UNIQUE (MaLichHen,BacSi)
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
    NhipTho INT NULL,
    ChieuCaoCm DECIMAL(5, 2) NULL,
    CanNangKg DECIMAL(5, 2) NULL,
    MaICD10 NVARCHAR(10) NULL,
    LoiDan NVARCHAR(MAX) NULL,
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Đang khám',
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF COL_LENGTH(N'dbo.LanKham', N'NhipTho') IS NULL ALTER TABLE dbo.LanKham ADD NhipTho INT NULL;
IF COL_LENGTH(N'dbo.LanKham', N'ChieuCaoCm') IS NULL ALTER TABLE dbo.LanKham ADD ChieuCaoCm DECIMAL(5,2) NULL;
IF COL_LENGTH(N'dbo.LanKham', N'CanNangKg') IS NULL ALTER TABLE dbo.LanKham ADD CanNangKg DECIMAL(5,2) NULL;
IF COL_LENGTH(N'dbo.LanKham', N'MaICD10') IS NULL ALTER TABLE dbo.LanKham ADD MaICD10 NVARCHAR(10) NULL;
GO
/* Một lịch hẹn chỉ sinh tối đa một lượt khám đang hoạt động. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.LanKham') AND name = N'UX_LanKham_MaLichHen_DangHoatDong')
AND NOT EXISTS (SELECT 1 FROM dbo.LanKham WHERE MaLichHen IS NOT NULL AND DaXoa=0 GROUP BY MaLichHen HAVING COUNT_BIG(*)>1)
    CREATE UNIQUE INDEX UX_LanKham_MaLichHen_DangHoatDong
        ON dbo.LanKham(MaLichHen)
        WHERE MaLichHen IS NOT NULL AND DaXoa = 0;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.LanKham') AND name = N'IX_LanKham_BenhNhan_NgayKham')
    CREATE INDEX IX_LanKham_BenhNhan_NgayKham
        ON dbo.LanKham(MaBenhNhan, NgayKham DESC)
        INCLUDE (BacSi, ChanDoan, TrangThai)
        WHERE DaXoa = 0;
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
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chờ cấp phát',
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
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chờ thực hiện',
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
    TrangThai NVARCHAR(40) NOT NULL DEFAULT N'Chưa thanh toán',
    NgayLap DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    NgayThanhToan DATETIME2 NULL,
    DaXoa BIT NOT NULL DEFAULT 0
);
GO
IF COL_LENGTH(N'dbo.HoaDon', N'NgayThanhToan') IS NULL
    ALTER TABLE dbo.HoaDon ADD NgayThanhToan DATETIME2 NULL;
GO
IF OBJECT_ID(N'dbo.HoaDonVnPayGiaoDich', N'U') IS NULL
CREATE TABLE dbo.HoaDonVnPayGiaoDich
(
    MaGiaoDich BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    MaHoaDon NVARCHAR(30) NOT NULL REFERENCES dbo.HoaDon(MaHoaDon),
    MaThamChieu NVARCHAR(100) NOT NULL,
    SoTien DECIMAL(18,2) NOT NULL,
    TrangThai NVARCHAR(20) NOT NULL DEFAULT N'PENDING',
    MaGiaoDichVnpay NVARCHAR(50) NULL,
    MaPhanHoi NVARCHAR(10) NULL,
    NgayTaoUtc DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    NgayHetHanUtc DATETIME2 NOT NULL,
    NgayHoanTatUtc DATETIME2 NULL,
    CONSTRAINT UQ_HoaDonVnPayGiaoDich_MaThamChieu UNIQUE(MaThamChieu),
    CONSTRAINT CK_HoaDonVnPayGiaoDich_TrangThai CHECK(TrangThai IN(N'PENDING',N'PAID',N'FAILED',N'EXPIRED')),
    CONSTRAINT CK_HoaDonVnPayGiaoDich_SoTien CHECK(SoTien>0)
);
GO
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.HoaDonVnPayGiaoDich') AND name=N'IX_HoaDonVnPayGiaoDich_MaHoaDon_TrangThai')
    CREATE INDEX IX_HoaDonVnPayGiaoDich_MaHoaDon_TrangThai
        ON dbo.HoaDonVnPayGiaoDich(MaHoaDon,TrangThai,NgayHetHanUtc);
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
    GiaTriCu NVARCHAR(MAX) NULL,
    GiaTriMoi NVARCHAR(MAX) NULL,
    DiaChiIP VARCHAR(45) NULL,
    ThietBi NVARCHAR(512) NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
IF COL_LENGTH(N'dbo.AuditLog', N'GiaTriCu') IS NULL ALTER TABLE dbo.AuditLog ADD GiaTriCu NVARCHAR(MAX) NULL;
IF COL_LENGTH(N'dbo.AuditLog', N'GiaTriMoi') IS NULL ALTER TABLE dbo.AuditLog ADD GiaTriMoi NVARCHAR(MAX) NULL;
IF COL_LENGTH(N'dbo.AuditLog', N'DiaChiIP') IS NULL ALTER TABLE dbo.AuditLog ADD DiaChiIP VARCHAR(45) NULL;
IF COL_LENGTH(N'dbo.AuditLog', N'ThietBi') IS NULL ALTER TABLE dbo.AuditLog ADD ThietBi NVARCHAR(512) NULL;
GO
IF NOT EXISTS
(
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.AuditLog')
      AND name = N'IX_AuditLog_ThoiGian_MaAudit'
)
    CREATE INDEX IX_AuditLog_ThoiGian_MaAudit
        ON dbo.AuditLog(ThoiGian DESC, MaAudit DESC)
        INCLUDE (NguoiThucHien, HanhDong, DoiTuong, MaBanGhi);
GO
IF OBJECT_ID(N'dbo.VaiTro', N'U') IS NULL
CREATE TABLE dbo.VaiTro
(
    MaVaiTro NVARCHAR(20) NOT NULL PRIMARY KEY,
    TenVaiTro NVARCHAR(50) NOT NULL UNIQUE,
    MoTa NVARCHAR(250) NULL
);
GO
IF OBJECT_ID(N'dbo.TaiKhoan', N'U') IS NULL
CREATE TABLE dbo.TaiKhoan
(
    MaTaiKhoan NVARCHAR(20) NOT NULL PRIMARY KEY,
    TenDangNhap VARCHAR(50) NULL,
    MatKhau VARCHAR(255) NOT NULL,
    MaVaiTro NVARCHAR(20) NOT NULL REFERENCES dbo.VaiTro(MaVaiTro),
    HoTen NVARCHAR(150) NOT NULL,
    Email VARCHAR(150) NULL,
    SoDienThoai VARCHAR(20) NULL,
    MaDatLaiMatKhau VARCHAR(120) NULL,
    HanDatLaiMatKhau DATETIME2 NULL,
    SoLanSaiDatLaiMatKhau INT NOT NULL CONSTRAINT DF_TaiKhoan_SoLanSaiDatLaiMatKhau DEFAULT 0,
    DangHoatDong BIT NOT NULL DEFAULT 1,
    NgayTao DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
IF COL_LENGTH(N'dbo.TaiKhoan', N'AvatarDataUrl') IS NULL
    ALTER TABLE dbo.TaiKhoan ADD AvatarDataUrl NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH(N'dbo.TaiKhoan', N'SoLanSaiDatLaiMatKhau') IS NULL
    ALTER TABLE dbo.TaiKhoan ADD SoLanSaiDatLaiMatKhau INT NOT NULL CONSTRAINT DF_TaiKhoan_SoLanSaiDatLaiMatKhau DEFAULT 0;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_TaiKhoan_TenDangNhap' AND object_id = OBJECT_ID(N'dbo.TaiKhoan')) CREATE UNIQUE INDEX UX_TaiKhoan_TenDangNhap ON dbo.TaiKhoan(TenDangNhap) WHERE TenDangNhap IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_TaiKhoan_Email' AND object_id = OBJECT_ID(N'dbo.TaiKhoan')) CREATE UNIQUE INDEX UX_TaiKhoan_Email ON dbo.TaiKhoan(Email) WHERE Email IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_TaiKhoan_SoDienThoai' AND object_id = OBJECT_ID(N'dbo.TaiKhoan')) CREATE UNIQUE INDEX UX_TaiKhoan_SoDienThoai ON dbo.TaiKhoan(SoDienThoai) WHERE SoDienThoai IS NOT NULL;
GO
/* Hồ sơ bệnh nhân là hồ sơ mở rộng của tài khoản; liên kết 1-1, không để mã BN trên tài khoản. */
IF COL_LENGTH(N'dbo.BenhNhan', N'MaTaiKhoan') IS NULL
    ALTER TABLE dbo.BenhNhan ADD MaTaiKhoan NVARCHAR(20) NULL;
GO

/* Nâng cấp CSDL cũ: chuyển liên kết trước khi xóa FK nullable khỏi bảng tài khoản. */
IF COL_LENGTH(N'dbo.TaiKhoan', N'MaBenhNhan') IS NOT NULL
BEGIN
    EXEC sys.sp_executesql N'
        UPDATE b SET MaTaiKhoan = t.MaTaiKhoan
        FROM dbo.BenhNhan b
        JOIN dbo.TaiKhoan t ON t.MaBenhNhan = b.MaBenhNhan
        WHERE b.MaTaiKhoan IS NULL;';

    IF EXISTS
    (
        SELECT MaTaiKhoan FROM dbo.BenhNhan
        WHERE MaTaiKhoan IS NOT NULL
        GROUP BY MaTaiKhoan HAVING COUNT_BIG(*) > 1
    )
        THROW 51020, N'Một tài khoản đang liên kết với nhiều hồ sơ bệnh nhân; cần xử lý trùng trước khi nâng cấp.', 1;

    DECLARE @DropTaiKhoanPatientForeignKeys NVARCHAR(MAX) = N'';
    SELECT @DropTaiKhoanPatientForeignKeys += N'ALTER TABLE dbo.TaiKhoan DROP CONSTRAINT ' + QUOTENAME(fk.name) + N';'
    FROM sys.foreign_keys fk
    JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
    JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
    WHERE fk.parent_object_id = OBJECT_ID(N'dbo.TaiKhoan') AND c.name = N'MaBenhNhan';
    IF @DropTaiKhoanPatientForeignKeys <> N'' EXEC sys.sp_executesql @DropTaiKhoanPatientForeignKeys;

    DECLARE @DropTaiKhoanPatientIndexes NVARCHAR(MAX) = N'';
    SELECT @DropTaiKhoanPatientIndexes += N'DROP INDEX ' + QUOTENAME(i.name) + N' ON dbo.TaiKhoan;'
    FROM sys.indexes i
    WHERE i.object_id = OBJECT_ID(N'dbo.TaiKhoan') AND i.name IS NOT NULL
      AND EXISTS
      (
          SELECT 1 FROM sys.index_columns ic
          JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
          WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND c.name = N'MaBenhNhan'
      );
    IF @DropTaiKhoanPatientIndexes <> N'' EXEC sys.sp_executesql @DropTaiKhoanPatientIndexes;
    EXEC sys.sp_executesql N'ALTER TABLE dbo.TaiKhoan DROP COLUMN MaBenhNhan;';
END;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_BenhNhan_TaiKhoan')
    ALTER TABLE dbo.BenhNhan ADD CONSTRAINT FK_BenhNhan_TaiKhoan FOREIGN KEY (MaTaiKhoan) REFERENCES dbo.TaiKhoan(MaTaiKhoan);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_BenhNhan_MaTaiKhoan' AND object_id = OBJECT_ID(N'dbo.BenhNhan'))
    CREATE UNIQUE INDEX UX_BenhNhan_MaTaiKhoan ON dbo.BenhNhan(MaTaiKhoan) WHERE MaTaiKhoan IS NOT NULL;
GO
/* Hồ sơ nhân viên dùng chung cho bác sĩ, dược sĩ, lễ tân và quản trị viên. */
IF OBJECT_ID(N'dbo.NhanVien', N'U') IS NULL
CREATE TABLE dbo.NhanVien
(
    MaNhanVien NVARCHAR(20) NOT NULL PRIMARY KEY,
    MaTaiKhoan NVARCHAR(20) NOT NULL UNIQUE REFERENCES dbo.TaiKhoan(MaTaiKhoan),
    ChucDanh NVARCHAR(80) NOT NULL,
    BoPhan NVARCHAR(120) NULL,
    NgayVaoLam DATE NULL,
    DangLamViec BIT NOT NULL DEFAULT 1
);
GO
IF OBJECT_ID(N'dbo.ChuyenKhoa', N'U') IS NULL
CREATE TABLE dbo.ChuyenKhoa
(
    MaChuyenKhoa INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    TenChuyenKhoa NVARCHAR(150) NOT NULL UNIQUE,
    DangHoatDong BIT NOT NULL CONSTRAINT DF_ChuyenKhoa_DangHoatDong DEFAULT 1
);
GO
IF OBJECT_ID(N'dbo.BacSiChuyenKhoa', N'U') IS NULL
CREATE TABLE dbo.BacSiChuyenKhoa
(
    MaTaiKhoan NVARCHAR(20) NOT NULL REFERENCES dbo.TaiKhoan(MaTaiKhoan),
    MaChuyenKhoa INT NOT NULL REFERENCES dbo.ChuyenKhoa(MaChuyenKhoa),
    HoSo NVARCHAR(1000) NULL,
    CONSTRAINT PK_BacSiChuyenKhoa PRIMARY KEY(MaTaiKhoan,MaChuyenKhoa)
);
GO
IF OBJECT_ID(N'dbo.BacSiLichLamViec', N'U') IS NULL
CREATE TABLE dbo.BacSiLichLamViec
(
    MaTaiKhoan NVARCHAR(20) NOT NULL REFERENCES dbo.TaiKhoan(MaTaiKhoan),
    NgayTrongTuan TINYINT NOT NULL,
    GioBatDau TIME(0) NOT NULL,
    GioKetThuc TIME(0) NOT NULL,
    DangHoatDong BIT NOT NULL CONSTRAINT DF_BacSiLichLamViec_DangHoatDong DEFAULT 1,
    CONSTRAINT PK_BacSiLichLamViec PRIMARY KEY(MaTaiKhoan,NgayTrongTuan),
    CONSTRAINT CK_BacSiLichLamViec_Ngay CHECK(NgayTrongTuan BETWEEN 0 AND 6),
    CONSTRAINT CK_BacSiLichLamViec_Gio CHECK(GioBatDau<GioKetThuc)
);
GO
IF OBJECT_ID(N'dbo.TaiKhoanQuyen', N'U') IS NULL
CREATE TABLE dbo.TaiKhoanQuyen
(
    MaTaiKhoan NVARCHAR(20) NOT NULL REFERENCES dbo.TaiKhoan(MaTaiKhoan),
    MaChucNang NVARCHAR(50) NOT NULL,
    DuocXem BIT NOT NULL DEFAULT 0,
    DuocThem BIT NOT NULL DEFAULT 0,
    DuocSua BIT NOT NULL DEFAULT 0,
    DuocXoa BIT NOT NULL DEFAULT 0,
    NgayCapNhat DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_TaiKhoanQuyen PRIMARY KEY (MaTaiKhoan, MaChucNang)
);
GO
/* Quyền chuẩn gán theo vai trò; TaiKhoanQuyen chỉ lưu các ngoại lệ cá nhân. */
IF OBJECT_ID(N'dbo.VaiTroQuyen', N'U') IS NULL
CREATE TABLE dbo.VaiTroQuyen
(
    MaVaiTro NVARCHAR(20) NOT NULL REFERENCES dbo.VaiTro(MaVaiTro),
    MaChucNang NVARCHAR(50) NOT NULL,
    DuocXem BIT NOT NULL DEFAULT 0,
    DuocThem BIT NOT NULL DEFAULT 0,
    DuocSua BIT NOT NULL DEFAULT 0,
    DuocXoa BIT NOT NULL DEFAULT 0,
    NgayCapNhat DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_VaiTroQuyen PRIMARY KEY (MaVaiTro, MaChucNang)
);
GO
IF OBJECT_ID(N'dbo.ThongBao', N'U') IS NULL
CREATE TABLE dbo.ThongBao
(
    MaThongBao BIGINT IDENTITY(1, 1) PRIMARY KEY,
    MaTaiKhoan NVARCHAR(20) NULL REFERENCES dbo.TaiKhoan(MaTaiKhoan),
    MaLichHen NVARCHAR(30) NULL,
    Kenh NVARCHAR(20) NOT NULL,
    DiaChiNhan NVARCHAR(150) NOT NULL,
    TieuDe NVARCHAR(250) NOT NULL,
    NoiDung NVARCHAR(2000) NOT NULL,
    TrangThai NVARCHAR(30) NOT NULL DEFAULT N'Chờ gửi',
    SoLanThu INT NOT NULL DEFAULT 0,
    NgayTao DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    NgayGui DATETIME2 NULL,
    DangGuiLuc DATETIME2 NULL
);
GO
IF COL_LENGTH(N'dbo.ThongBao', N'SoLanThu') IS NULL ALTER TABLE dbo.ThongBao ADD SoLanThu INT NOT NULL CONSTRAINT DF_ThongBao_SoLanThu DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.ThongBao', N'MaLichHen') IS NULL ALTER TABLE dbo.ThongBao ADD MaLichHen NVARCHAR(30) NULL;
GO
IF COL_LENGTH(N'dbo.ThongBao', N'DangGuiLuc') IS NULL ALTER TABLE dbo.ThongBao ADD DangGuiLuc DATETIME2 NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BenhNhan_HoTen' AND object_id = OBJECT_ID(N'dbo.BenhNhan')) CREATE INDEX IX_BenhNhan_HoTen ON dbo.BenhNhan(HoTen);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHen_ThoiGianHen' AND object_id = OBJECT_ID(N'dbo.LichHen')) CREATE INDEX IX_LichHen_ThoiGianHen ON dbo.LichHen(ThoiGianHen, TrangThai);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHen_BacSi_ThoiGianHen' AND object_id = OBJECT_ID(N'dbo.LichHen')) CREATE INDEX IX_LichHen_BacSi_ThoiGianHen ON dbo.LichHen(BacSi, ThoiGianHen) INCLUDE (TrangThai, DaXoa, MaBenhNhan);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LanKham_BenhNhan_NgayKham' AND object_id = OBJECT_ID(N'dbo.LanKham')) CREATE INDEX IX_LanKham_BenhNhan_NgayKham ON dbo.LanKham(MaBenhNhan, NgayKham DESC) INCLUDE (DaXoa, BacSi, ChanDoan);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HoaDon_NgayLap' AND object_id = OBJECT_ID(N'dbo.HoaDon')) CREATE INDEX IX_HoaDon_NgayLap ON dbo.HoaDon(NgayLap) INCLUDE (DaXoa, MaLanKham, TongTien);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHen_Active_ThoiGianHen' AND object_id = OBJECT_ID(N'dbo.LichHen')) CREATE INDEX IX_LichHen_Active_ThoiGianHen ON dbo.LichHen(ThoiGianHen, MaLichHen) INCLUDE (MaBenhNhan, BacSi, ChuyenKhoa, TrangThai) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHen_Active_BenhNhan_ThoiGian' AND object_id = OBJECT_ID(N'dbo.LichHen')) CREATE INDEX IX_LichHen_Active_BenhNhan_ThoiGian ON dbo.LichHen(MaBenhNhan, ThoiGianHen, MaLichHen) INCLUDE (BacSi, ChuyenKhoa, TrangThai) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LanKham_Active_NgayKham' AND object_id = OBJECT_ID(N'dbo.LanKham')) CREATE INDEX IX_LanKham_Active_NgayKham ON dbo.LanKham(NgayKham DESC, MaLanKham DESC) INCLUDE (MaBenhNhan, BacSi, ChanDoan, TrangThai) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LanKham_Active_BacSi_NgayKham' AND object_id = OBJECT_ID(N'dbo.LanKham')) CREATE INDEX IX_LanKham_Active_BacSi_NgayKham ON dbo.LanKham(BacSi, NgayKham DESC, MaLanKham DESC) INCLUDE (MaBenhNhan, ChanDoan, TrangThai) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CanLamSang_Active_BenhNhan_NgayChiDinh' AND object_id = OBJECT_ID(N'dbo.CanLamSang')) CREATE INDEX IX_CanLamSang_Active_BenhNhan_NgayChiDinh ON dbo.CanLamSang(MaBenhNhan, NgayChiDinh DESC, MaCanLamSang DESC) INCLUDE (MaLanKham, LoaiXetNghiem, TrangThai) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DonThuoc_Active_NgayKe' AND object_id = OBJECT_ID(N'dbo.DonThuoc')) CREATE INDEX IX_DonThuoc_Active_NgayKe ON dbo.DonThuoc(NgayKe DESC, MaDonThuoc DESC) INCLUDE (MaBenhNhan, MaLanKham, BacSi, ChanDoan, LoiDan, TrangThai) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DonThuoc_Active_BenhNhan_NgayKe' AND object_id = OBJECT_ID(N'dbo.DonThuoc')) CREATE INDEX IX_DonThuoc_Active_BenhNhan_NgayKe ON dbo.DonThuoc(MaBenhNhan, NgayKe DESC, MaDonThuoc DESC) INCLUDE (MaLanKham, BacSi, ChanDoan, TrangThai) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DonThuoc_Active_BacSi_NgayKe' AND object_id = OBJECT_ID(N'dbo.DonThuoc')) CREATE INDEX IX_DonThuoc_Active_BacSi_NgayKe ON dbo.DonThuoc(BacSi, NgayKe DESC, MaDonThuoc DESC) INCLUDE (MaBenhNhan, MaLanKham, ChanDoan, LoiDan, TrangThai) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HoaDon_Active_MaLanKham' AND object_id = OBJECT_ID(N'dbo.HoaDon')) CREATE INDEX IX_HoaDon_Active_MaLanKham ON dbo.HoaDon(MaLanKham, TrangThai) INCLUDE (MaHoaDon) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HoaDon_Active_NgayLap' AND object_id = OBJECT_ID(N'dbo.HoaDon')) CREATE INDEX IX_HoaDon_Active_NgayLap ON dbo.HoaDon(NgayLap DESC, MaHoaDon DESC) INCLUDE (MaBenhNhan, MaLanKham, TongTien, TrangThai, TienKham, TienThuoc, TienDichVu, PhuongThucThanhToan) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HoaDon_Active_BenhNhan_NgayLap' AND object_id = OBJECT_ID(N'dbo.HoaDon')) CREATE INDEX IX_HoaDon_Active_BenhNhan_NgayLap ON dbo.HoaDon(MaBenhNhan, NgayLap DESC, MaHoaDon DESC) INCLUDE (MaLanKham, TongTien, TrangThai, TienKham, TienThuoc, TienDichVu, PhuongThucThanhToan) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HoaDon_Active_TrangThai_NgayLap' AND object_id = OBJECT_ID(N'dbo.HoaDon')) CREATE INDEX IX_HoaDon_Active_TrangThai_NgayLap ON dbo.HoaDon(TrangThai, NgayLap DESC, MaHoaDon DESC) INCLUDE (MaBenhNhan, MaLanKham, TongTien, TienKham, TienThuoc, TienDichVu, PhuongThucThanhToan) WHERE DaXoa = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HoaDon_Paid_NgayLap' AND object_id = OBJECT_ID(N'dbo.HoaDon')) CREATE INDEX IX_HoaDon_Paid_NgayLap ON dbo.HoaDon(NgayLap, MaLanKham) INCLUDE (TienKham, TienThuoc, TienDichVu, TongTien) WHERE DaXoa = 0 AND TrangThai = N'Đã thanh toán';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.HoaDon') AND name = N'IX_HoaDon_Active_NgayThanhToan')
    CREATE INDEX IX_HoaDon_Active_NgayThanhToan
        ON dbo.HoaDon(NgayThanhToan) INCLUDE (MaLanKham, TongTien, TienKham, TienThuoc, TienDichVu)
        WHERE DaXoa = 0 AND TrangThai = N'Đã thanh toán';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Thuoc_TenThuoc' AND object_id = OBJECT_ID(N'dbo.Thuoc')) CREATE INDEX IX_Thuoc_TenThuoc ON dbo.Thuoc(TenThuoc) INCLUDE (SoLuongTon, DonGia, DangHoatDong);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ThongBao_TrangThai' AND object_id = OBJECT_ID(N'dbo.ThongBao')) CREATE INDEX IX_ThongBao_TrangThai ON dbo.ThongBao(TrangThai, NgayTao);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CanLamSang_MaLanKham' AND object_id = OBJECT_ID(N'dbo.CanLamSang')) CREATE INDEX IX_CanLamSang_MaLanKham ON dbo.CanLamSang(MaLanKham, TrangThai);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HoaDonChiTiet_MaHoaDon' AND object_id = OBJECT_ID(N'dbo.HoaDonChiTiet')) CREATE INDEX IX_HoaDonChiTiet_MaHoaDon ON dbo.HoaDonChiTiet(MaHoaDon);
/* Keep prescription-line lookups indexed even when this schema is applied to a populated database. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ChiTietDonThuoc_MaDonThuoc' AND object_id = OBJECT_ID(N'dbo.ChiTietDonThuoc'))
    CREATE INDEX IX_ChiTietDonThuoc_MaDonThuoc ON dbo.ChiTietDonThuoc(MaDonThuoc) INCLUDE (MaThuoc, SoLuong);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_KhoGiaoDich_MaThuoc' AND object_id = OBJECT_ID(N'dbo.KhoGiaoDich')) CREATE INDEX IX_KhoGiaoDich_MaThuoc ON dbo.KhoGiaoDich(MaThuoc, ThoiGian);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHenNhac_TrangThai' AND object_id = OBJECT_ID(N'dbo.LichHenNhac')) CREATE INDEX IX_LichHenNhac_TrangThai ON dbo.LichHenNhac(TrangThai, ThoiGianDuKien);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LichHenNhac_ChoGui' AND object_id = OBJECT_ID(N'dbo.LichHenNhac'))
    CREATE INDEX IX_LichHenNhac_ChoGui ON dbo.LichHenNhac(ThoiGianDuKien, MaNhac)
        INCLUDE (MaLichHen, Kenh, DiaChiNhan, NoiDung) WHERE TrangThai = N'CHO_GUI';
GO

/* Inventory lots, configurable consultation fees, and auditable invoice settlement. */
IF OBJECT_ID(N'dbo.ThuocLo', N'U') IS NULL
CREATE TABLE dbo.ThuocLo
(
    MaLo BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    MaThuoc NVARCHAR(30) NOT NULL REFERENCES dbo.Thuoc(MaThuoc),
    SoLo NVARCHAR(60) NOT NULL,
    HanSuDung DATE NULL,
    SoLuongTon INT NOT NULL CONSTRAINT DF_ThuocLo_SoLuongTon DEFAULT 0,
    DonGiaNhap DECIMAL(18,2) NOT NULL CONSTRAINT DF_ThuocLo_DonGiaNhap DEFAULT 0,
    NgayNhap DATETIME2 NOT NULL CONSTRAINT DF_ThuocLo_NgayNhap DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_ThuocLo_SoLuongTon CHECK (SoLuongTon >= 0),
    CONSTRAINT CK_ThuocLo_DonGiaNhap CHECK (DonGiaNhap >= 0)
);
GO
IF COL_LENGTH(N'dbo.KhoGiaoDich', N'MaLo') IS NULL
    ALTER TABLE dbo.KhoGiaoDich ADD MaLo BIGINT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name=N'FK_KhoGiaoDich_ThuocLo')
    ALTER TABLE dbo.KhoGiaoDich ADD CONSTRAINT FK_KhoGiaoDich_ThuocLo FOREIGN KEY(MaLo) REFERENCES dbo.ThuocLo(MaLo);
GO
IF NOT EXISTS (SELECT 1 FROM dbo.ThuocLo)
BEGIN
    INSERT dbo.ThuocLo(MaThuoc,SoLo,HanSuDung,SoLuongTon,DonGiaNhap)
    SELECT MaThuoc,CONCAT(N'LEGACY-',MaThuoc),HanSuDung,SoLuongTon,0
    FROM dbo.Thuoc WHERE SoLuongTon>0;
END;
GO
INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien)
SELECT l.MaThuoc,l.MaLo,N'NHAP',l.SoLuongTon,0,l.SoLuongTon,N'Ghi nhận tồn hiện có khi chuyển sang quản lý theo lô',N'System migration'
FROM dbo.ThuocLo l
WHERE l.SoLo LIKE N'LEGACY-%' AND l.SoLuongTon>0
  AND NOT EXISTS(SELECT 1 FROM dbo.KhoGiaoDich g WHERE g.MaLo=l.MaLo AND g.LoaiGiaoDich=N'NHAP');
GO
IF OBJECT_ID(N'dbo.BangGiaKham', N'U') IS NULL
CREATE TABLE dbo.BangGiaKham
(
    MaBangGia INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    BacSi NVARCHAR(150) NULL,
    ChuyenKhoa NVARCHAR(150) NULL,
    DonGia DECIMAL(18,2) NOT NULL,
    DangApDung BIT NOT NULL CONSTRAINT DF_BangGiaKham_DangApDung DEFAULT 1,
    CONSTRAINT CK_BangGiaKham_DonGia CHECK (DonGia>=0),
    CONSTRAINT CK_BangGiaKham_PhamVi CHECK (BacSi IS NOT NULL OR ChuyenKhoa IS NOT NULL)
);
GO
IF OBJECT_ID(N'dbo.LanKhamDichVu', N'U') IS NULL
CREATE TABLE dbo.LanKhamDichVu
(
    MaLanKhamDichVu BIGINT IDENTITY(1,1) PRIMARY KEY,
    MaLanKham NVARCHAR(30) NOT NULL REFERENCES dbo.LanKham(MaLanKham),
    MaDichVu NVARCHAR(30) NOT NULL REFERENCES dbo.DichVu(MaDichVu),
    SoLuong INT NOT NULL DEFAULT 1,
    DonGia DECIMAL(18,2) NOT NULL,
    TrangThai NVARCHAR(30) NOT NULL DEFAULT N'Đã thực hiện',
    CONSTRAINT CK_LanKhamDichVu_SoLuong CHECK(SoLuong>0),
    CONSTRAINT CK_LanKhamDichVu_DonGia CHECK(DonGia>=0)
);
GO
IF COL_LENGTH(N'dbo.HoaDon',N'TienGiam') IS NULL
    ALTER TABLE dbo.HoaDon ADD TienGiam DECIMAL(18,2) NOT NULL CONSTRAINT DF_HoaDon_TienGiam DEFAULT 0;
IF COL_LENGTH(N'dbo.HoaDon',N'TienGiamYeuCau') IS NULL
    ALTER TABLE dbo.HoaDon ADD TienGiamYeuCau DECIMAL(18,2) NOT NULL CONSTRAINT DF_HoaDon_TienGiamYeuCau DEFAULT 0;
IF COL_LENGTH(N'dbo.HoaDon',N'LyDoGiam') IS NULL ALTER TABLE dbo.HoaDon ADD LyDoGiam NVARCHAR(300) NULL;
IF COL_LENGTH(N'dbo.HoaDon',N'NguoiDuyetGiam') IS NULL ALTER TABLE dbo.HoaDon ADD NguoiDuyetGiam NVARCHAR(150) NULL;
IF COL_LENGTH(N'dbo.HoaDon',N'ThoiGianDuyetGiam') IS NULL ALTER TABLE dbo.HoaDon ADD ThoiGianDuyetGiam DATETIME2 NULL;
IF EXISTS (SELECT 1 FROM sys.computed_columns WHERE object_id=OBJECT_ID(N'dbo.HoaDon') AND name=N'TongTien')
BEGIN
    DECLARE @DropTongTienIndexes NVARCHAR(MAX)=N'';
    SELECT @DropTongTienIndexes += N'DROP INDEX '+QUOTENAME(i.name)+N' ON dbo.HoaDon;'
    FROM sys.indexes i
    JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
    JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
    WHERE i.object_id=OBJECT_ID(N'dbo.HoaDon') AND i.index_id>0 AND c.name=N'TongTien';
    IF @DropTongTienIndexes<>N'' EXEC sys.sp_executesql @DropTongTienIndexes;
    ALTER TABLE dbo.HoaDon DROP COLUMN TongTien;
    ALTER TABLE dbo.HoaDon ADD TongTien AS (TienKham+TienThuoc+TienDichVu-TienGiam) PERSISTED;
END;
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.HoaDon') AND name=N'IX_HoaDon_NgayLap')
    CREATE INDEX IX_HoaDon_NgayLap ON dbo.HoaDon(NgayLap) INCLUDE(DaXoa,MaLanKham,TongTien);
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.HoaDon') AND name=N'IX_HoaDon_Active_NgayLap')
    CREATE INDEX IX_HoaDon_Active_NgayLap ON dbo.HoaDon(NgayLap DESC,MaHoaDon DESC) INCLUDE(MaBenhNhan,MaLanKham,TongTien,TrangThai,TienKham,TienThuoc,TienDichVu,PhuongThucThanhToan) WHERE DaXoa=0;
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.HoaDon') AND name=N'IX_HoaDon_Active_BenhNhan_NgayLap')
    CREATE INDEX IX_HoaDon_Active_BenhNhan_NgayLap ON dbo.HoaDon(MaBenhNhan,NgayLap DESC,MaHoaDon DESC) INCLUDE(MaLanKham,TongTien,TrangThai,TienKham,TienThuoc,TienDichVu,PhuongThucThanhToan) WHERE DaXoa=0;
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.HoaDon') AND name=N'IX_HoaDon_Active_TrangThai_NgayLap')
    CREATE INDEX IX_HoaDon_Active_TrangThai_NgayLap ON dbo.HoaDon(TrangThai,NgayLap DESC,MaHoaDon DESC) INCLUDE(MaBenhNhan,MaLanKham,TongTien,TienKham,TienThuoc,TienDichVu,PhuongThucThanhToan) WHERE DaXoa=0;
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.HoaDon') AND name=N'IX_HoaDon_Paid_NgayLap')
    CREATE INDEX IX_HoaDon_Paid_NgayLap ON dbo.HoaDon(NgayLap,MaLanKham) INCLUDE(TienKham,TienThuoc,TienDichVu,TongTien) WHERE DaXoa=0 AND TrangThai=N'Đã thanh toán';
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.HoaDon') AND name=N'IX_HoaDon_Active_NgayThanhToan')
    CREATE INDEX IX_HoaDon_Active_NgayThanhToan ON dbo.HoaDon(NgayThanhToan) INCLUDE(MaLanKham,TongTien,TienKham,TienThuoc,TienDichVu) WHERE DaXoa=0 AND TrangThai=N'Đã thanh toán';
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.HoaDonChiTiet') AND name=N'CK_HoaDonChiTiet_Loai')
    ALTER TABLE dbo.HoaDonChiTiet DROP CONSTRAINT CK_HoaDonChiTiet_Loai;
IF COL_LENGTH(N'dbo.HoaDonChiTiet',N'LoaiKhoanThu') IS NULL
    ALTER TABLE dbo.HoaDonChiTiet ADD LoaiKhoanThu NVARCHAR(30) NOT NULL CONSTRAINT DF_HoaDonChiTiet_LoaiKhoanThu DEFAULT N'DICH_VU';
GO
UPDATE dbo.HoaDonChiTiet SET LoaiKhoanThu=CASE WHEN MaThuoc IS NOT NULL THEN N'THUOC' ELSE N'DICH_VU' END;
ALTER TABLE dbo.HoaDonChiTiet WITH CHECK ADD CONSTRAINT CK_HoaDonChiTiet_Loai
    CHECK ((LoaiKhoanThu=N'THUOC' AND MaThuoc IS NOT NULL AND MaDichVu IS NULL)
        OR (LoaiKhoanThu=N'DICH_VU' AND MaDichVu IS NOT NULL AND MaThuoc IS NULL)
        OR (LoaiKhoanThu IN (N'TIEN_KHAM',N'CAN_LAM_SANG') AND MaDichVu IS NULL AND MaThuoc IS NULL));
GO
IF OBJECT_ID(N'dbo.HoaDonThanhToan',N'U') IS NULL
CREATE TABLE dbo.HoaDonThanhToan
(
    MaThanhToan BIGINT IDENTITY(1,1) PRIMARY KEY,
    MaHoaDon NVARCHAR(30) NOT NULL REFERENCES dbo.HoaDon(MaHoaDon),
    LoaiGiaoDich NVARCHAR(20) NOT NULL,
    SoTien DECIMAL(18,2) NOT NULL,
    PhuongThuc NVARCHAR(50) NOT NULL,
    MaGiaoDichNgoai NVARCHAR(100) NULL,
    LyDo NVARCHAR(300) NULL,
    NguoiThucHien NVARCHAR(150) NOT NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_HoaDonThanhToan_Loai CHECK(LoaiGiaoDich IN (N'THU',N'HOAN')),
    CONSTRAINT CK_HoaDonThanhToan_SoTien CHECK(SoTien>0)
);
GO
IF OBJECT_ID(N'dbo.ThanhToanSandboxWebhook',N'U') IS NULL
CREATE TABLE dbo.ThanhToanSandboxWebhook
(
    EventId NVARCHAR(100) NOT NULL PRIMARY KEY,
    PaymentId NVARCHAR(100) NOT NULL UNIQUE,
    MaHoaDon NVARCHAR(30) NOT NULL REFERENCES dbo.HoaDon(MaHoaDon),
    SoTien DECIMAL(18,2) NOT NULL,
    TrangThai NVARCHAR(30) NOT NULL,
    ThoiGian DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.ThuocLo') AND name=N'IX_ThuocLo_FEFO')
    CREATE INDEX IX_ThuocLo_FEFO ON dbo.ThuocLo(MaThuoc,HanSuDung,MaLo) INCLUDE(SoLuongTon,SoLo);
GO
