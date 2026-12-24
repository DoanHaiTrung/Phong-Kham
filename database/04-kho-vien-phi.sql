/* Final business-rule overrides. Run after 01-bang.sql, 02-thu-tuc-ham.sql and 03-du-lieu-demo.sql. */
USE PhongKhamm;
GO

IF COL_LENGTH(N'dbo.DonThuoc',N'DaXacNhan') IS NULL
    ALTER TABLE dbo.DonThuoc ADD DaXacNhan BIT NOT NULL CONSTRAINT DF_DonThuoc_DaXacNhan DEFAULT 1;
GO

CREATE OR ALTER PROCEDURE dbo.usp_KhoGiaoDich_Them
    @MaThuoc NVARCHAR(30), @LoaiGiaoDich NVARCHAR(20), @SoLuong INT,
    @LyDo NVARCHAR(300), @NguoiThucHien NVARCHAR(150), @SoLo NVARCHAR(60)=NULL, @HanSuDung DATE=NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    IF @LoaiGiaoDich NOT IN (N'NHAP',N'XUAT',N'DIEU_CHINH') OR @SoLuong=0
        THROW 50120,N'Loại giao dịch hoặc số lượng không hợp lệ.',1;
    IF NULLIF(LTRIM(RTRIM(@LyDo)),N'') IS NULL OR NULLIF(LTRIM(RTRIM(@NguoiThucHien)),N'') IS NULL
        THROW 50120,N'Lý do và người thực hiện là bắt buộc.',1;
    IF @LoaiGiaoDich=N'NHAP' AND (@SoLuong<0 OR NULLIF(LTRIM(RTRIM(@SoLo)),N'') IS NULL OR @HanSuDung IS NULL)
        THROW 50120,N'Nhập kho cần số lượng dương, số lô và hạn sử dụng.',1;
    IF @LoaiGiaoDich=N'XUAT' AND @SoLuong<0 THROW 50120,N'Xuất kho cần số lượng dương.',1;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @TotalBefore INT;
        SELECT @TotalBefore=SoLuongTon FROM dbo.Thuoc WITH(UPDLOCK,HOLDLOCK) WHERE MaThuoc=@MaThuoc AND DangHoatDong=1;
        IF @TotalBefore IS NULL THROW 50001,N'Thuốc không tồn tại hoặc đã ngừng hoạt động.',1;
        IF @LoaiGiaoDich=N'NHAP'
        BEGIN
            DECLARE @Lot BIGINT;
            SELECT @Lot=MaLo FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK) WHERE MaThuoc=@MaThuoc AND SoLo=@SoLo AND HanSuDung=@HanSuDung;
            IF @Lot IS NULL BEGIN INSERT dbo.ThuocLo(MaThuoc,SoLo,HanSuDung,SoLuongTon) VALUES(@MaThuoc,@SoLo,@HanSuDung,0); SET @Lot=SCOPE_IDENTITY(); END;
            UPDATE dbo.ThuocLo SET SoLuongTon=SoLuongTon+@SoLuong WHERE MaLo=@Lot;
            UPDATE dbo.Thuoc SET SoLuongTon=SoLuongTon+@SoLuong WHERE MaThuoc=@MaThuoc;
            INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien)
            VALUES(@MaThuoc,@Lot,N'NHAP',@SoLuong,@TotalBefore,@TotalBefore+@SoLuong,@LyDo,@NguoiThucHien);
        END
        ELSE IF @LoaiGiaoDich=N'DIEU_CHINH'
        BEGIN
            DECLARE @AdjustLot BIGINT;
            SELECT @AdjustLot=MaLo FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK) WHERE MaThuoc=@MaThuoc AND SoLo=@SoLo AND (HanSuDung=@HanSuDung OR (HanSuDung IS NULL AND @HanSuDung IS NULL));
            IF @AdjustLot IS NULL AND @SoLuong>0 BEGIN INSERT dbo.ThuocLo(MaThuoc,SoLo,HanSuDung,SoLuongTon) VALUES(@MaThuoc,@SoLo,@HanSuDung,0); SET @AdjustLot=SCOPE_IDENTITY(); END;
            IF @AdjustLot IS NULL THROW 50121,N'Điều chỉnh giảm cần chọn lô tồn tại.',1;
            IF @SoLuong<0 AND EXISTS(SELECT 1 FROM dbo.ThuocLo WHERE MaLo=@AdjustLot AND SoLuongTon<ABS(@SoLuong)) THROW 50105,N'Số lượng điều chỉnh vượt tồn lô.',1;
            UPDATE dbo.ThuocLo SET SoLuongTon=SoLuongTon+@SoLuong WHERE MaLo=@AdjustLot;
            UPDATE dbo.Thuoc SET SoLuongTon=SoLuongTon+@SoLuong WHERE MaThuoc=@MaThuoc;
            INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien) VALUES(@MaThuoc,@AdjustLot,N'DIEU_CHINH',ABS(@SoLuong),@TotalBefore,@TotalBefore+@SoLuong,@LyDo,@NguoiThucHien);
        END
        ELSE
        BEGIN
            IF @TotalBefore<@SoLuong THROW 50105,N'Tồn kho không đủ để xuất số lượng yêu cầu.',1;
            DECLARE @Remaining INT=@SoLuong,@Take INT,@Batch BIGINT,@BatchQty INT;
            DECLARE batches CURSOR LOCAL FAST_FORWARD FOR SELECT MaLo,SoLuongTon FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK) WHERE MaThuoc=@MaThuoc AND SoLuongTon>0 AND (HanSuDung IS NULL OR HanSuDung>=CONVERT(DATE,SYSUTCDATETIME())) ORDER BY CASE WHEN HanSuDung IS NULL THEN 1 ELSE 0 END,HanSuDung,MaLo;
            OPEN batches; FETCH NEXT FROM batches INTO @Batch,@BatchQty;
            WHILE @@FETCH_STATUS=0 AND @Remaining>0
            BEGIN
                SET @Take=IIF(@BatchQty<@Remaining,@BatchQty,@Remaining);
                UPDATE dbo.ThuocLo SET SoLuongTon=SoLuongTon-@Take WHERE MaLo=@Batch;
                INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien) VALUES(@MaThuoc,@Batch,N'XUAT',@Take,@TotalBefore,@TotalBefore-@SoLuong,@LyDo,@NguoiThucHien);
                SET @Remaining-=@Take; FETCH NEXT FROM batches INTO @Batch,@BatchQty;
            END;
            CLOSE batches; DEALLOCATE batches;
            IF @Remaining>0 THROW 50105,N'Tồn các lô chưa hết hạn không đủ để xuất.',1;
            UPDATE dbo.Thuoc SET SoLuongTon=SoLuongTon-@SoLuong WHERE MaThuoc=@MaThuoc;
        END;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF CURSOR_STATUS('local','batches')>=0 CLOSE batches;
        IF CURSOR_STATUS('local','batches')>-3 DEALLOCATE batches;
        IF XACT_STATE()<>0 ROLLBACK; THROW;
    END CATCH;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_Thuoc_Them
 @TenThuoc NVARCHAR(200),@HoatChat NVARCHAR(200)=NULL,@HamLuong NVARCHAR(100)=NULL,@DonViTinh NVARCHAR(40),@SoLuongTon INT=0,@HanSuDung DATE=NULL,@DonGia DECIMAL(18,2)=0,@DangHoatDong BIT=1
AS
BEGIN
 SET NOCOUNT ON; IF @SoLuongTon<>0 THROW 50120,N'Tạo danh mục thuốc không được thay đổi tồn; hãy lập giao dịch nhập theo lô.',1; IF @DonGia<0 THROW 50120,N'Đơn giá thuốc không hợp lệ.',1; INSERT dbo.Thuoc(TenThuoc,HoatChat,HamLuong,DonViTinh,SoLuongTon,HanSuDung,DonGia,DangHoatDong) VALUES(@TenThuoc,@HoatChat,@HamLuong,@DonViTinh,0,NULL,@DonGia,@DangHoatDong); SELECT SCOPE_IDENTITY() AS Id;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_Thuoc_Sua
 @MaThuoc NVARCHAR(30),@TenThuoc NVARCHAR(200),@HoatChat NVARCHAR(200)=NULL,@HamLuong NVARCHAR(100)=NULL,@DonViTinh NVARCHAR(40),@SoLuongTon INT,@HanSuDung DATE=NULL,@DonGia DECIMAL(18,2),@DangHoatDong BIT
AS
BEGIN
 SET NOCOUNT ON; IF @DonGia<0 THROW 50120,N'Đơn giá thuốc không hợp lệ.',1; UPDATE dbo.Thuoc SET TenThuoc=@TenThuoc,HoatChat=@HoatChat,HamLuong=@HamLuong,DonViTinh=@DonViTinh,DonGia=@DonGia,DangHoatDong=@DangHoatDong WHERE MaThuoc=@MaThuoc; IF @@ROWCOUNT=0 THROW 50001,N'Không tìm thấy thuốc.',1;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_ThanhToan @MaDonThuoc NVARCHAR(30),@PhuongThucThanhToan NVARCHAR(50),@NguoiThucHien NVARCHAR(150)
AS BEGIN SET NOCOUNT ON; THROW 50116,N'Dược sĩ không thu tiền đơn thuốc. Lễ tân lập và thu hóa đơn riêng.',1; END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DonThuoc_CapPhat @MaDonThuoc NVARCHAR(30),@NguoiThucHien NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @Status NVARCHAR(40),@Confirmed BIT,@Encounter NVARCHAR(30);
        SELECT @Status=TrangThai,@Confirmed=DaXacNhan,@Encounter=MaLanKham FROM dbo.DonThuoc WITH(UPDLOCK,HOLDLOCK) WHERE MaDonThuoc=@MaDonThuoc AND DaXoa=0;
        IF @Status IS NULL THROW 50101,N'Đơn thuốc không tồn tại.',1;
        IF @Confirmed<>1 THROW 50102,N'Dược sĩ chỉ được cấp phát đơn đã được bác sĩ xác nhận.',1;
        IF EXISTS(SELECT 1 FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK) WHERE MaLanKham=@Encounter AND DaXoa=0) THROW 50116,N'Lượt khám đã lập hóa đơn; không thể cấp phát thêm thuốc.',1;
        IF @Status NOT IN(N'Chờ thanh toán',N'Chờ cấp phát',N'Đã xác nhận') THROW 50102,N'Đơn thuốc không ở trạng thái chờ cấp phát.',1;
        DECLARE @Drug NVARCHAR(30),@Line NVARCHAR(30),@Qty INT,@Avail INT,@Need INT,@Lot BIGINT,@LotQty INT,@Take INT;
        DECLARE lines CURSOR LOCAL FAST_FORWARD FOR SELECT MaThuoc,MaChiTiet,SoLuong FROM dbo.ChiTietDonThuoc WHERE MaDonThuoc=@MaDonThuoc ORDER BY MaThuoc,MaChiTiet;
        OPEN lines; FETCH NEXT FROM lines INTO @Drug,@Line,@Qty;
        WHILE @@FETCH_STATUS=0
        BEGIN
            SELECT @Avail=ISNULL(SUM(SoLuongTon),0) FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK) WHERE MaThuoc=@Drug AND SoLuongTon>0 AND (HanSuDung IS NULL OR HanSuDung>=CONVERT(DATE,SYSUTCDATETIME()));
            IF @Avail<@Qty THROW 50105,N'Tồn kho lô còn hạn không đủ để cấp phát toàn bộ đơn.',1;
            SET @Need=@Qty;
            DECLARE lots CURSOR LOCAL FAST_FORWARD FOR SELECT MaLo,SoLuongTon FROM dbo.ThuocLo WITH(UPDLOCK,HOLDLOCK) WHERE MaThuoc=@Drug AND SoLuongTon>0 AND (HanSuDung IS NULL OR HanSuDung>=CONVERT(DATE,SYSUTCDATETIME())) ORDER BY CASE WHEN HanSuDung IS NULL THEN 1 ELSE 0 END,HanSuDung,MaLo;
            OPEN lots; FETCH NEXT FROM lots INTO @Lot,@LotQty;
            WHILE @@FETCH_STATUS=0 AND @Need>0
            BEGIN
                SET @Take=IIF(@LotQty<@Need,@LotQty,@Need); UPDATE dbo.ThuocLo SET SoLuongTon=SoLuongTon-@Take WHERE MaLo=@Lot;
                INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,MaChiTietDonThuoc,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien) SELECT @Drug,@Lot,@Line,N'XUAT',@Take,SoLuongTon+@Take,SoLuongTon,CONCAT(N'Cấp phát đơn ',@MaDonThuoc),@NguoiThucHien FROM dbo.ThuocLo WHERE MaLo=@Lot;
                SET @Need-=@Take; FETCH NEXT FROM lots INTO @Lot,@LotQty;
            END;
            CLOSE lots; DEALLOCATE lots; UPDATE dbo.Thuoc SET SoLuongTon=SoLuongTon-@Qty WHERE MaThuoc=@Drug; FETCH NEXT FROM lines INTO @Drug,@Line,@Qty;
        END;
        CLOSE lines; DEALLOCATE lines; UPDATE dbo.DonThuoc SET TrangThai=N'Đã cấp phát' WHERE MaDonThuoc=@MaDonThuoc; COMMIT;
    END TRY
    BEGIN CATCH
        IF CURSOR_STATUS('local','lots')>=0 CLOSE lots; IF CURSOR_STATUS('local','lots')>-3 DEALLOCATE lots;
        IF CURSOR_STATUS('local','lines')>=0 CLOSE lines; IF CURSOR_STATUS('local','lines')>-3 DEALLOCATE lines;
        IF XACT_STATE()<>0 ROLLBACK; THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_HoaDon_Tao @MaBenhNhan NVARCHAR(30),@MaLanKham NVARCHAR(30)=NULL,@TienGiamYeuCau DECIMAL(18,2)=0,@LyDoGiam NVARCHAR(300)=NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        IF NOT EXISTS(SELECT 1 FROM dbo.BenhNhan WHERE MaBenhNhan=@MaBenhNhan AND DaXoa=0) THROW 50111,N'Bệnh nhân không tồn tại.',1;
        IF @TienGiamYeuCau<0 THROW 50110,N'Khoản giảm giá không hợp lệ.',1;
        IF @MaLanKham IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.LanKham WHERE MaLanKham=@MaLanKham AND MaBenhNhan=@MaBenhNhan AND DaXoa=0) THROW 50112,N'Lượt khám không thuộc bệnh nhân.',1;
        IF @MaLanKham IS NOT NULL AND EXISTS(SELECT 1 FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK) WHERE MaLanKham=@MaLanKham AND DaXoa=0) THROW 50113,N'Lượt khám đã có hóa đơn.',1;
        DECLARE @Doctor NVARCHAR(150),@Specialty NVARCHAR(150),@Exam DECIMAL(18,2)=0,@Medicine DECIMAL(18,2)=0,@Service DECIMAL(18,2)=0;
        SELECT @Doctor=k.BacSi,@Specialty=l.ChuyenKhoa FROM dbo.LanKham k LEFT JOIN dbo.LichHen l ON l.MaLichHen=k.MaLichHen WHERE k.MaLanKham=@MaLanKham;
        SELECT TOP(1) @Exam=DonGia FROM dbo.BangGiaKham WHERE DangApDung=1 AND (BacSi=@Doctor OR BacSi IS NULL) AND (ChuyenKhoa=@Specialty OR ChuyenKhoa IS NULL) ORDER BY CASE WHEN BacSi=@Doctor THEN 2 ELSE 0 END+CASE WHEN ChuyenKhoa=@Specialty THEN 1 ELSE 0 END DESC,MaBangGia DESC;
        SELECT @Medicine=ISNULL(SUM(g.SoLuong*t.DonGia),0) FROM dbo.KhoGiaoDich g JOIN dbo.ChiTietDonThuoc c ON c.MaChiTiet=g.MaChiTietDonThuoc JOIN dbo.DonThuoc d ON d.MaDonThuoc=c.MaDonThuoc JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc WHERE d.MaLanKham=@MaLanKham AND d.TrangThai=N'Đã cấp phát' AND g.LoaiGiaoDich=N'XUAT';
        SELECT @Service=ISNULL(SUM(Gia),0) FROM dbo.CanLamSang WHERE MaBenhNhan=@MaBenhNhan AND MaLanKham=@MaLanKham AND DaXoa=0 AND NgayThucHien IS NOT NULL;
        SELECT @Service+=ISNULL(SUM(SoLuong*DonGia),0) FROM dbo.LanKhamDichVu WHERE MaLanKham=@MaLanKham AND TrangThai=N'Đã thực hiện';
        IF EXISTS(SELECT 1 FROM dbo.DonThuoc WHERE MaLanKham=@MaLanKham AND DaXoa=0 AND TrangThai<>N'Đã cấp phát') THROW 50118,N'Cần cấp phát toàn bộ đơn thuốc trước khi lập hóa đơn.',1;
        IF @Exam+@Medicine+@Service<=0 OR @TienGiamYeuCau>@Exam+@Medicine+@Service THROW 50116,N'Tổng phí hoặc khoản giảm không hợp lệ.',1;
        DECLARE @New TABLE(Id NVARCHAR(30)); INSERT dbo.HoaDon(MaBenhNhan,MaLanKham,TienKham,TienThuoc,TienDichVu,TienGiamYeuCau,LyDoGiam,TrangThai) OUTPUT inserted.MaHoaDon INTO @New VALUES(@MaBenhNhan,@MaLanKham,@Exam,@Medicine,@Service,@TienGiamYeuCau,NULLIF(LTRIM(RTRIM(@LyDoGiam)),N''),N'Chưa thanh toán');
        DECLARE @Invoice NVARCHAR(30)=(SELECT TOP(1) Id FROM @New);
        IF @Exam>0 INSERT dbo.HoaDonChiTiet(MaHoaDon,LoaiKhoanThu,NoiDung,SoLuong,DonGia) VALUES(@Invoice,N'TIEN_KHAM',CONCAT(N'Phí khám · ',COALESCE(@Doctor,N'')),1,@Exam);
        INSERT dbo.HoaDonChiTiet(MaHoaDon,MaThuoc,LoaiKhoanThu,NoiDung,SoLuong,DonGia) SELECT @Invoice,c.MaThuoc,N'THUOC',LEFT(CONCAT(t.TenThuoc,N' · ',c.LieuDung,N' · ',c.DuongDung),300),SUM(g.SoLuong),t.DonGia FROM dbo.KhoGiaoDich g JOIN dbo.ChiTietDonThuoc c ON c.MaChiTiet=g.MaChiTietDonThuoc JOIN dbo.DonThuoc d ON d.MaDonThuoc=c.MaDonThuoc JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc WHERE d.MaLanKham=@MaLanKham AND d.TrangThai=N'Đã cấp phát' AND g.LoaiGiaoDich=N'XUAT' GROUP BY c.MaThuoc,t.TenThuoc,c.LieuDung,c.DuongDung,t.DonGia;
        INSERT dbo.HoaDonChiTiet(MaHoaDon,LoaiKhoanThu,NoiDung,SoLuong,DonGia) SELECT @Invoice,N'CAN_LAM_SANG',LoaiXetNghiem,1,Gia FROM dbo.CanLamSang WHERE MaBenhNhan=@MaBenhNhan AND MaLanKham=@MaLanKham AND DaXoa=0 AND NgayThucHien IS NOT NULL;
        INSERT dbo.HoaDonChiTiet(MaHoaDon,MaDichVu,LoaiKhoanThu,NoiDung,SoLuong,DonGia) SELECT @Invoice,dv.MaDichVu,N'DICH_VU',dv.TenDichVu,lkd.SoLuong,lkd.DonGia FROM dbo.LanKhamDichVu lkd JOIN dbo.DichVu dv ON dv.MaDichVu=lkd.MaDichVu WHERE lkd.MaLanKham=@MaLanKham AND lkd.TrangThai=N'Đã thực hiện';
        COMMIT; SELECT @Invoice AS Id;
    END TRY
    BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK; THROW; END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_ThuTien @MaHoaDon NVARCHAR(30),@SoTien DECIMAL(18,2),@PhuongThuc NVARCHAR(50),@NguoiThucHien NVARCHAR(150),@MaGiaoDichNgoai NVARCHAR(100)=NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON; BEGIN TRANSACTION;
    DECLARE @Total DECIMAL(18,2),@Paid DECIMAL(18,2),@Refunded DECIMAL(18,2),@Status NVARCHAR(40);
    SELECT @Total=TongTien,@Status=TrangThai FROM dbo.HoaDon WITH(UPDLOCK,HOLDLOCK) WHERE MaHoaDon=@MaHoaDon AND DaXoa=0;
    IF @Status IS NULL OR @SoTien<=0 THROW 50115,N'Hóa đơn hoặc số tiền không hợp lệ.',1;
    IF EXISTS(SELECT 1 FROM dbo.HoaDon WHERE MaHoaDon=@MaHoaDon AND TienGiamYeuCau>TienGiam) THROW 50116,N'Khoản giảm giá chưa được duyệt.',1;
    SELECT @Paid=ISNULL(SUM(SoTien),0) FROM dbo.HoaDonThanhToan WHERE MaHoaDon=@MaHoaDon AND LoaiGiaoDich=N'THU'; SELECT @Refunded=ISNULL(SUM(SoTien),0) FROM dbo.HoaDonThanhToan WHERE MaHoaDon=@MaHoaDon AND LoaiGiaoDich=N'HOAN';
    IF @Paid-@Refunded+@SoTien>@Total THROW 50116,N'Số tiền vượt dư nợ hóa đơn.',1;
    INSERT dbo.HoaDonThanhToan(MaHoaDon,LoaiGiaoDich,SoTien,PhuongThuc,MaGiaoDichNgoai,NguoiThucHien) VALUES(@MaHoaDon,N'THU',@SoTien,@PhuongThuc,@MaGiaoDichNgoai,@NguoiThucHien);
    UPDATE dbo.HoaDon SET TrangThai=CASE WHEN @Paid+@SoTien-@Refunded>=@Total THEN N'Đã thanh toán' ELSE N'Còn công nợ' END,PhuongThucThanhToan=@PhuongThuc,NgayThanhToan=CASE WHEN @Paid+@SoTien-@Refunded>=@Total THEN SYSUTCDATETIME() ELSE NgayThanhToan END WHERE MaHoaDon=@MaHoaDon; COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_GiamGia_Duyet @MaHoaDon NVARCHAR(30),@NguoiDuyet NVARCHAR(150),@LyDo NVARCHAR(300)
AS
BEGIN
 SET NOCOUNT ON; UPDATE dbo.HoaDon SET TienGiam=TienGiamYeuCau,NguoiDuyetGiam=@NguoiDuyet,ThoiGianDuyetGiam=SYSUTCDATETIME(),LyDoGiam=COALESCE(NULLIF(@LyDo,N''),LyDo) WHERE MaHoaDon=@MaHoaDon AND DaXoa=0 AND TrangThai=N'Chưa thanh toán' AND TienGiamYeuCau>0; IF @@ROWCOUNT=0 THROW 50116,N'Khoản giảm không còn chờ duyệt.',1;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_HoanTien @MaHoaDon NVARCHAR(30),@SoTien DECIMAL(18,2),@LyDo NVARCHAR(300),@NguoiThucHien NVARCHAR(150)
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON; BEGIN TRANSACTION; DECLARE @Paid DECIMAL(18,2),@Refunded DECIMAL(18,2); IF NOT EXISTS(SELECT 1 FROM dbo.HoaDon WHERE MaHoaDon=@MaHoaDon AND DaXoa=0) THROW 50115,N'Hóa đơn không tồn tại.',1; SELECT @Paid=ISNULL(SUM(SoTien),0) FROM dbo.HoaDonThanhToan WHERE MaHoaDon=@MaHoaDon AND LoaiGiaoDich=N'THU'; SELECT @Refunded=ISNULL(SUM(SoTien),0) FROM dbo.HoaDonThanhToan WHERE MaHoaDon=@MaHoaDon AND LoaiGiaoDich=N'HOAN'; IF @SoTien<=0 OR @SoTien>@Paid-@Refunded THROW 50116,N'Số tiền hoàn vượt tổng tiền đã thu.',1; INSERT dbo.HoaDonThanhToan(MaHoaDon,LoaiGiaoDich,SoTien,PhuongThuc,LyDo,NguoiThucHien) VALUES(@MaHoaDon,N'HOAN',@SoTien,N'Hoàn tiền',@LyDo,@NguoiThucHien); UPDATE dbo.HoaDon SET TrangThai=CASE WHEN @SoTien=@Paid-@Refunded THEN N'Đã hoàn tiền' ELSE N'Còn công nợ' END WHERE MaHoaDon=@MaHoaDon; COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_KhoLo_DanhSach AS BEGIN SET NOCOUNT ON; SELECT l.MaLo AS Id,l.MaThuoc AS DrugId,t.TenThuoc AS DrugName,l.SoLo AS LotNumber,l.HanSuDung AS ExpiryDate,l.SoLuongTon AS Quantity,l.DonGiaNhap AS PurchasePrice FROM dbo.ThuocLo l JOIN dbo.Thuoc t ON t.MaThuoc=l.MaThuoc WHERE l.SoLuongTon>0 ORDER BY t.TenThuoc,CASE WHEN l.HanSuDung IS NULL THEN 1 ELSE 0 END,l.HanSuDung,l.MaLo; END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_Kho_CanhBao @MucTonThap INT=20,@SoNgaySapHetHan INT=90 AS BEGIN SET NOCOUNT ON; SELECT t.MaThuoc AS DrugId,t.TenThuoc AS DrugName,t.SoLuongTon AS Stock,@MucTonThap AS LowStockThreshold,l.SoLo AS LotNumber,l.HanSuDung AS ExpiryDate,CASE WHEN t.SoLuongTon<@MucTonThap THEN N'TON_THAP' ELSE N'SAP_HET_HAN' END AS AlertType FROM dbo.Thuoc t LEFT JOIN dbo.ThuocLo l ON l.MaThuoc=t.MaThuoc AND l.SoLuongTon>0 WHERE t.DangHoatDong=1 AND (t.SoLuongTon<@MucTonThap OR (l.HanSuDung IS NOT NULL AND l.HanSuDung>=CONVERT(DATE,SYSUTCDATETIME()) AND l.HanSuDung<=DATEADD(DAY,@SoNgaySapHetHan,CONVERT(DATE,SYSUTCDATETIME())))); END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_BangGiaKham_DanhSach AS BEGIN SET NOCOUNT ON; SELECT MaBangGia AS Id,ISNULL(BacSi,N'') AS Doctor,ISNULL(ChuyenKhoa,N'') AS Specialty,DonGia AS Price,DangApDung AS IsActive FROM dbo.BangGiaKham ORDER BY DangApDung DESC,MaBangGia DESC; END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_HoaDon_ChiTiet @MaHoaDon NVARCHAR(30) AS
BEGIN
 SET NOCOUNT ON;
 SELECT h.MaHoaDon AS Id,h.MaHoaDon AS Code,b.HoTen AS PatientName,h.NgayLap AS CreatedAt,h.TongTien AS Total,h.TrangThai AS Status,h.MaBenhNhan AS PatientId,b.MaBenhNhan AS PatientCode,h.MaLanKham AS EncounterId,k.MaLanKham AS EncounterCode,h.TienKham AS ExaminationFee,h.TienThuoc AS MedicineFee,h.TienDichVu AS ServiceFee,ISNULL(h.PhuongThucThanhToan,N'Chưa xác định') AS PaymentMethod,ISNULL(k.ChanDoan,N'') AS Diagnosis,h.TienGiam AS Discount,h.TienGiamYeuCau AS RequestedDiscount,h.LyDoGiam AS DiscountReason,ISNULL(h.NguoiDuyetGiam,N'') AS DiscountApprovedBy,ISNULL((SELECT SUM(SoTien) FROM dbo.HoaDonThanhToan WHERE MaHoaDon=h.MaHoaDon AND LoaiGiaoDich=N'THU'),0) AS PaidTotal,ISNULL((SELECT SUM(SoTien) FROM dbo.HoaDonThanhToan WHERE MaHoaDon=h.MaHoaDon AND LoaiGiaoDich=N'HOAN'),0) AS RefundTotal,h.TongTien-ISNULL((SELECT SUM(SoTien) FROM dbo.HoaDonThanhToan WHERE MaHoaDon=h.MaHoaDon AND LoaiGiaoDich=N'THU'),0)+ISNULL((SELECT SUM(SoTien) FROM dbo.HoaDonThanhToan WHERE MaHoaDon=h.MaHoaDon AND LoaiGiaoDich=N'HOAN'),0) AS BalanceDue,CASE WHEN h.TienGiamYeuCau=0 THEN N'Không yêu cầu' WHEN h.ThoiGianDuyetGiam IS NULL THEN N'Chờ duyệt' ELSE N'Đã duyệt' END AS DiscountStatus
 FROM dbo.HoaDon h JOIN dbo.BenhNhan b ON b.MaBenhNhan=h.MaBenhNhan LEFT JOIN dbo.LanKham k ON k.MaLanKham=h.MaLanKham WHERE h.MaHoaDon=@MaHoaDon AND h.DaXoa=0;
 SELECT c.MaHoaDonChiTiet AS Id,c.MaThuoc AS DrugId,t.MaThuoc AS DrugCode,c.NoiDung AS Description,c.SoLuong AS Quantity,c.DonGia AS UnitPrice,c.ThanhTien AS LineTotal,c.LoaiKhoanThu AS Category FROM dbo.HoaDonChiTiet c LEFT JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc WHERE c.MaHoaDon=@MaHoaDon ORDER BY c.MaHoaDonChiTiet;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_BangGiaKham_Them @BacSi NVARCHAR(150)=NULL,@ChuyenKhoa NVARCHAR(150)=NULL,@DonGia DECIMAL(18,2) AS BEGIN SET NOCOUNT ON; IF NULLIF(LTRIM(RTRIM(@BacSi)),N'') IS NULL AND NULLIF(LTRIM(RTRIM(@ChuyenKhoa)),N'') IS NULL THROW 50140,N'Cần cấu hình theo bác sĩ hoặc chuyên khoa.',1; INSERT dbo.BangGiaKham(BacSi,ChuyenKhoa,DonGia) VALUES(NULLIF(LTRIM(RTRIM(@BacSi)),N''),NULLIF(LTRIM(RTRIM(@ChuyenKhoa)),N''),@DonGia); END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_ThanhToanSandbox_Webhook @EventId NVARCHAR(100),@PaymentId NVARCHAR(100),@MaHoaDon NVARCHAR(30),@SoTien DECIMAL(18,2),@TrangThai NVARCHAR(30) AS BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; BEGIN TRANSACTION; IF EXISTS(SELECT 1 FROM dbo.ThanhToanSandboxWebhook WHERE EventId=@EventId) BEGIN COMMIT; RETURN; END; IF @TrangThai<>N'SUCCEEDED' THROW 50130,N'Sandbox payment không thành công.',1; INSERT dbo.ThanhToanSandboxWebhook(EventId,PaymentId,MaHoaDon,SoTien,TrangThai) VALUES(@EventId,@PaymentId,@MaHoaDon,@SoTien,@TrangThai); EXEC dbo.sp_HoaDon_ThuTien @MaHoaDon,@SoTien,N'Sandbox online',N'Sandbox webhook',@PaymentId; COMMIT; END;
GO
