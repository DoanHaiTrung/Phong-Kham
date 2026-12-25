USE PhongKhamm;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

/* Idempotent demo seed. Demo login password for seeded accounts: Yuna@2004 (stored as PBKDF2 hashes). */
IF NOT EXISTS (SELECT 1 FROM dbo.VaiTro)
BEGIN
    INSERT dbo.VaiTro(MaVaiTro,TenVaiTro,MoTa) VALUES
    (N'VT0001',N'Admin',N'Quản trị hệ thống'),(N'VT0002',N'Lễ tân',N'Tiếp nhận và lịch hẹn'),
    (N'VT0003',N'Bác sĩ',N'Khám và kê đơn'),(N'VT0004',N'Dược sĩ',N'Quản lý kho và thanh toán thuốc'),
    (N'VT0005',N'Bệnh nhân',N'Đặt lịch và theo dõi hồ sơ');
END;
GO

/* Quyền mặc định tối thiểu theo vai trò; quyền tài khoản riêng vẫn được ưu tiên. */
;WITH RoleDefaults(RoleName, Feature, CanView, CanCreate, CanEdit, CanDelete) AS
(
    SELECT RoleName, Feature, CanView, CanCreate, CanEdit, CanDelete
    FROM (VALUES
        (N'Admin',N'Tổng quan',1,1,1,1),(N'Admin',N'Lịch hẹn',1,1,1,1),
        (N'Admin',N'Bệnh nhân',1,1,1,1),(N'Admin',N'Khám bệnh',1,1,1,1),
        (N'Admin',N'Đơn thuốc',1,1,1,1),(N'Admin',N'Kho thuốc',1,1,1,1),
        (N'Admin',N'Hóa đơn',1,1,1,1),(N'Admin',N'Báo cáo',1,1,1,1),
        (N'Admin',N'Tài khoản & phân quyền',1,1,1,1),(N'Admin',N'Nhật ký hệ thống',1,1,1,1),
        (N'Lễ tân',N'Tổng quan',1,0,0,0),(N'Lễ tân',N'Lịch hẹn',1,0,1,0),
        (N'Lễ tân',N'Bệnh nhân',1,1,1,0),(N'Lễ tân',N'Hóa đơn',1,1,1,0),
        (N'Bác sĩ',N'Tổng quan',1,0,0,0),(N'Bác sĩ',N'Lịch hẹn',1,0,0,0),
        (N'Bác sĩ',N'Bệnh nhân',1,0,0,0),(N'Bác sĩ',N'Khám bệnh',1,1,1,0),
        (N'Bác sĩ',N'Đơn thuốc',1,1,1,0),
        (N'Dược sĩ',N'Tổng quan',1,0,0,0),(N'Dược sĩ',N'Đơn thuốc',1,0,0,0),
        (N'Dược sĩ',N'Kho thuốc',1,1,1,1)
    ) AS seed(RoleName, Feature, CanView, CanCreate, CanEdit, CanDelete)
)
INSERT dbo.VaiTroQuyen(MaVaiTro, MaChucNang, DuocXem, DuocThem, DuocSua, DuocXoa)
SELECT role.MaVaiTro, permission.Feature, permission.CanView, permission.CanCreate, permission.CanEdit, permission.CanDelete
FROM RoleDefaults permission
JOIN dbo.VaiTro role ON role.TenVaiTro = permission.RoleName
WHERE NOT EXISTS
(
    SELECT 1 FROM dbo.VaiTroQuyen existing
    WHERE existing.MaVaiTro = role.MaVaiTro AND existing.MaChucNang = permission.Feature
);
GO

-- Dược sĩ được ngừng hoạt động thuốc; quyền xóa vẫn được kiểm tra theo tài khoản ở API.
UPDATE dbo.VaiTroQuyen
SET DuocXoa=1, NgayCapNhat=SYSUTCDATETIME()
WHERE MaVaiTro=(SELECT MaVaiTro FROM dbo.VaiTro WHERE TenVaiTro=N'Dược sĩ')
  AND MaChucNang=N'Kho thuốc';
GO

/* Reference retail prices per managed unit (VND), estimates for demo data. */
DECLARE @DemoThuoc TABLE(TenThuoc NVARCHAR(200),HoatChat NVARCHAR(200),HamLuong NVARCHAR(100),DonViTinh NVARCHAR(40),SoLuongTon INT,HanSuDung DATE,DonGia DECIMAL(18,2));
INSERT @DemoThuoc VALUES
(N'Paracetamol',N'Paracetamol',N'500mg',N'Viên',850,'2028-12-31',1500),
(N'Amoxicillin',N'Amoxicillin',N'500mg',N'Viên',42,'2027-05-31',2500),
(N'Loratadine',N'Loratadine',N'10mg',N'Viên',18,'2027-01-31',3000),
(N'Ibuprofen',N'Ibuprofen',N'400mg',N'Viên',180,'2028-06-30',1200),
(N'Cetirizine',N'Cetirizine dihydrochloride',N'10mg',N'Viên',220,'2028-09-30',200),
(N'Omeprazole',N'Omeprazole',N'20mg',N'Viên',150,'2028-04-30',650),
(N'Vitamin C',N'Acid ascorbic',N'500mg',N'Viên',300,'2028-12-31',500),
(N'Metformin',N'Metformin hydrochloride',N'500mg',N'Viên',220,'2028-08-31',450),
(N'Amlodipine',N'Amlodipine besylate',N'5mg',N'Viên',150,'2028-10-31',500),
(N'Losartan',N'Losartan potassium',N'50mg',N'Viên',160,'2028-06-30',1800),
(N'Atorvastatin',N'Atorvastatin',N'10mg',N'Viên',180,'2028-11-30',1500),
(N'Dextromethorphan',N'Dextromethorphan hydrobromide',N'15mg',N'Viên',120,'2028-05-31',1200),
(N'Guaifenesin',N'Guaifenesin',N'100mg',N'Viên',120,'2028-07-31',500),
(N'Kẽm gluconat',N'Zinc gluconate',N'10mg',N'Viên',220,'2028-09-30',800),
(N'Oresol',N'Glucose, natri clorid, kali clorid, natri citrat',N'27.9g',N'Gói',120,'2028-03-31',3500),
(N'Salbutamol',N'Salbutamol sulfate',N'2mg',N'Viên',100,'2028-10-31',600),
(N'Aspirin',N'Acid acetylsalicylic',N'81mg',N'Viên',160,'2028-08-31',500),
(N'Diclofenac',N'Diclofenac sodium',N'50mg',N'Viên',130,'2028-05-31',1000),
(N'Famotidine',N'Famotidine',N'20mg',N'Viên',120,'2028-07-31',700),
(N'Pantoprazole',N'Pantoprazole sodium',N'40mg',N'Viên',120,'2028-11-30',2500),
(N'Vitamin B Complex',N'Thiamin, pyridoxin, cyanocobalamin',N'B1/B6/B12',N'Viên',180,'2028-12-31',1200),
(N'Mupirocin 2%',N'Mupirocin',N'2%, 15g',N'Tuýp',25,'2028-05-31',35000),
(N'Natri clorid 0.9%',N'Sodium chloride',N'0.9%, 10ml',N'Lọ',80,'2028-02-28',2500),
(N'Acetylcysteine',N'Acetylcysteine',N'200mg',N'Gói',120,'2028-07-31',1800),
(N'Sắt fumarat',N'Ferrous fumarate',N'200mg',N'Viên',120,'2028-09-30',1000),
(N'Calcium carbonate',N'Calcium carbonate',N'500mg',N'Viên',160,'2028-10-31',1000),
(N'Clotrimazole 1%',N'Clotrimazole',N'1%, 10g',N'Tuýp',30,'2028-04-30',12000),
(N'Chloramphenicol 0.5%',N'Chloramphenicol',N'0.5%, 5ml',N'Lọ',35,'2028-03-31',9000),
(N'Rosuvastatin',N'Rosuvastatin calcium',N'10mg',N'Viên',150,'2028-11-30',2200),
(N'Telmisartan',N'Telmisartan',N'40mg',N'Viên',130,'2028-10-31',1400),
(N'Valsartan',N'Valsartan',N'80mg',N'Viên',120,'2028-09-30',1200),
(N'Bisoprolol',N'Bisoprolol fumarate',N'2.5mg',N'Viên',100,'2028-12-31',700),
(N'Gliclazide MR',N'Gliclazide',N'30mg',N'Viên',110,'2028-08-31',900),
(N'Sitagliptin',N'Sitagliptin phosphate',N'100mg',N'Viên',80,'2028-11-30',5500),
(N'Levothyroxine',N'Levothyroxine sodium',N'50mcg',N'Viên',90,'2028-07-31',1000),
(N'Esomeprazole',N'Esomeprazole magnesium',N'20mg',N'Viên',140,'2028-12-31',1400),
(N'Rabeprazole',N'Rabeprazole sodium',N'20mg',N'Viên',100,'2028-09-30',2000),
(N'Domperidone',N'Domperidone',N'10mg',N'Viên',140,'2028-06-30',500),
(N'Itopride',N'Itopride hydrochloride',N'50mg',N'Viên',90,'2028-10-31',1000),
(N'Lactulose',N'Lactulose',N'10g/15ml',N'Chai',28,'2028-05-31',30000),
(N'Fexofenadine',N'Fexofenadine hydrochloride',N'60mg',N'Viên',95,'2028-12-31',900),
(N'Montelukast',N'Montelukast sodium',N'10mg',N'Viên',75,'2028-11-30',1500),
(N'Ambroxol',N'Ambroxol hydrochloride',N'30mg',N'Viên',160,'2028-08-31',500),
(N'Doxycycline',N'Doxycycline hyclate',N'100mg',N'Viên',60,'2028-03-31',800),
(N'Azithromycin',N'Azithromycin',N'250mg',N'Viên',55,'2028-06-30',2200),
(N'Cephalexin',N'Cephalexin',N'500mg',N'Viên',75,'2028-09-30',1300),
(N'Cefuroxime',N'Cefuroxime axetil',N'500mg',N'Viên',50,'2028-10-31',3500),
(N'Metronidazole',N'Metronidazole',N'250mg',N'Viên',140,'2028-12-31',300),
(N'Cefixime',N'Cefixime trihydrate',N'200mg',N'Viên',48,'2028-07-31',2600),
(N'Naproxen',N'Naproxen',N'250mg',N'Viên',85,'2028-04-30',650),
(N'Celecoxib',N'Celecoxib',N'200mg',N'Viên',60,'2028-06-30',4000),
(N'Meloxicam',N'Meloxicam',N'7.5mg',N'Viên',95,'2028-11-30',1200),
(N'Acid folic',N'Folic acid',N'5mg',N'Viên',150,'2028-12-31',250),
(N'Vitamin D3',N'Cholecalciferol',N'1000 IU',N'Viên',140,'2028-12-31',1800),
(N'Canxi + Vitamin D3',N'Calcium carbonate + cholecalciferol',N'500mg + 200 IU',N'Viên',120,'2028-09-30',1200),
(N'Kẽm gluconat 20mg',N'Zinc gluconate',N'20mg',N'Viên',130,'2028-10-31',1200),
(N'Hydrocortisone 1%',N'Hydrocortisone acetate',N'1%, 15g',N'Tuýp',35,'2028-03-31',8000),
(N'Betamethasone 0.05%',N'Betamethasone dipropionate',N'0.05%, 10g',N'Tuýp',28,'2028-06-30',6500),
(N'Chlorhexidine 0.05%',N'Chlorhexidine gluconate',N'0.05%, 100ml',N'Chai',24,'2028-08-31',18000),
(N'Clopidogrel',N'Clopidogrel bisulfate',N'75mg',N'Viên',110,'2028-12-31',2000),
(N'Empagliflozin',N'Empagliflozin',N'10mg',N'Viên',70,'2028-11-30',5500),
(N'Hydrochlorothiazide',N'Hydrochlorothiazide',N'25mg',N'Viên',120,'2028-05-31',300),
(N'Acyclovir',N'Acyclovir',N'400mg',N'Viên',60,'2028-04-30',2500),
(N'Ketoconazole 2%',N'Ketoconazole',N'2%, 15g',N'Tuýp',32,'2028-07-31',9500),
(N'Natri hyaluronat nhỏ mắt',N'Sodium hyaluronate',N'0.1%, 10ml',N'Lọ',40,'2028-10-31',16000),
(N'Dapagliflozin',N'Dapagliflozin propanediol',N'10mg',N'Viên',65,'2028-12-31',6000);

/* Bổ sung các hoạt chất thường gặp tại nhà thuốc Việt Nam. */
INSERT @DemoThuoc VALUES
(N'Albendazole',N'Albendazole',N'400mg',N'Viên',80,'2028-12-31',2500),
(N'Bromhexine',N'Bromhexine hydrochloride',N'8mg',N'Viên',90,'2028-10-31',600),
(N'Carbocisteine',N'Carbocisteine',N'375mg',N'Viên',80,'2028-11-30',1200),
(N'Chlorpheniramine',N'Chlorpheniramine maleate',N'4mg',N'Viên',120,'2028-12-31',300),
(N'Desloratadine',N'Desloratadine',N'5mg',N'Viên',80,'2028-09-30',1500),
(N'Levocetirizine',N'Levocetirizine dihydrochloride',N'5mg',N'Viên',80,'2028-10-31',1200),
(N'Loperamide',N'Loperamide hydrochloride',N'2mg',N'Viên',60,'2028-12-31',700),
(N'Bisacodyl',N'Bisacodyl',N'5mg',N'Viên',60,'2028-08-31',500),
(N'Simethicone',N'Simethicone',N'80mg',N'Viên',80,'2028-11-30',700),
(N'Aluminium hydroxide + Magnesium hydroxide',N'Aluminium hydroxide + Magnesium hydroxide',N'400mg + 400mg',N'Gói',100,'2028-09-30',2500),
(N'Diosmin + Hesperidin',N'Diosmin + Hesperidin',N'450mg + 50mg',N'Viên',80,'2028-12-31',2500),
(N'Piroxicam',N'Piroxicam',N'20mg',N'Viên',60,'2028-10-31',1000),
(N'Etoricoxib',N'Etoricoxib',N'60mg',N'Viên',60,'2028-11-30',4500),
(N'Allopurinol',N'Allopurinol',N'100mg',N'Viên',80,'2028-12-31',700),
(N'Enalapril',N'Enalapril maleate',N'5mg',N'Viên',80,'2028-09-30',500),
(N'Lisinopril',N'Lisinopril',N'10mg',N'Viên',80,'2028-10-31',700),
(N'Ramipril',N'Ramipril',N'5mg',N'Viên',60,'2028-11-30',1200),
(N'Atenolol',N'Atenolol',N'50mg',N'Viên',80,'2028-12-31',600),
(N'Furosemide',N'Furosemide',N'40mg',N'Viên',80,'2028-09-30',500),
(N'Spironolactone',N'Spironolactone',N'25mg',N'Viên',80,'2028-10-31',900),
(N'Glimepiride',N'Glimepiride',N'2mg',N'Viên',80,'2028-12-31',1200),
(N'Pioglitazone',N'Pioglitazone',N'30mg',N'Viên',60,'2028-11-30',1800),
(N'Tamsulosin',N'Tamsulosin hydrochloride',N'0.4mg',N'Viên',60,'2028-12-31',2500),
(N'Finasteride',N'Finasteride',N'5mg',N'Viên',60,'2028-10-31',2200),
(N'Nitrofurantoin',N'Nitrofurantoin',N'100mg',N'Viên',80,'2028-11-30',1000),
(N'Ciprofloxacin',N'Ciprofloxacin',N'500mg',N'Viên',60,'2028-12-31',1800),
(N'Clarithromycin',N'Clarithromycin',N'500mg',N'Viên',60,'2028-10-31',4500),
(N'Fluconazole',N'Fluconazole',N'150mg',N'Viên',60,'2028-11-30',3500),
(N'Nystatin',N'Nystatin',N'100000 IU',N'Viên',80,'2028-12-31',700),
(N'Miconazole 2%',N'Miconazole nitrate',N'2%, 15g',N'Tuýp',40,'2028-09-30',12000),
(N'Fusidic acid 2%',N'Fusidic acid',N'2%, 5g',N'Tuýp',40,'2028-10-31',18000),
(N'Povidone iodine 10%',N'Povidone iodine',N'10%',N'Chai',40,'2028-12-31',18000),
(N'Carboxymethylcellulose 0.5%',N'Carboxymethylcellulose sodium',N'0.5%, 10ml',N'Lọ',50,'2028-11-30',22000),
(N'Xylometazoline 0.1%',N'Xylometazoline hydrochloride',N'0.1%, 10ml',N'Lọ',50,'2028-12-31',18000),
(N'Calamine lotion',N'Calamine',N'8%, 100ml',N'Chai',40,'2028-10-31',18000),
(N'Vitamin B1',N'Thiamine',N'100mg',N'Viên',100,'2028-12-31',500),
(N'Vitamin B6',N'Pyridoxine',N'50mg',N'Viên',100,'2028-11-30',500),
(N'Vitamin B12',N'Cyanocobalamin',N'500mcg',N'Viên',100,'2028-12-31',700),
(N'Iron polymaltose',N'Iron polymaltose',N'50mg/5ml',N'Chai',40,'2028-10-31',45000),
(N'Calcium carbonate + Vitamin D3',N'Calcium carbonate + cholecalciferol',N'500mg + 400 IU',N'Viên',100,'2028-12-31',1500),
(N'ORS sodium chloride',N'Glucose + electrolytes',N'27.9g',N'Gói',100,'2028-11-30',3500);

/* Repair demo rows written by sqlcmd with a non-UTF-8 input code page; keep current stock levels. */
UPDATE t
SET TenThuoc=d.TenThuoc, HoatChat=d.HoatChat, HamLuong=d.HamLuong, DonViTinh=d.DonViTinh, DonGia=d.DonGia
FROM dbo.Thuoc t
JOIN @DemoThuoc d
  ON t.TenThuoc=d.TenThuoc AND t.HamLuong=d.HamLuong AND t.DonViTinh=d.DonViTinh
WHERE t.TenThuoc LIKE N'%Ã%' OR t.TenThuoc LIKE N'%Ä%' OR t.TenThuoc LIKE N'%á%' OR t.TenThuoc LIKE N'%?%' OR t.TenThuoc LIKE N'%�%'
   OR t.HoatChat LIKE N'%Ã%' OR t.HoatChat LIKE N'%Ä%' OR t.HoatChat LIKE N'%á%' OR t.HoatChat LIKE N'%?%' OR t.HoatChat LIKE N'%�%'
   OR t.DonViTinh LIKE N'%Ã%' OR t.DonViTinh LIKE N'%Ä%' OR t.DonViTinh LIKE N'%á%' OR t.DonViTinh LIKE N'%?%' OR t.DonViTinh LIKE N'%�%';

INSERT dbo.Thuoc(TenThuoc,HoatChat,HamLuong,DonViTinh,SoLuongTon,HanSuDung,DonGia)
SELECT d.TenThuoc,d.HoatChat,d.HamLuong,d.DonViTinh,d.SoLuongTon,d.HanSuDung,d.DonGia
FROM @DemoThuoc d
WHERE NOT EXISTS(SELECT 1 FROM dbo.Thuoc t WHERE t.TenThuoc=d.TenThuoc AND ISNULL(t.HamLuong,N'')=ISNULL(d.HamLuong,N'') AND t.DonViTinh=d.DonViTinh);
INSERT dbo.KhoThuoc(MaThuoc,SoLuongTon,HanSuDung,DonGiaNhap)
SELECT t.MaThuoc,t.SoLuongTon,t.HanSuDung,t.DonGia
FROM dbo.Thuoc t
WHERE NOT EXISTS(SELECT 1 FROM dbo.KhoThuoc k WHERE k.MaThuoc=t.MaThuoc);

;WITH DemoDrugRows AS
(
    SELECT t.MaThuoc,
           ROW_NUMBER() OVER(PARTITION BY d.TenThuoc,d.HamLuong,d.DonViTinh ORDER BY t.MaThuoc) AS DuplicateNo
    FROM dbo.Thuoc t
    JOIN @DemoThuoc d ON d.TenThuoc=t.TenThuoc AND d.HamLuong=t.HamLuong AND d.DonViTinh=t.DonViTinh
)
UPDATE t SET DangHoatDong=0
FROM dbo.Thuoc t
JOIN DemoDrugRows d ON d.MaThuoc=t.MaThuoc
WHERE d.DuplicateNo>1 AND t.DangHoatDong=1;
UPDATE dbo.Thuoc SET DangHoatDong=0
WHERE TenThuoc IN (N'Dapagliflozin',N'Rosuvastatin',N'Clopidogrel') AND DangHoatDong=1;
GO

/* Seed 2,000 patient profiles with varied stable Vietnamese names. */
;WITH Numbers AS (SELECT TOP(2000) ROW_NUMBER() OVER(ORDER BY a.object_id,b.object_id) AS So FROM sys.all_objects a CROSS JOIN sys.all_objects b)
INSERT dbo.BenhNhan(HoTen,NgaySinh,GioiTinh,SoDienThoai,Email,DiaChi,TienSu,DiUng)
SELECT CONCAT(
           CASE (n.So-1)%20 WHEN 0 THEN N'Nguyễn' WHEN 1 THEN N'Trần' WHEN 2 THEN N'Lê' WHEN 3 THEN N'Phạm' WHEN 4 THEN N'Hoàng' WHEN 5 THEN N'Vũ' WHEN 6 THEN N'Võ' WHEN 7 THEN N'Đặng' WHEN 8 THEN N'Bùi' WHEN 9 THEN N'Đỗ' WHEN 10 THEN N'Hồ' WHEN 11 THEN N'Ngô' WHEN 12 THEN N'Dương' WHEN 13 THEN N'Lý' WHEN 14 THEN N'Mai' WHEN 15 THEN N'Đinh' WHEN 16 THEN N'Cao' WHEN 17 THEN N'Tạ' WHEN 18 THEN N'Phan' ELSE N'Huỳnh' END,
           N' ',
           CASE WHEN n.So%2=0 THEN CASE (n.So-1)%12 WHEN 0 THEN N'Thị' WHEN 1 THEN N'Ngọc' WHEN 2 THEN N'Thu' WHEN 3 THEN N'Thanh' WHEN 4 THEN N'Kim' WHEN 5 THEN N'Mỹ' WHEN 6 THEN N'Hồng' WHEN 7 THEN N'Bích' WHEN 8 THEN N'Hoài' WHEN 9 THEN N'Phương' WHEN 10 THEN N'Như' ELSE N'Khánh' END
                ELSE CASE (n.So-1)%12 WHEN 0 THEN N'Văn' WHEN 1 THEN N'Minh' WHEN 2 THEN N'Hoàng' WHEN 3 THEN N'Đức' WHEN 4 THEN N'Quang' WHEN 5 THEN N'Quốc' WHEN 6 THEN N'Hữu' WHEN 7 THEN N'Thành' WHEN 8 THEN N'Gia' WHEN 9 THEN N'Bảo' WHEN 10 THEN N'Tuấn' ELSE N'Anh' END END,
           N' ',
           CASE WHEN n.So%2=0 THEN CASE (n.So-1)%12 WHEN 0 THEN N'An' WHEN 1 THEN N'Bình' WHEN 2 THEN N'Chi' WHEN 3 THEN N'Hà' WHEN 4 THEN N'Hương' WHEN 5 THEN N'Linh' WHEN 6 THEN N'Mai' WHEN 7 THEN N'Ngân' WHEN 8 THEN N'Nhi' WHEN 9 THEN N'Trang' WHEN 10 THEN N'Thảo' ELSE N'Vy' END
                ELSE CASE (n.So-1)%12 WHEN 0 THEN N'An' WHEN 1 THEN N'Bình' WHEN 2 THEN N'Khánh' WHEN 3 THEN N'Duy' WHEN 4 THEN N'Huy' WHEN 5 THEN N'Khang' WHEN 6 THEN N'Long' WHEN 7 THEN N'Nam' WHEN 8 THEN N'Phúc' WHEN 9 THEN N'Quân' WHEN 10 THEN N'Khải' ELSE N'Hải' END END),
       DATEADD(DAY,-((n.So*37)%18000),CONVERT(DATE,'2025-01-01')),
       CASE WHEN n.So%2=0 THEN N'Nữ' ELSE N'Nam' END,
       CONCAT('0999',RIGHT(CONCAT('000000',n.So),6)),CONCAT('demo',n.So,'@phongkham.local'),
       CONCAT(N'Địa chỉ demo số ',n.So),IIF(n.So%5=0,N'Tiền sử tăng huyết áp',N'Không có'),IIF(n.So%7=0,N'Dị ứng thuốc',N'Không có')
FROM Numbers n
WHERE NOT EXISTS(SELECT 1 FROM dbo.BenhNhan b WHERE b.SoDienThoai=CONCAT('0999',RIGHT(CONCAT('000000',n.So),6)));
GO

/* Repair existing demo patient names after older runs used the wrong console code page. */
;WITH Numbers AS
(
    SELECT TOP(2000) ROW_NUMBER() OVER(ORDER BY a.object_id,b.object_id) AS So
    FROM sys.all_objects a CROSS JOIN sys.all_objects b
), DemoNames AS
(
    SELECT CONCAT(
        CASE (So-1)%20 WHEN 0 THEN N'Nguyễn' WHEN 1 THEN N'Trần' WHEN 2 THEN N'Lê' WHEN 3 THEN N'Phạm' WHEN 4 THEN N'Hoàng' WHEN 5 THEN N'Vũ' WHEN 6 THEN N'Võ' WHEN 7 THEN N'Đặng' WHEN 8 THEN N'Bùi' WHEN 9 THEN N'Đỗ' WHEN 10 THEN N'Hồ' WHEN 11 THEN N'Ngô' WHEN 12 THEN N'Dương' WHEN 13 THEN N'Lý' WHEN 14 THEN N'Mai' WHEN 15 THEN N'Đinh' WHEN 16 THEN N'Cao' WHEN 17 THEN N'Tạ' WHEN 18 THEN N'Phan' ELSE N'Huỳnh' END,
        N' ',
        CASE WHEN So%2=0 THEN CASE (So-1)%12 WHEN 0 THEN N'Thị' WHEN 1 THEN N'Ngọc' WHEN 2 THEN N'Thu' WHEN 3 THEN N'Thanh' WHEN 4 THEN N'Kim' WHEN 5 THEN N'Mỹ' WHEN 6 THEN N'Hồng' WHEN 7 THEN N'Bích' WHEN 8 THEN N'Hoài' WHEN 9 THEN N'Phương' WHEN 10 THEN N'Như' ELSE N'Khánh' END ELSE CASE (So-1)%12 WHEN 0 THEN N'Văn' WHEN 1 THEN N'Minh' WHEN 2 THEN N'Hoàng' WHEN 3 THEN N'Đức' WHEN 4 THEN N'Quang' WHEN 5 THEN N'Quốc' WHEN 6 THEN N'Hữu' WHEN 7 THEN N'Thành' WHEN 8 THEN N'Gia' WHEN 9 THEN N'Bảo' WHEN 10 THEN N'Tuấn' ELSE N'Anh' END END,
        N' ',
        CASE WHEN So%2=0 THEN CASE (So-1)%12 WHEN 0 THEN N'An' WHEN 1 THEN N'Bình' WHEN 2 THEN N'Chi' WHEN 3 THEN N'Hà' WHEN 4 THEN N'Hương' WHEN 5 THEN N'Linh' WHEN 6 THEN N'Mai' WHEN 7 THEN N'Ngân' WHEN 8 THEN N'Nhi' WHEN 9 THEN N'Trang' WHEN 10 THEN N'Thảo' ELSE N'Vy' END ELSE CASE (So-1)%12 WHEN 0 THEN N'An' WHEN 1 THEN N'Bình' WHEN 2 THEN N'Khánh' WHEN 3 THEN N'Duy' WHEN 4 THEN N'Huy' WHEN 5 THEN N'Khang' WHEN 6 THEN N'Long' WHEN 7 THEN N'Nam' WHEN 8 THEN N'Phúc' WHEN 9 THEN N'Quân' WHEN 10 THEN N'Khải' ELSE N'Hải' END END) AS HoTen,
        CONCAT('0999',RIGHT(CONCAT('000000',So),6)) AS SoDienThoai
    FROM Numbers
)
UPDATE b SET HoTen=d.HoTen
FROM dbo.BenhNhan b JOIN DemoNames d ON d.SoDienThoai=b.SoDienThoai
WHERE b.SoDienThoai LIKE '0999%';

UPDATE t SET HoTen=b.HoTen
FROM dbo.TaiKhoan t JOIN dbo.BenhNhan b ON b.MaTaiKhoan=t.MaTaiKhoan
WHERE b.SoDienThoai LIKE '0999%';
GO

/* Seeded demo accounts use the demo credential; rerunning the seed updates their password hash. */
DECLARE @DemoHash VARCHAR(255)='pbkdf2-sha256$210000$kRwJQ8okWMfzox5CbQp2kg==$I1AuYMJuIebXnPEuniYFJJd80zhI14TsXPCPccxjU/Y=';
DECLARE @TaiKhoanDemo TABLE(MaTaiKhoan NVARCHAR(20),TenDangNhap VARCHAR(50),HoTen NVARCHAR(150),Email VARCHAR(150),SoDienThoai VARCHAR(20),TenVaiTro NVARCHAR(50));
INSERT @TaiKhoanDemo VALUES
(N'TK000001','admin',N'Quản trị viên','admin@phongkham.local','0900000010',N'Admin'),
(N'TK000002','ha.tran',N'Trần Thu Hà','ha.tran@phongkham.local','0900000002',N'Lễ tân'),
(N'TK000003','minh.nguyen',N'Nguyễn Minh','minh.nguyen@phongkham.local','0900000003',N'Bác sĩ'),
(N'TK000004','nam.le',N'Lê Hoàng Nam','nam.le@phongkham.local','0900000004',N'Bác sĩ'),
(N'TK000005','lan.pham',N'Phạm Thị Lan','lan.pham@phongkham.local','0900000005',N'Dược sĩ'),
(N'TK000006','huy.do',N'Đỗ Quang Huy','huy.do@phongkham.local','0900000006',N'Bệnh nhân'),
(N'TK000007','mai.vu',N'Vũ Ngọc Mai','mai.vu@phongkham.local','0900000007',N'Bệnh nhân'),
(N'TK000008','anh.hoang',N'Hoàng Đức Anh','anh.hoang@phongkham.local','0900000008',N'Bệnh nhân'),
(N'TK000009','linh.bui',N'Bùi Khánh Linh','linh.bui@phongkham.local','0900000009',N'Bệnh nhân'),
(N'TK000010','vy.vo',N'Võ Thanh Vy','vy.vo@phongkham.local','0900000099',N'Lễ tân'),
(N'TK000011','thu.dang',N'Đặng Hoài Thu','thu.dang@phongkham.local','0900000011',N'Lễ tân'),
(N'TK000012','ha.le',N'Lê Thu Hà','ha.le@phongkham.local','0900000012',N'Bác sĩ'),
(N'TK000013','bao.vo',N'Võ Quốc Bảo','bao.vo@phongkham.local','0900000013',N'Bác sĩ'),
(N'TK000014','huong.nguyen',N'Nguyễn Hương','huong.nguyen@phongkham.local','0900000014',N'Dược sĩ'),
(N'TK000015','hoang.tran',N'Trần Hoàng','hoang.tran@phongkham.local','0900000015',N'Dược sĩ'),
(N'TK000016','quang.tran',N'Trần Quang Minh','quang.tran@phongkham.local','0900000016',N'Bác sĩ'),
(N'TK000017','linh.pham',N'Phạm Thanh Linh','linh.pham@phongkham.local','0900000017',N'Bác sĩ'),
(N'TK000018','tuan.nguyen',N'Nguyễn Anh Tuấn','tuan.nguyen@phongkham.local','0900000018',N'Bác sĩ'),
(N'TK000019','thao.le',N'Lê Minh Thảo','thao.le@phongkham.local','0900000019',N'Bác sĩ'),
(N'TK000020','khanh.vo',N'Võ Hoàng Khánh','khanh.vo@phongkham.local','0900000020',N'Bác sĩ'),
(N'TK000021','my.dang',N'Đặng Ngọc Mỹ','my.dang@phongkham.local','0900000021',N'Bác sĩ'),
(N'TK000022','duc.bui',N'Bùi Đức Huy','duc.bui@phongkham.local','0900000022',N'Bác sĩ'),
(N'TK000023','mai.ngo',N'Ngô Phương Mai','mai.ngo@phongkham.local','0900000023',N'Bác sĩ'),
(N'TK000024','hoai.nguyen',N'Nguyễn Hoài An','hoai.nguyen@phongkham.local','0900000024',N'Bác sĩ'),
(N'TK000025','nhat.pham',N'Phạm Minh Nhật','nhat.pham@phongkham.local','0900000025',N'Bác sĩ'),
(N'TK000026','anh.vo',N'Võ Thu Anh','anh.vo@phongkham.local','0900000026',N'Bác sĩ'),
(N'TK000027','phuong.ho',N'Hồ Thanh Phương','phuong.ho@phongkham.local','0900000027',N'Bác sĩ'),
(N'TK000028','hanh.do',N'Đỗ Thu Hạnh','hanh.do@phongkham.local','0900000028',N'Lễ tân'),
(N'TK000029','tien.nguyen',N'Nguyễn Bảo Tiên','tien.nguyen@phongkham.local','0900000029',N'Lễ tân'),
(N'TK000030','chau.tran',N'Trần Ngọc Châu','chau.tran@phongkham.local','0900000030',N'Lễ tân'),
(N'TK000031','minh.le',N'Lê Hồng Minh','minh.le@phongkham.local','0900000031',N'Lễ tân'),
(N'TK000032','thuy.pham',N'Phạm Thu Thủy','thuy.pham@phongkham.local','0900000032',N'Lễ tân'),
(N'TK000033','khoa.pham',N'Phạm Minh Khoa','khoa.pham@phongkham.local','0900000033',N'Dược sĩ'),
(N'TK000034','yen.tran',N'Trần Ngọc Yến','yen.tran@phongkham.local','0900000034',N'Dược sĩ'),
(N'TK000035','phuc.nguyen',N'Nguyễn Đức Phúc','phuc.nguyen@phongkham.local','0900000035',N'Dược sĩ'),
(N'TK000036','ngan.bui',N'Bùi Ngọc Ngân','ngan.bui@phongkham.local','0900000036',N'Dược sĩ'),
(N'TK000037','hoa.le',N'Lê Thanh Hoa','hoa.le@phongkham.local','0900000037',N'Dược sĩ');
INSERT dbo.TaiKhoan(MaTaiKhoan,TenDangNhap,MatKhau,MaVaiTro,HoTen,Email,SoDienThoai)
SELECT d.MaTaiKhoan,d.TenDangNhap,@DemoHash,v.MaVaiTro,d.HoTen,d.Email,d.SoDienThoai
FROM @TaiKhoanDemo d JOIN dbo.VaiTro v ON v.TenVaiTro=d.TenVaiTro
WHERE NOT EXISTS(SELECT 1 FROM dbo.TaiKhoan t WHERE t.MaTaiKhoan=d.MaTaiKhoan OR t.TenDangNhap=d.TenDangNhap OR t.Email=d.Email);

UPDATE t SET MatKhau=@DemoHash
FROM dbo.TaiKhoan t
JOIN @TaiKhoanDemo d ON d.MaTaiKhoan=t.MaTaiKhoan
    AND d.TenDangNhap=t.TenDangNhap AND d.Email=t.Email;

UPDATE t SET HoTen=d.HoTen, SoDienThoai=d.SoDienThoai
FROM dbo.TaiKhoan t
JOIN @TaiKhoanDemo d ON d.MaTaiKhoan=t.MaTaiKhoan
WHERE t.HoTen<>d.HoTen OR ISNULL(t.SoDienThoai,'')<>ISNULL(d.SoDienThoai,'');

/* Keep a few staff accounts disabled so role/status filters have both values. */
UPDATE t SET DangHoatDong=0
FROM dbo.TaiKhoan t
JOIN @TaiKhoanDemo d ON d.MaTaiKhoan=t.MaTaiKhoan
WHERE d.MaTaiKhoan IN (N'TK000032',N'TK000036')
  AND t.TenDangNhap=d.TenDangNhap AND t.Email=d.Email;

/* Add employee profile values for staff search (position, department and hire date). */
;WITH EmployeeSource AS
(
    SELECT t.MaTaiKhoan, v.TenVaiTro,
           ROW_NUMBER() OVER(ORDER BY t.MaTaiKhoan) AS EmployeeNo
    FROM dbo.TaiKhoan t
    JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
    JOIN @TaiKhoanDemo demo ON demo.MaTaiKhoan=t.MaTaiKhoan
        AND demo.TenDangNhap=t.TenDangNhap AND demo.Email=t.Email
    WHERE v.TenVaiTro<>N'Bệnh nhân'
)
INSERT dbo.NhanVien(MaNhanVien,MaTaiKhoan,ChucDanh,BoPhan,NgayVaoLam,DangLamViec)
SELECT CONCAT(N'NVDEMO',RIGHT(s.MaTaiKhoan,6)),s.MaTaiKhoan,
       CASE s.TenVaiTro WHEN N'Admin' THEN N'Quản trị viên' ELSE s.TenVaiTro END,
       CASE s.TenVaiTro WHEN N'Bác sĩ' THEN N'Khám bệnh'
                        WHEN N'Dược sĩ' THEN N'Dược - Nhà thuốc'
                        WHEN N'Lễ tân' THEN N'Tiếp đón - Thu phí'
                        ELSE N'Điều hành' END,
       DATEADD(DAY,-((s.EmployeeNo*31)%3650),CONVERT(DATE,SYSUTCDATETIME())),t.DangHoatDong
FROM EmployeeSource s
JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=s.MaTaiKhoan
WHERE NOT EXISTS(SELECT 1 FROM dbo.NhanVien nv
                 WHERE nv.MaTaiKhoan=s.MaTaiKhoan OR nv.MaNhanVien=CONCAT(N'NVDEMO',RIGHT(s.MaTaiKhoan,6)));

;WITH EmployeeSource AS
(
    SELECT t.MaTaiKhoan, v.TenVaiTro,
           ROW_NUMBER() OVER(ORDER BY t.MaTaiKhoan) AS EmployeeNo
    FROM dbo.TaiKhoan t
    JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro
    JOIN @TaiKhoanDemo demo ON demo.MaTaiKhoan=t.MaTaiKhoan
        AND demo.TenDangNhap=t.TenDangNhap AND demo.Email=t.Email
    WHERE v.TenVaiTro<>N'Bệnh nhân'
)
UPDATE nv
SET ChucDanh=CASE s.TenVaiTro WHEN N'Admin' THEN N'Quản trị viên' ELSE s.TenVaiTro END,
    BoPhan=CASE s.TenVaiTro WHEN N'Bác sĩ' THEN N'Khám bệnh'
                            WHEN N'Dược sĩ' THEN N'Dược - Nhà thuốc'
                            WHEN N'Lễ tân' THEN N'Tiếp đón - Thu phí'
                            ELSE N'Điều hành' END,
    NgayVaoLam=DATEADD(DAY,-((s.EmployeeNo*31)%3650),CONVERT(DATE,SYSUTCDATETIME())),
    DangLamViec=t.DangHoatDong
FROM dbo.NhanVien nv
JOIN EmployeeSource s ON s.MaTaiKhoan=nv.MaTaiKhoan
JOIN dbo.TaiKhoan t ON t.MaTaiKhoan=s.MaTaiKhoan;

;WITH PatientAccounts AS (SELECT MaTaiKhoan,ROW_NUMBER() OVER(ORDER BY MaTaiKhoan) AS No FROM dbo.TaiKhoan WHERE MaVaiTro=(SELECT MaVaiTro FROM dbo.VaiTro WHERE TenVaiTro=N'Bệnh nhân')),
DemoPatients AS (SELECT MaBenhNhan,ROW_NUMBER() OVER(ORDER BY MaBenhNhan) AS No FROM dbo.BenhNhan WHERE SoDienThoai LIKE '0999%')
UPDATE b SET MaTaiKhoan=a.MaTaiKhoan FROM dbo.BenhNhan b JOIN DemoPatients p ON p.MaBenhNhan=b.MaBenhNhan
JOIN PatientAccounts a ON a.No=p.No WHERE p.No<=4 AND b.MaTaiKhoan IS NULL;

;WITH DemoPatients AS (SELECT MaBenhNhan,HoTen,Email,SoDienThoai,ROW_NUMBER() OVER(ORDER BY MaBenhNhan) AS No FROM dbo.BenhNhan WHERE SoDienThoai LIKE '0999%')
INSERT dbo.TaiKhoan(MaTaiKhoan,TenDangNhap,MatKhau,MaVaiTro,HoTen,Email,SoDienThoai)
SELECT CONCAT(N'TKV',RIGHT(CONCAT(N'000000',p.No),6)),CONCAT('demo.patient.',RIGHT(CONCAT('0000',p.No),4)),@DemoHash,
       (SELECT MaVaiTro FROM dbo.VaiTro WHERE TenVaiTro=N'Bệnh nhân'),p.HoTen,p.Email,p.SoDienThoai
FROM DemoPatients p WHERE p.No>4 AND NOT EXISTS(SELECT 1 FROM dbo.TaiKhoan t WHERE t.MaTaiKhoan=CONCAT(N'TKV',RIGHT(CONCAT(N'000000',p.No),6)) OR t.TenDangNhap=CONCAT('demo.patient.',RIGHT(CONCAT('0000',p.No),4)));
UPDATE t SET MatKhau=@DemoHash
FROM dbo.TaiKhoan t
JOIN dbo.BenhNhan b ON b.MaTaiKhoan=t.MaTaiKhoan
WHERE t.MaTaiKhoan LIKE N'TKV%'
  AND t.TenDangNhap LIKE 'demo.patient.%'
  AND b.SoDienThoai LIKE '0999%';
;WITH DemoPatients AS (SELECT MaBenhNhan,HoTen,Email,SoDienThoai,ROW_NUMBER() OVER(ORDER BY MaBenhNhan) AS No FROM dbo.BenhNhan WHERE SoDienThoai LIKE '0999%')
UPDATE t SET HoTen=p.HoTen,Email=p.Email,SoDienThoai=p.SoDienThoai
FROM dbo.TaiKhoan t JOIN DemoPatients p ON t.MaTaiKhoan=CONCAT(N'TKV',RIGHT(CONCAT(N'000000',p.No),6)) WHERE p.No>4;
UPDATE t SET HoTen=b.HoTen FROM dbo.TaiKhoan t JOIN dbo.BenhNhan b ON b.MaTaiKhoan=t.MaTaiKhoan WHERE b.SoDienThoai LIKE '0999%';
GO

;WITH P AS (SELECT MaBenhNhan,ROW_NUMBER() OVER(ORDER BY MaBenhNhan) AS So FROM dbo.BenhNhan WHERE SoDienThoai LIKE '0999%')
INSERT dbo.LichHen(MaBenhNhan,BacSi,ChuyenKhoa,ThoiGianHen,LyDoKham,TrangThai)
SELECT p.MaBenhNhan,
       CASE (p.So-1)%16
           WHEN 0 THEN N'BS. Nguyễn Minh' WHEN 1 THEN N'BS. Lê Hoàng Nam'
           WHEN 2 THEN N'BS. Lê Thu Hà' WHEN 3 THEN N'BS. Võ Quốc Bảo'
           WHEN 4 THEN N'BS. Trần Quang Minh' WHEN 5 THEN N'BS. Phạm Thanh Linh'
           WHEN 6 THEN N'BS. Nguyễn Anh Tuấn' WHEN 7 THEN N'BS. Lê Minh Thảo'
           WHEN 8 THEN N'BS. Võ Hoàng Khánh' WHEN 9 THEN N'BS. Đặng Ngọc Mỹ'
           WHEN 10 THEN N'BS. Bùi Đức Huy' WHEN 11 THEN N'BS. Ngô Phương Mai'
           WHEN 12 THEN N'BS. Nguyễn Hoài An' WHEN 13 THEN N'BS. Phạm Minh Nhật'
           WHEN 14 THEN N'BS. Võ Thu Anh' ELSE N'BS. Hồ Thanh Phương'
       END,
       IIF(p.So%2=0,N'Nội tổng quát',N'Tai mũi họng'),
       DATEADD(DAY,p.So%30+1,CONVERT(DATE,SYSUTCDATETIME())),N'Khám định kỳ',N'Đã xác nhận'
FROM P p WHERE NOT EXISTS(SELECT 1 FROM dbo.LichHen h WHERE h.MaBenhNhan=p.MaBenhNhan AND h.DaXoa=0);
GO
;WITH DoctorRoster AS
(
    SELECT DoctorNo,DoctorName FROM (VALUES
        (1,N'BS. Nguyễn Minh'),(2,N'BS. Lê Hoàng Nam'),(3,N'BS. Lê Thu Hà'),(4,N'BS. Võ Quốc Bảo'),
        (5,N'BS. Trần Quang Minh'),(6,N'BS. Phạm Thanh Linh'),(7,N'BS. Nguyễn Anh Tuấn'),(8,N'BS. Lê Minh Thảo'),
        (9,N'BS. Võ Hoàng Khánh'),(10,N'BS. Đặng Ngọc Mỹ'),(11,N'BS. Bùi Đức Huy'),(12,N'BS. Ngô Phương Mai'),
        (13,N'BS. Nguyễn Hoài An'),(14,N'BS. Phạm Minh Nhật'),(15,N'BS. Võ Thu Anh'),(16,N'BS. Hồ Thanh Phương')
    ) AS Doctors(DoctorNo,DoctorName)
), DemoAppointmentNumbers AS
(
    SELECT h.MaLichHen,ROW_NUMBER() OVER(ORDER BY h.MaLichHen) AS Number
    FROM dbo.LichHen h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan=h.MaBenhNhan
    WHERE h.DaXoa=0 AND b.SoDienThoai LIKE '0999%'
)
UPDATE h SET BacSi=d.DoctorName
FROM dbo.LichHen h
JOIN DemoAppointmentNumbers n ON n.MaLichHen=h.MaLichHen
JOIN DoctorRoster d ON d.DoctorNo=((n.Number-1)%16)+1
WHERE h.BacSi<>d.DoctorName;
GO
;WITH H AS (SELECT h.MaLichHen,h.MaBenhNhan,h.BacSi,ROW_NUMBER() OVER(ORDER BY h.MaLichHen) AS So FROM dbo.LichHen h JOIN dbo.BenhNhan b ON b.MaBenhNhan=h.MaBenhNhan WHERE b.SoDienThoai LIKE '0999%' AND h.DaXoa=0)
INSERT dbo.LanKham(MaBenhNhan,MaLichHen,BacSi,TrieuChung,ChanDoan,Mach,HuyetAp,NhietDo,LoiDan,TrangThai)
SELECT h.MaBenhNhan,h.MaLichHen,h.BacSi,IIF(h.So%2=0,N'Đau đầu, mệt mỏi nhẹ',N'Ho, đau họng'),IIF(h.So%2=0,N'Cảm cúm thông thường',N'Viêm họng cấp'),70+h.So%15,N'120/80',36.5+(h.So%4)*0.1,N'Nghỉ ngơi và uống đủ nước',N'Hoàn thành'
FROM H h WHERE NOT EXISTS(SELECT 1 FROM dbo.LanKham k WHERE k.MaLichHen=h.MaLichHen);
GO
UPDATE k SET BacSi=h.BacSi
FROM dbo.LanKham k
JOIN dbo.LichHen h ON h.MaLichHen=k.MaLichHen
JOIN dbo.BenhNhan b ON b.MaBenhNhan=k.MaBenhNhan
WHERE k.DaXoa=0 AND h.DaXoa=0 AND b.SoDienThoai LIKE '0999%'
  AND k.BacSi<>h.BacSi;
GO
;WITH K AS (SELECT k.MaLanKham,k.MaBenhNhan,k.BacSi,k.ChanDoan,ROW_NUMBER() OVER(ORDER BY k.MaLanKham) AS So FROM dbo.LanKham k JOIN dbo.BenhNhan b ON b.MaBenhNhan=k.MaBenhNhan WHERE b.SoDienThoai LIKE '0999%' AND k.TrangThai=N'Hoàn thành')
INSERT dbo.DonThuoc(MaLanKham,MaBenhNhan,BacSi,ChanDoan,LoiDan,TrangThai)
SELECT k.MaLanKham,k.MaBenhNhan,k.BacSi,k.ChanDoan,N'Dùng thuốc đúng liều theo hướng dẫn, tái khám khi cần',N'Chờ cấp phát'
FROM K k WHERE NOT EXISTS(SELECT 1 FROM dbo.DonThuoc d WHERE d.MaLanKham=k.MaLanKham AND d.DaXoa=0);
GO
-- Đơn ở trạng thái chờ/đã cấp phát bắt buộc đã được bác sĩ xác nhận.
UPDATE dbo.DonThuoc
SET DaXacNhan=1
WHERE DaXoa=0 AND TrangThai IN (N'Chờ cấp phát',N'Đã cấp phát') AND DaXacNhan=0;
GO
;WITH D AS (SELECT MaThuoc,ROW_NUMBER() OVER(ORDER BY MaThuoc) AS So FROM dbo.Thuoc WHERE DangHoatDong=1),
N AS (SELECT COUNT(*) AS Cnt FROM dbo.Thuoc WHERE DangHoatDong=1),
R AS (SELECT d.MaDonThuoc,ROW_NUMBER() OVER(ORDER BY d.MaDonThuoc) AS So FROM dbo.DonThuoc d JOIN dbo.BenhNhan b ON b.MaBenhNhan=d.MaBenhNhan WHERE b.SoDienThoai LIKE '0999%' AND d.DaXoa=0)
INSERT dbo.ChiTietDonThuoc(MaDonThuoc,MaThuoc,SoLuong,LieuDung,DuongDung,SoNgayDung)
SELECT r.MaDonThuoc,d.MaThuoc,5,N'1 viên x 2 lần/ngày',N'Uống sau ăn',5 FROM R r CROSS JOIN N JOIN D d ON d.So=((r.So-1)%NULLIF(N.Cnt,0))+1
WHERE NOT EXISTS(SELECT 1 FROM dbo.ChiTietDonThuoc c WHERE c.MaDonThuoc=r.MaDonThuoc);
GO
;WITH K AS (SELECT d.MaDonThuoc,d.MaBenhNhan,d.MaLanKham,ROW_NUMBER() OVER(ORDER BY d.MaDonThuoc) AS So,ISNULL(SUM(c.SoLuong*t.DonGia),0) AS TienThuoc
 FROM dbo.DonThuoc d JOIN dbo.BenhNhan b ON b.MaBenhNhan=d.MaBenhNhan LEFT JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc=d.MaDonThuoc LEFT JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc
 WHERE b.SoDienThoai LIKE '0999%' AND d.DaXoa=0 GROUP BY d.MaDonThuoc,d.MaBenhNhan,d.MaLanKham)
INSERT dbo.HoaDon(MaBenhNhan,MaLanKham,TienKham,TienThuoc,TienDichVu,PhuongThucThanhToan,TrangThai)
SELECT k.MaBenhNhan,k.MaLanKham,COALESCE((SELECT TOP(1) DonGia FROM dbo.DichVu WHERE TenDichVu=N'Khám tổng quát' AND DangHoatDong=1 ORDER BY MaDichVu),0),k.TienThuoc,0,
       IIF(k.So%4=0,N'Tiền mặt',NULL),
       IIF(k.So%4=0,N'Đã thanh toán',N'Chưa thanh toán')
FROM K k WHERE k.So%2=0 AND NOT EXISTS(SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham=k.MaLanKham AND h.DaXoa=0);
GO
INSERT dbo.HoaDonChiTiet(MaHoaDon,MaThuoc,LoaiKhoanThu,NoiDung,SoLuong,DonGia)
SELECT h.MaHoaDon,c.MaThuoc,N'THUOC',LEFT(CONCAT(t.TenThuoc,N' ',t.HamLuong,N' · ',c.LieuDung,N' · ',c.DuongDung),300),c.SoLuong,t.DonGia
FROM dbo.HoaDon h
JOIN dbo.DonThuoc d ON d.MaLanKham=h.MaLanKham AND d.DaXoa=0
JOIN dbo.BenhNhan b ON b.MaBenhNhan=d.MaBenhNhan AND b.SoDienThoai LIKE '0999%'
JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc=d.MaDonThuoc
JOIN dbo.Thuoc t ON t.MaThuoc=c.MaThuoc
WHERE h.DaXoa=0 AND NOT EXISTS(SELECT 1 FROM dbo.HoaDonChiTiet x WHERE x.MaHoaDon=h.MaHoaDon AND x.MaThuoc=c.MaThuoc);
GO

IF NOT EXISTS(SELECT 1 FROM dbo.DichVu)
    INSERT dbo.DichVu(TenDichVu,NhomDichVu,DonGia) VALUES (N'Khám tổng quát',N'Khám bệnh',150000),(N'Xét nghiệm máu',N'Cận lâm sàng',120000),(N'Điện tim',N'Cận lâm sàng',90000),(N'Siêu âm ổ bụng',N'Chẩn đoán hình ảnh',250000);
GO

/* Seed specialty tariffs from the configurable consultation service price. */
DECLARE @BaseExamFee DECIMAL(18,2);
SELECT TOP(1) @BaseExamFee=DonGia FROM dbo.DichVu WHERE TenDichVu=N'Khám tổng quát' AND DangHoatDong=1 ORDER BY MaDichVu;
IF @BaseExamFee IS NOT NULL
BEGIN
    INSERT dbo.BangGiaKham(ChuyenKhoa,DonGia)
    SELECT DISTINCT l.ChuyenKhoa,@BaseExamFee FROM dbo.LichHen l
    WHERE NULLIF(LTRIM(RTRIM(l.ChuyenKhoa)),N'') IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM dbo.BangGiaKham g WHERE g.BacSi IS NULL AND g.ChuyenKhoa=l.ChuyenKhoa AND g.DangApDung=1);
    IF NOT EXISTS(SELECT 1 FROM dbo.BangGiaKham
                  WHERE BacSi IS NULL AND ChuyenKhoa=N'Khách vãng lai' AND DangApDung=1)
        INSERT dbo.BangGiaKham(ChuyenKhoa,DonGia) VALUES(N'Khách vãng lai',@BaseExamFee);
END;
GO

/* Keep names realistic on synthetic demo profiles from older seed versions; never touch non-demo patients. */
;WITH Ho AS
(
    SELECT Ho FROM (VALUES
        (N'Nguyễn'),(N'Trần'),(N'Lê'),(N'Phạm'),(N'Hoàng'),(N'Vũ'),(N'Võ'),(N'Đặng'),
        (N'Bùi'),(N'Đỗ'),(N'Hồ'),(N'Ngô'),(N'Dương'),(N'Lý'),(N'Mai'),(N'Đinh'),
        (N'Cao'),(N'Tạ'),(N'Phan'),(N'Huỳnh')
    ) AS S(Ho)
), DemLot AS
(
    SELECT GioiTinh, Ten FROM (VALUES
        (N'Nam',N'Văn'),(N'Nam',N'Minh'),(N'Nam',N'Hoàng'),(N'Nam',N'Đức'),(N'Nam',N'Quang'),(N'Nam',N'Quốc'),
        (N'Nam',N'Hữu'),(N'Nam',N'Thành'),(N'Nam',N'Gia'),(N'Nam',N'Bảo'),(N'Nam',N'Tuấn'),(N'Nam',N'Anh'),
        (N'Nữ',N'Thị'),(N'Nữ',N'Ngọc'),(N'Nữ',N'Thu'),(N'Nữ',N'Thanh'),(N'Nữ',N'Kim'),(N'Nữ',N'Mỹ'),
        (N'Nữ',N'Hồng'),(N'Nữ',N'Bích'),(N'Nữ',N'Hoài'),(N'Nữ',N'Phương'),(N'Nữ',N'Như'),(N'Nữ',N'Khánh')
    ) AS M(GioiTinh,Ten)
), Ten AS
(
    SELECT GioiTinh, Ten FROM (VALUES
        (N'Nam',N'An'),(N'Nam',N'Bình'),(N'Nam',N'Khánh'),(N'Nam',N'Duy'),(N'Nam',N'Huy'),(N'Nam',N'Khang'),
        (N'Nam',N'Long'),(N'Nam',N'Nam'),(N'Nam',N'Phúc'),(N'Nam',N'Quân'),(N'Nam',N'Khải'),(N'Nam',N'Hải'),
        (N'Nữ',N'An'),(N'Nữ',N'Bình'),(N'Nữ',N'Chi'),(N'Nữ',N'Hà'),(N'Nữ',N'Hương'),(N'Nữ',N'Linh'),
        (N'Nữ',N'Mai'),(N'Nữ',N'Ngân'),(N'Nữ',N'Nhi'),(N'Nữ',N'Trang'),(N'Nữ',N'Thảo'),(N'Nữ',N'Vy')
    ) AS G(GioiTinh,Ten)
), HoSo AS
(
    SELECT MaBenhNhan, GioiTinh,
           ROW_NUMBER() OVER(PARTITION BY GioiTinh ORDER BY MaBenhNhan) AS STT
    FROM dbo.BenhNhan
    WHERE SoDienThoai LIKE '0999%'
      AND Email LIKE 'demo%@phongkham.local'
), TenPool AS
(
    SELECT g.GioiTinh,h.Ho,m.Ten AS DemLot,g.Ten AS Ten,
           ROW_NUMBER() OVER(PARTITION BY g.GioiTinh ORDER BY h.Ho,m.Ten,g.Ten) AS STT
    FROM DemLot m CROSS JOIN Ten g CROSS JOIN Ho h
    WHERE g.GioiTinh=m.GioiTinh
)
UPDATE b
SET HoTen=CONCAT(n.Ho,N' ',n.DemLot,N' ',n.Ten)
FROM dbo.BenhNhan b
JOIN HoSo p ON p.MaBenhNhan=b.MaBenhNhan
JOIN TenPool n ON n.GioiTinh=p.GioiTinh AND n.STT=p.STT;
GO

UPDATE t
SET HoTen=b.HoTen
FROM dbo.TaiKhoan t
JOIN dbo.BenhNhan b ON b.MaTaiKhoan=t.MaTaiKhoan
WHERE b.SoDienThoai LIKE '0999%'
  AND b.Email LIKE 'demo%@phongkham.local';
GO

/* Stable, idempotent invoices for testing search, date filters, paging and payment states. */
BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @InvoiceFixtures TABLE
    (
        InvoiceCode NVARCHAR(30) NOT NULL PRIMARY KEY,
        PatientNo INT NOT NULL,
        DaysAgo INT NOT NULL,
        ExaminationFee DECIMAL(18,2) NOT NULL,
        MedicineFee DECIMAL(18,2) NOT NULL,
        ServiceFee DECIMAL(18,2) NOT NULL,
        Status NVARCHAR(40) NOT NULL,
        PaymentMethod NVARCHAR(50) NULL,
        Doctor NVARCHAR(150) NOT NULL
    );

    INSERT @InvoiceFixtures VALUES
        (N'HDTEST000001', 1,   2, 150000,      0,      0, N'Chưa thanh toán', NULL,           N'BS. Nguyễn Minh'),
        (N'HDTEST000002', 2,   7,      0,  45000, 120000, N'Đã thanh toán', N'Chuyển khoản', N'BS. Lê Hoàng Nam'),
        (N'HDTEST000003', 3,  15, 180000,      0,  90000, N'Chưa thanh toán', NULL,           N'BS. Nguyễn Minh'),
        (N'HDTEST000004', 4,  30,      0,  85000, 150000, N'Đã thanh toán', N'Tiền mặt',     N'BS. Võ Quốc Bảo'),
        (N'HDTEST000005', 5,  60, 200000,      0,      0, N'Chưa thanh toán', NULL,           N'BS. Lê Thu Hà'),
        (N'HDTEST000006', 6, 120, 250000,  35000,      0, N'Đã thanh toán', N'Chuyển khoản', N'BS. Trần Quang Minh');

    ;WITH PatientFixtures AS
    (
        SELECT DISTINCT PatientNo FROM @InvoiceFixtures
    )
    INSERT dbo.BenhNhan(HoTen, NgaySinh, GioiTinh, SoDienThoai, Email, DiaChi, TienSu, DiUng)
    SELECT CONCAT(N'Khách hàng test hóa đơn ', p.PatientNo), '1990-01-01', N'Khác',
           CONCAT('098880', RIGHT(CONCAT('0000', p.PatientNo), 4)),
           CONCAT('invoice.test.', p.PatientNo, '@phongkham.local'),
           N'Dữ liệu demo thu phí', N'Không có', N'Không có'
    FROM PatientFixtures p
    WHERE NOT EXISTS
    (
        SELECT 1 FROM dbo.BenhNhan b
        WHERE b.SoDienThoai = CONCAT('098880', RIGHT(CONCAT('0000', p.PatientNo), 4))
    );

    UPDATE b
    SET HoTen=CONCAT(N'Khách hàng test hóa đơn ',f.PatientNo),
        Email=CONCAT('invoice.test.',f.PatientNo,'@phongkham.local'),
        DiaChi=N'Dữ liệu demo thu phí'
    FROM dbo.BenhNhan b
    JOIN @InvoiceFixtures f
      ON b.SoDienThoai=CONCAT('098880',RIGHT(CONCAT('0000',f.PatientNo),4))
    WHERE b.Email LIKE 'invoice.test.%@phongkham.local';

    INSERT dbo.LanKham(MaBenhNhan,MaLichHen,BacSi,NgayKham,TrieuChung,ChanDoan,TrangThai)
    SELECT b.MaBenhNhan,NULL,f.Doctor,DATEADD(DAY,-f.DaysAgo,SYSUTCDATETIME()),
           CONCAT(N'Dữ liệu demo hóa đơn ',f.InvoiceCode,N' [invoice fixture]'),
           N'Khám mẫu để thống kê doanh thu theo bác sĩ',N'Hoàn thành'
    FROM @InvoiceFixtures f
    JOIN dbo.BenhNhan b
      ON b.SoDienThoai=CONCAT('098880',RIGHT(CONCAT('0000',f.PatientNo),4))
    WHERE NOT EXISTS
    (
        SELECT 1 FROM dbo.LanKham k
        WHERE k.MaBenhNhan=b.MaBenhNhan
          AND k.TrieuChung=CONCAT(N'Dữ liệu demo hóa đơn ',f.InvoiceCode,N' [invoice fixture]')
    );

    UPDATE k
    SET BacSi=f.Doctor,NgayKham=DATEADD(DAY,-f.DaysAgo,SYSUTCDATETIME()),
        ChanDoan=N'Khám mẫu để thống kê doanh thu theo bác sĩ',TrangThai=N'Hoàn thành'
    FROM dbo.LanKham k
    JOIN dbo.BenhNhan b ON b.MaBenhNhan=k.MaBenhNhan
    JOIN @InvoiceFixtures f
      ON k.TrieuChung=CONCAT(N'Dữ liệu demo hóa đơn ',f.InvoiceCode,N' [invoice fixture]')
     AND b.SoDienThoai=CONCAT('098880',RIGHT(CONCAT('0000',f.PatientNo),4));

    INSERT dbo.HoaDon
        (MaHoaDon, MaBenhNhan, MaLanKham, TienKham, TienThuoc, TienDichVu, PhuongThucThanhToan, TrangThai, NgayLap)
    SELECT f.InvoiceCode, b.MaBenhNhan, k.MaLanKham, f.ExaminationFee, f.MedicineFee, f.ServiceFee,
           f.PaymentMethod, f.Status, DATEADD(DAY, -f.DaysAgo, SYSUTCDATETIME())
    FROM @InvoiceFixtures f
    JOIN dbo.BenhNhan b
      ON b.SoDienThoai = CONCAT('098880', RIGHT(CONCAT('0000', f.PatientNo), 4))
    JOIN dbo.LanKham k
      ON k.MaBenhNhan=b.MaBenhNhan
     AND k.TrieuChung=CONCAT(N'Dữ liệu demo hóa đơn ',f.InvoiceCode,N' [invoice fixture]')
     AND k.DaXoa=0
    WHERE NOT EXISTS (SELECT 1 FROM dbo.HoaDon h WHERE h.MaHoaDon = f.InvoiceCode);

    UPDATE h
    SET MaBenhNhan=b.MaBenhNhan,MaLanKham=k.MaLanKham,
        TienKham=f.ExaminationFee, TienThuoc=f.MedicineFee, TienDichVu=f.ServiceFee,
        PhuongThucThanhToan=f.PaymentMethod, TrangThai=f.Status,
        NgayLap=DATEADD(DAY,-f.DaysAgo,SYSUTCDATETIME())
    FROM dbo.HoaDon h
    JOIN @InvoiceFixtures f ON f.InvoiceCode=h.MaHoaDon
    JOIN dbo.BenhNhan b
      ON b.SoDienThoai=CONCAT('098880',RIGHT(CONCAT('0000',f.PatientNo),4))
    JOIN dbo.LanKham k
      ON k.MaBenhNhan=b.MaBenhNhan
     AND k.TrieuChung=CONCAT(N'Dữ liệu demo hóa đơn ',f.InvoiceCode,N' [invoice fixture]')
     AND k.DaXoa=0;

    DECLARE @DemoServiceId NVARCHAR(30);
    SELECT TOP (1) @DemoServiceId = MaDichVu
    FROM dbo.DichVu
    WHERE TenDichVu = N'Khám tổng quát' AND DangHoatDong = 1
    ORDER BY MaDichVu;

    IF @DemoServiceId IS NULL
    BEGIN
        INSERT dbo.DichVu(TenDichVu, NhomDichVu, DonGia, DangHoatDong)
        VALUES (N'Khám tổng quát', N'Khám bệnh', 150000, 1);
        SELECT TOP (1) @DemoServiceId = MaDichVu
        FROM dbo.DichVu
        WHERE TenDichVu = N'Khám tổng quát' AND DangHoatDong = 1
        ORDER BY MaDichVu;
    END;

    INSERT dbo.HoaDonChiTiet(MaHoaDon, MaDichVu, NoiDung, SoLuong, DonGia)
    SELECT h.MaHoaDon, @DemoServiceId, N'Dòng chi tiết mẫu để kiểm tra hóa đơn', 1,
           h.TienKham + h.TienThuoc + h.TienDichVu
    FROM dbo.HoaDon h
    WHERE h.MaHoaDon LIKE N'HDTEST%'
      AND h.DaXoa = 0
      AND NOT EXISTS (SELECT 1 FROM dbo.HoaDonChiTiet d WHERE d.MaHoaDon = h.MaHoaDon);

    UPDATE d SET NoiDung=N'Dòng chi tiết mẫu để kiểm tra hóa đơn'
    FROM dbo.HoaDonChiTiet d
    JOIN dbo.HoaDon h ON h.MaHoaDon=d.MaHoaDon
    WHERE h.MaHoaDon LIKE N'HDTEST%';

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

/* Explicit filter fixtures across appointment, encounter and prescription screens.
   These records are isolated by workflow.test.* emails and are safe to seed repeatedly. */
BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @WorkflowFixtures TABLE
    (
        FixtureNo INT NOT NULL PRIMARY KEY,
        PatientName NVARCHAR(150) NOT NULL,
        Gender NVARCHAR(20) NOT NULL,
        DaysFromToday INT NOT NULL,
        AppointmentStatus NVARCHAR(40) NOT NULL,
        Doctor NVARCHAR(150) NOT NULL,
        Specialty NVARCHAR(150) NOT NULL,
        Reason NVARCHAR(500) NOT NULL,
        EncounterStatus NVARCHAR(40) NOT NULL,
        Symptoms NVARCHAR(500) NOT NULL,
        Diagnosis NVARCHAR(500) NOT NULL
    );

    INSERT @WorkflowFixtures VALUES
        (1,N'Demo Filter Nguyễn An Bình',N'Nam',  1,N'Chờ xác nhận',N'BS. Nguyễn Minh',N'Nội tổng quát',N'Khám định kỳ và kiểm tra huyết áp',N'Đang khám',N'Đau đầu nhẹ, cần đo huyết áp',N'Theo dõi huyết áp'),
        (2,N'Demo Filter Trần Minh Châu',N'Nữ',  3,N'Chờ xác nhận',N'BS. Lê Hoàng Nam',N'Tai mũi họng',N'Ho khan và đau họng',N'Hoàn thành',N'Ho khan, đau họng 3 ngày',N'Viêm họng cấp'),
        (3,N'Demo Filter Lê Thị Hồng',N'Nữ',  7,N'Chờ xác nhận',N'BS. Lê Thu Hà',N'Da liễu',N'Tư vấn dị ứng da',N'Đã hủy',N'Nổi mẩn đỏ sau khi dùng mỹ phẩm',N'Dị ứng tiếp xúc'),
        (4,N'Demo Filter Phạm Quốc Bảo',N'Nam', 14,N'Chờ xác nhận',N'BS. Võ Quốc Bảo',N'Nội tổng quát',N'Đau bụng sau bữa ăn',N'Hoàn thành',N'Đau bụng âm ỉ sau ăn',N'Rối loạn tiêu hóa'),
        (5,N'Demo Filter Đỗ Thu Hà',N'Nữ',   0,N'Đã xác nhận',N'BS. Trần Quang Minh',N'Tim mạch',N'Khám sức khỏe tim mạch',N'Đang khám',N'Hồi hộp khi vận động',N'Theo dõi nhịp tim'),
        (6,N'Demo Filter Võ Đức Long',N'Nam',  5,N'Đã xác nhận',N'BS. Phạm Thanh Linh',N'Nội tổng quát',N'Tái khám đường huyết',N'Hoàn thành',N'Mệt mỏi, khát nước nhiều',N'Theo dõi đường huyết'),
        (7,N'Demo Filter Hoàng Gia Hân',N'Nữ', 10,N'Đã xác nhận',N'BS. Nguyễn Anh Tuấn',N'Tai mũi họng',N'Khám viêm mũi dị ứng',N'Đã hủy',N'Hắt hơi, nghẹt mũi buổi sáng',N'Viêm mũi dị ứng'),
        (8,N'Demo Filter Bùi Thanh Tùng',N'Nam', 21,N'Đã xác nhận',N'BS. Lê Minh Thảo',N'Chấn thương chỉnh hình',N'Đau khớp gối khi đi lại',N'Hoàn thành',N'Đau khớp gối phải',N'Viêm khớp nhẹ'),
        (9,N'Demo Filter Đặng Mỹ Linh',N'Nữ',  -1,N'Đã hủy',N'BS. Võ Hoàng Khánh',N'Da liễu',N'Tái khám dị ứng',N'Đang khám',N'Ngứa da từng đợt',N'Dị ứng thời tiết'),
        (10,N'Demo Filter Ngô Hoàng Nam',N'Nam', -3,N'Đã hủy',N'BS. Đặng Ngọc Mỹ',N'Nội tổng quát',N'Sốt và đau đầu',N'Hoàn thành',N'Sốt nhẹ, đau đầu',N'Cảm cúm thông thường'),
        (11,N'Demo Filter Dương Khánh Vy',N'Nữ',  -7,N'Đã hủy',N'BS. Bùi Đức Huy',N'Tai mũi họng',N'Đau tai trái',N'Đã hủy',N'Đau tai trái, ù tai',N'Viêm tai giữa'),
        (12,N'Demo Filter Huỳnh Trọng Nghĩa',N'Nam',-14,N'Đã hủy',N'BS. Ngô Phương Mai',N'Nội tổng quát',N'Đau lưng khi vận động',N'Hoàn thành',N'Đau vùng thắt lưng',N'Căng cơ lưng'),
        (13,N'Demo Filter Cao Minh Nhật',N'Nam', -1,N'Hoàn thành',N'BS. Nguyễn Hoài An',N'Nội tổng quát',N'Khám đau dạ dày',N'Đang khám',N'Đau vùng thượng vị',N'Viêm dạ dày'),
        (14,N'Demo Filter Tạ Ngọc Mai',N'Nữ',  -2,N'Hoàn thành',N'BS. Phạm Minh Nhật',N'Mắt',N'Khô mắt khi làm việc',N'Hoàn thành',N'Cộm và khô mắt',N'Khô mắt'),
        (15,N'Demo Filter Phan Quốc Huy',N'Nam', -15,N'Hoàn thành',N'BS. Võ Thu Anh',N'Nội tổng quát',N'Tư vấn mất ngủ',N'Đã hủy',N'Khó ngủ kéo dài',N'Rối loạn giấc ngủ'),
        (16,N'Demo Filter Mai Thanh Thảo',N'Nữ', -30,N'Hoàn thành',N'BS. Hồ Thanh Phương',N'Da liễu',N'Khám mụn viêm',N'Hoàn thành',N'Mụn viêm vùng má',N'Mụn trứng cá'),
        (17,N'Demo Filter Đinh Gia Khang',N'Nam', -1,N'Không đến',N'BS. Nguyễn Minh',N'Nội tổng quát',N'Đau vai gáy',N'Đang khám',N'Đau mỏi vai gáy',N'Căng cơ cổ vai'),
        (18,N'Demo Filter Hồ Phương Nhi',N'Nữ',   -7,N'Không đến',N'BS. Lê Hoàng Nam',N'Tai mũi họng',N'Viêm xoang tái phát',N'Hoàn thành',N'Nghẹt mũi, đau vùng xoang',N'Viêm xoang'),
        (19,N'Demo Filter Lý Hoàng Phúc',N'Nam', -30,N'Không đến',N'BS. Lê Thu Hà',N'Nội tổng quát',N'Khám đau đầu',N'Đã hủy',N'Đau đầu khi thiếu ngủ',N'Đau đầu căng cơ'),
        (20,N'Demo Filter Vũ Ngọc Yến',N'Nữ',  -60,N'Không đến',N'BS. Võ Quốc Bảo',N'Phụ khoa',N'Tư vấn sức khỏe định kỳ',N'Hoàn thành',N'Khám sức khỏe định kỳ',N'Tư vấn dự phòng');

    INSERT dbo.BenhNhan(HoTen,NgaySinh,GioiTinh,SoDienThoai,Email,DiaChi,TienSu,DiUng)
    SELECT f.PatientName,DATEADD(DAY,-(7000+f.FixtureNo*113),CONVERT(DATE,SYSUTCDATETIME())),f.Gender,
           CONCAT('098881',RIGHT(CONCAT('0000',f.FixtureNo),4)),
           CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local'),
           CONCAT(N'Địa chỉ mẫu bộ lọc ',f.FixtureNo),
           CASE f.FixtureNo%3 WHEN 0 THEN N'Tiền sử tăng huyết áp' WHEN 1 THEN N'Không có' ELSE N'Tiền sử dị ứng' END,
           CASE f.FixtureNo%4 WHEN 0 THEN N'Dị ứng kháng sinh' WHEN 1 THEN N'Không có' ELSE N'Dị ứng thời tiết' END
    FROM @WorkflowFixtures f
    WHERE NOT EXISTS(SELECT 1 FROM dbo.BenhNhan b WHERE b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local'));

    UPDATE b
    SET HoTen=f.PatientName,GioiTinh=f.Gender,
        NgaySinh=DATEADD(DAY,-(7000+f.FixtureNo*113),CONVERT(DATE,SYSUTCDATETIME())),
        DiaChi=CONCAT(N'Địa chỉ mẫu bộ lọc ',f.FixtureNo),
        TienSu=CASE f.FixtureNo%3 WHEN 0 THEN N'Tiền sử tăng huyết áp' WHEN 1 THEN N'Không có' ELSE N'Tiền sử dị ứng' END,
        DiUng=CASE f.FixtureNo%4 WHEN 0 THEN N'Dị ứng kháng sinh' WHEN 1 THEN N'Không có' ELSE N'Dị ứng thời tiết' END
    FROM dbo.BenhNhan b
    JOIN @WorkflowFixtures f ON b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local');

    INSERT dbo.LichHen(MaBenhNhan,BacSi,ChuyenKhoa,ThoiGianHen,LyDoKham,TrangThai)
    SELECT b.MaBenhNhan,f.Doctor,f.Specialty,
           DATEADD(MINUTE,480+(f.FixtureNo%12)*30,DATEADD(DAY,f.DaysFromToday,CONVERT(DATETIME2,CONVERT(DATE,SYSUTCDATETIME())))),
           CONCAT(f.Reason,N' [workflow fixture]'),f.AppointmentStatus
    FROM @WorkflowFixtures f
    JOIN dbo.BenhNhan b ON b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local')
    WHERE NOT EXISTS(SELECT 1 FROM dbo.LichHen h WHERE h.MaBenhNhan=b.MaBenhNhan AND h.LyDoKham LIKE N'%workflow fixture%');

    UPDATE h
    SET BacSi=f.Doctor,ChuyenKhoa=f.Specialty,
        ThoiGianHen=DATEADD(MINUTE,480+(f.FixtureNo%12)*30,DATEADD(DAY,f.DaysFromToday,CONVERT(DATETIME2,CONVERT(DATE,SYSUTCDATETIME())))),
        LyDoKham=CONCAT(f.Reason,N' [workflow fixture]'),TrangThai=f.AppointmentStatus
    FROM dbo.LichHen h
    JOIN dbo.BenhNhan b ON b.MaBenhNhan=h.MaBenhNhan
    JOIN @WorkflowFixtures f ON b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local')
    WHERE h.LyDoKham LIKE N'%workflow fixture%';

    INSERT dbo.LanKham(MaBenhNhan,MaLichHen,BacSi,NgayKham,TrieuChung,ChanDoan,Mach,HuyetAp,NhietDo,LoiDan,TrangThai)
    SELECT b.MaBenhNhan,a.MaLichHen,f.Doctor,
           DATEADD(MINUTE,540+(f.FixtureNo%10)*25,DATEADD(DAY,CASE WHEN f.EncounterStatus=N'Đang khám' THEN 0 ELSE -1-(f.FixtureNo%60) END,CONVERT(DATETIME2,CONVERT(DATE,SYSUTCDATETIME())))),
           CONCAT(f.Symptoms,N' [workflow fixture]'),f.Diagnosis,
           CASE WHEN f.FixtureNo%5=0 THEN NULL ELSE 60+(f.FixtureNo%41) END,
           CASE f.FixtureNo%4 WHEN 0 THEN NULL WHEN 1 THEN N'110/70' WHEN 2 THEN N'120/80' ELSE N'135/85' END,
           CASE WHEN f.FixtureNo%6=0 THEN NULL ELSE CONVERT(DECIMAL(4,1),36.2+(f.FixtureNo%24)*0.1) END,
           CASE f.FixtureNo%3 WHEN 0 THEN N'Uống thuốc đúng liều, tái khám sau 7 ngày.' WHEN 1 THEN N'Nghỉ ngơi và uống đủ nước.' ELSE N'Theo dõi triệu chứng, liên hệ nếu nặng hơn.' END,
           f.EncounterStatus
    FROM @WorkflowFixtures f
    JOIN dbo.BenhNhan b ON b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local')
    OUTER APPLY (SELECT TOP (1) h.MaLichHen
                 FROM dbo.LichHen h
                 WHERE h.MaBenhNhan=b.MaBenhNhan AND h.LyDoKham LIKE N'%workflow fixture%'
                   AND NOT EXISTS (SELECT 1 FROM dbo.LanKham linked WHERE linked.MaLichHen=h.MaLichHen AND linked.DaXoa=0)
                 ORDER BY h.ThoiGianHen DESC) a
    WHERE NOT EXISTS(SELECT 1 FROM dbo.LanKham k WHERE k.MaBenhNhan=b.MaBenhNhan
                     AND k.TrieuChung LIKE N'%workflow fixture%' AND k.DaXoa=0);

    UPDATE k
    SET MaLichHen=a.MaLichHen,
        BacSi=f.Doctor,
        NgayKham=DATEADD(MINUTE,540+(f.FixtureNo%10)*25,DATEADD(DAY,CASE WHEN f.EncounterStatus=N'Đang khám' THEN 0 ELSE -1-(f.FixtureNo%60) END,CONVERT(DATETIME2,CONVERT(DATE,SYSUTCDATETIME())))),
        TrieuChung=CONCAT(f.Symptoms,N' [workflow fixture]'),ChanDoan=f.Diagnosis,
        Mach=CASE WHEN f.FixtureNo%5=0 THEN NULL ELSE 60+(f.FixtureNo%41) END,
        HuyetAp=CASE f.FixtureNo%4 WHEN 0 THEN NULL WHEN 1 THEN N'110/70' WHEN 2 THEN N'120/80' ELSE N'135/85' END,
        NhietDo=CASE WHEN f.FixtureNo%6=0 THEN NULL ELSE CONVERT(DECIMAL(4,1),36.2+(f.FixtureNo%24)*0.1) END,
        LoiDan=CASE f.FixtureNo%3 WHEN 0 THEN N'Uống thuốc đúng liều, tái khám sau 7 ngày.' WHEN 1 THEN N'Nghỉ ngơi và uống đủ nước.' ELSE N'Theo dõi triệu chứng, liên hệ nếu nặng hơn.' END,
        TrangThai=f.EncounterStatus
    FROM dbo.LanKham k
    JOIN dbo.BenhNhan b ON b.MaBenhNhan=k.MaBenhNhan
    JOIN @WorkflowFixtures f ON b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local')
    OUTER APPLY (SELECT TOP (1) h.MaLichHen
                 FROM dbo.LichHen h
                 WHERE h.MaBenhNhan=b.MaBenhNhan AND h.LyDoKham LIKE N'%workflow fixture%'
                   AND NOT EXISTS (SELECT 1 FROM dbo.LanKham linked WHERE linked.MaLichHen=h.MaLichHen AND linked.MaLanKham<>k.MaLanKham AND linked.DaXoa=0)
                 ORDER BY h.ThoiGianHen DESC) a
    WHERE k.TrieuChung LIKE N'%workflow fixture%';

    /* Completed encounters include non-null clinical results so the patient can
       open an appointment and review what was recorded by the doctor. */
    INSERT dbo.CanLamSang
        (MaLanKham,MaBenhNhan,LoaiXetNghiem,ChiDinh,KetQua,DonVi,Gia,TrangThai,NgayChiDinh,NgayThucHien,NguoiThucHien)
    SELECT k.MaLanKham,k.MaBenhNhan,
           CASE f.FixtureNo%3 WHEN 0 THEN N'Công thức máu' WHEN 1 THEN N'Đường huyết' ELSE N'X-quang ngực' END,
           CASE f.FixtureNo%3 WHEN 0 THEN N'Kiểm tra chỉ số huyết học' WHEN 1 THEN N'Đo đường huyết lúc đói' ELSE N'Chụp X-quang kiểm tra' END,
           CASE f.FixtureNo%3 WHEN 0 THEN N'Chỉ số trong giới hạn bình thường' WHEN 1 THEN N'5.4' ELSE N'Không phát hiện bất thường' END,
           CASE f.FixtureNo%3 WHEN 1 THEN N'mmol/L' ELSE N'' END,
           CASE f.FixtureNo%3 WHEN 0 THEN 120000 WHEN 1 THEN 80000 ELSE 180000 END,
           N'Đã có kết quả',DATEADD(MINUTE,-30,k.NgayKham),DATEADD(MINUTE,15,k.NgayKham),f.Doctor
    FROM @WorkflowFixtures f
    JOIN dbo.BenhNhan b ON b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local')
    JOIN dbo.LanKham k ON k.MaBenhNhan=b.MaBenhNhan AND k.TrangThai=f.EncounterStatus AND k.DaXoa=0
    WHERE NOT EXISTS(SELECT 1 FROM dbo.CanLamSang c WHERE c.MaLanKham=k.MaLanKham AND c.DaXoa=0);

    INSERT dbo.DonThuoc(MaLanKham,MaBenhNhan,BacSi,ChanDoan,LoiDan,TrangThai)
    SELECT k.MaLanKham,k.MaBenhNhan,f.Doctor,f.Diagnosis,N'Dữ liệu mẫu để thử lọc mã đơn, bệnh nhân, thuốc, ngày kê và khoảng giá.',N'Chờ cấp phát'
    FROM @WorkflowFixtures f
    JOIN dbo.BenhNhan b ON b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local')
    JOIN dbo.LanKham k ON k.MaBenhNhan=b.MaBenhNhan AND k.TrangThai=N'Hoàn thành' AND k.DaXoa=0
    WHERE NOT EXISTS(SELECT 1 FROM dbo.DonThuoc d WHERE d.MaLanKham=k.MaLanKham AND d.DaXoa=0);

    ;WITH DrugPool AS
    (
        SELECT MaThuoc,ROW_NUMBER() OVER(ORDER BY MaThuoc) AS DrugNo,COUNT_BIG(*) OVER() AS DrugCount
        FROM dbo.Thuoc WHERE DangHoatDong=1
    ), FixturePrescription AS
    (
        SELECT d.MaDonThuoc,ROW_NUMBER() OVER(ORDER BY f.FixtureNo) AS FixtureNo
        FROM dbo.DonThuoc d
        JOIN dbo.BenhNhan b ON b.MaBenhNhan=d.MaBenhNhan
        JOIN @WorkflowFixtures f ON b.Email=CONCAT('workflow.test.',f.FixtureNo,'@phongkham.local')
        WHERE d.DaXoa=0
    )
    INSERT dbo.ChiTietDonThuoc(MaDonThuoc,MaThuoc,SoLuong,LieuDung,DuongDung,SoNgayDung)
    SELECT p.MaDonThuoc,d.MaThuoc,1+(p.FixtureNo%14),
           CASE p.FixtureNo%3 WHEN 0 THEN N'1 viên mỗi ngày sau ăn' WHEN 1 THEN N'1 viên x 2 lần/ngày' ELSE N'2 viên khi cần' END,
           CASE p.FixtureNo%3 WHEN 0 THEN N'Uống sau ăn' WHEN 1 THEN N'Uống' ELSE N'Uống khi cần' END,
           3+(p.FixtureNo%12)
    FROM FixturePrescription p
    JOIN DrugPool d ON d.DrugNo=((p.FixtureNo-1)%d.DrugCount)+1
    WHERE NOT EXISTS(SELECT 1 FROM dbo.ChiTietDonThuoc c WHERE c.MaDonThuoc=p.MaDonThuoc);

    UPDATE d SET NgayKe=k.NgayKham
    FROM dbo.DonThuoc d
    JOIN dbo.LanKham k ON k.MaLanKham=d.MaLanKham
    JOIN dbo.BenhNhan b ON b.MaBenhNhan=d.MaBenhNhan
    WHERE b.Email LIKE 'workflow.test.%@phongkham.local';

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

/* Populate every action in the audit page filter with dates that span recent ranges. */
DECLARE @AuditFixtures TABLE
(
    DaysAgo INT NOT NULL,
    Actor NVARCHAR(150) NOT NULL,
    ActionName NVARCHAR(50) NOT NULL,
    ObjectName NVARCHAR(150) NOT NULL,
    RecordCode NVARCHAR(50) NOT NULL
);
INSERT @AuditFixtures VALUES
    (1,N'Trần Thu Hà',N'Tạo',N'Bệnh nhân',N'BNFILTER0001'),
    (2,N'Nguyễn Minh',N'Cập nhật',N'Hồ sơ khám',N'LKFILTER0002'),
    (3,N'Lê Hoàng Nam',N'Xóa',N'Lịch hẹn',N'LHFilter0003'),
    (7,N'Phạm Thị Lan',N'Xem hồ sơ',N'Bệnh nhân',N'BNFILTER0004'),
    (14,N'Đỗ Thu Hạnh',N'Kích hoạt',N'Tài khoản',N'TKFILTER0005'),
    (30,N'Ngô Phương Mai',N'Vô hiệu hóa',N'Tài khoản',N'TKFILTER0006'),
    (60,N'Võ Quốc Bảo',N'Tạo mới',N'Hóa đơn',N'HDFILTER0007'),
    (90,N'Nguyễn Hương',N'Nhập kho',N'Thuốc',N'THFILTER0008'),
    (180,N'Trần Quang Minh',N'Cấp quyền',N'Tài khoản',N'TKFILTER0009');

INSERT dbo.AuditLog(NguoiThucHien,HanhDong,DoiTuong,MaBanGhi,ThoiGian)
SELECT f.Actor,f.ActionName,f.ObjectName,f.RecordCode,DATEADD(DAY,-f.DaysAgo,SYSUTCDATETIME())
FROM @AuditFixtures f
WHERE NOT EXISTS
(
    SELECT 1 FROM dbo.AuditLog a
    WHERE a.NguoiThucHien=f.Actor AND a.HanhDong=f.ActionName
      AND a.DoiTuong=f.ObjectName AND a.MaBanGhi=f.RecordCode
);
UPDATE a
SET ThoiGian=DATEADD(DAY,-f.DaysAgo,SYSUTCDATETIME())
FROM dbo.AuditLog a
JOIN @AuditFixtures f ON a.NguoiThucHien=f.Actor AND a.HanhDong=f.ActionName
    AND a.DoiTuong=f.ObjectName AND a.MaBanGhi=f.RecordCode;
GO

/* Chuẩn hóa dữ liệu thuốc và giá dịch vụ trong cùng file seed duy nhất. */
UPDATE dbo.Thuoc
SET DonGia = ROUND(CASE WHEN DonGia < 0 THEN 0 ELSE DonGia END, 0);

;WITH DuplicateDrugs AS
(
    SELECT MaThuoc,
           ROW_NUMBER() OVER
           (
               PARTITION BY TenThuoc, ISNULL(HoatChat, N''), ISNULL(HamLuong, N''), DonViTinh, HanSuDung, DonGia
               ORDER BY MaThuoc
           ) AS DuplicateNo
    FROM dbo.Thuoc
    WHERE DangHoatDong = 1
)
UPDATE t
SET DangHoatDong = 0
FROM dbo.Thuoc t
JOIN DuplicateDrugs d ON d.MaThuoc = t.MaThuoc
WHERE d.DuplicateNo > 1;

UPDATE dbo.DichVu
SET DonGia = CASE MaDichVu
    WHEN N'DV000001' THEN 200000
    WHEN N'DV000002' THEN 180000
    WHEN N'DV000003' THEN 120000
    WHEN N'DV000004' THEN 250000
    ELSE DonGia END
WHERE MaDichVu IN (N'DV000001', N'DV000002', N'DV000003', N'DV000004');
GO

/* Backfill payment dates after seeding; safe to rerun. */
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
GO
UPDATE dbo.HoaDon
SET NgayThanhToan = NgayLap
WHERE TrangThai = N'Đã thanh toán' AND NgayThanhToan IS NULL;
GO

/* Backfill patient-facing details for completed encounters; safe to rerun. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;

BEGIN TRANSACTION;

/* Reconnect workflow fixture encounters to an available matching appointment. */
UPDATE k
SET k.MaLichHen = h.MaLichHen
FROM dbo.LanKham k
OUTER APPLY
(
    SELECT TOP (1) h1.MaLichHen
    FROM dbo.LichHen h1
    WHERE h1.MaBenhNhan = k.MaBenhNhan
      AND h1.LyDoKham LIKE N'%workflow fixture%'
      AND NOT EXISTS
      (
          SELECT 1 FROM dbo.LanKham linked
          WHERE linked.MaLichHen = h1.MaLichHen
            AND linked.MaLanKham <> k.MaLanKham
            AND linked.DaXoa = 0
      )
    ORDER BY h1.ThoiGianHen DESC
) h
WHERE k.DaXoa = 0
  AND k.MaLichHen IS NULL
  AND k.TrieuChung LIKE N'%workflow fixture%'
  AND h.MaLichHen IS NOT NULL;

/* Completed encounters must expose readable notes in the patient portal. */
UPDATE dbo.LanKham
SET TrieuChung = COALESCE(NULLIF(TrieuChung, N''), N'Khám theo lịch hẹn'),
    ChanDoan = COALESCE(NULLIF(ChanDoan, N''), N'Theo dõi sau khám'),
    LoiDan = COALESCE(NULLIF(LoiDan, N''), N'Tái khám theo hẹn, theo dõi triệu chứng và dùng thuốc theo hướng dẫn.')
WHERE DaXoa = 0 AND TrangThai = N'Hoàn thành';

/* Add one visible clinical result when a completed encounter has none. */
INSERT dbo.CanLamSang
    (MaLanKham, MaBenhNhan, LoaiXetNghiem, ChiDinh, KetQua, DonVi, Gia,
     TrangThai, NgayChiDinh, NgayThucHien, NguoiThucHien)
SELECT k.MaLanKham, k.MaBenhNhan,
       N'Khám lâm sàng tổng quát', N'Ghi nhận kết quả sau lượt khám',
       N'Không ghi nhận bất thường tại thời điểm khám', N'', 0,
       N'Đã có kết quả', k.NgayKham, k.NgayKham, k.BacSi
FROM dbo.LanKham k
WHERE k.DaXoa = 0 AND k.TrangThai = N'Hoàn thành'
  AND NOT EXISTS
  (SELECT 1 FROM dbo.CanLamSang c WHERE c.MaLanKham = k.MaLanKham AND c.DaXoa = 0);

COMMIT TRANSACTION;
GO

/* Demo physician directory and weekly availability; administrators may replace these hours. */
INSERT dbo.ChuyenKhoa(TenChuyenKhoa)
SELECT DISTINCT LTRIM(RTRIM(h.ChuyenKhoa))
FROM dbo.LichHen h
WHERE NULLIF(LTRIM(RTRIM(h.ChuyenKhoa)),N'') IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM dbo.ChuyenKhoa ck WHERE ck.TenChuyenKhoa=LTRIM(RTRIM(h.ChuyenKhoa)));

INSERT dbo.BacSiChuyenKhoa(MaTaiKhoan,MaChuyenKhoa,HoSo)
SELECT DISTINCT t.MaTaiKhoan,ck.MaChuyenKhoa,N'Hồ sơ chuyên môn mẫu; vui lòng cập nhật bởi quản trị viên.'
FROM dbo.TaiKhoan t
JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro AND v.TenVaiTro=N'Bác sĩ'
JOIN dbo.LichHen h ON h.BacSi IN(t.HoTen,CONCAT(N'BS. ',t.HoTen))
JOIN dbo.ChuyenKhoa ck ON ck.TenChuyenKhoa=h.ChuyenKhoa
WHERE t.DangHoatDong=1
  AND NOT EXISTS(SELECT 1 FROM dbo.BacSiChuyenKhoa x WHERE x.MaTaiKhoan=t.MaTaiKhoan AND x.MaChuyenKhoa=ck.MaChuyenKhoa);

INSERT dbo.BacSiLichLamViec(MaTaiKhoan,NgayTrongTuan,GioBatDau,GioKetThuc)
SELECT t.MaTaiKhoan,d.NgayTrongTuan,d.GioBatDau,d.GioKetThuc
FROM dbo.TaiKhoan t
JOIN dbo.VaiTro v ON v.MaVaiTro=t.MaVaiTro AND v.TenVaiTro=N'Bác sĩ'
CROSS JOIN (VALUES
    (CONVERT(TINYINT,1),CONVERT(TIME(0),'09:00'),CONVERT(TIME(0),'17:00')),
    (CONVERT(TINYINT,2),CONVERT(TIME(0),'09:00'),CONVERT(TIME(0),'17:00')),
    (CONVERT(TINYINT,3),CONVERT(TIME(0),'09:00'),CONVERT(TIME(0),'17:00')),
    (CONVERT(TINYINT,4),CONVERT(TIME(0),'09:00'),CONVERT(TIME(0),'17:00')),
    (CONVERT(TINYINT,5),CONVERT(TIME(0),'09:00'),CONVERT(TIME(0),'17:00')),
    (CONVERT(TINYINT,6),CONVERT(TIME(0),'09:00'),CONVERT(TIME(0),'13:00'))
) d(NgayTrongTuan,GioBatDau,GioKetThuc)
WHERE t.DangHoatDong=1
  AND EXISTS(SELECT 1 FROM dbo.BacSiChuyenKhoa x WHERE x.MaTaiKhoan=t.MaTaiKhoan)
  AND NOT EXISTS(SELECT 1 FROM dbo.BacSiLichLamViec x WHERE x.MaTaiKhoan=t.MaTaiKhoan AND x.NgayTrongTuan=d.NgayTrongTuan);
GO

/* Create auditable opening lots for demo inventory that predates lot tracking. */
DECLARE @OpeningLots TABLE(MaLo BIGINT,MaThuoc NVARCHAR(30),SoLuong INT);
INSERT dbo.ThuocLo(MaThuoc,SoLo,HanSuDung,SoLuongTon,DonGiaNhap)
OUTPUT inserted.MaLo,inserted.MaThuoc,inserted.SoLuongTon INTO @OpeningLots
SELECT t.MaThuoc,CONCAT(N'DEMO-',t.MaThuoc),t.HanSuDung,t.SoLuongTon,0
FROM dbo.Thuoc t
WHERE t.SoLuongTon>0
  AND NOT EXISTS(SELECT 1 FROM dbo.ThuocLo l WHERE l.MaThuoc=t.MaThuoc AND l.SoLuongTon>0);
INSERT dbo.KhoGiaoDich(MaThuoc,MaLo,LoaiGiaoDich,SoLuong,TonTruoc,TonSau,LyDo,NguoiThucHien)
SELECT MaThuoc,MaLo,N'NHAP',SoLuong,0,SoLuong,N'Nạp tồn ban đầu cho dữ liệu demo',N'Demo seed'
FROM @OpeningLots;
GO

/* Ensure every completed encounter has a paid invoice for patient viewing. */
BEGIN TRANSACTION;

UPDATE h
SET TrangThai = N'Đã thanh toán',
    PhuongThucThanhToan = COALESCE(NULLIF(PhuongThucThanhToan, N''), N'Tiền mặt'),
    NgayThanhToan = COALESCE(NgayThanhToan, NgayLap)
FROM dbo.HoaDon h
INNER JOIN dbo.LanKham k ON k.MaLanKham = h.MaLanKham
WHERE h.DaXoa = 0 AND k.DaXoa = 0 AND k.TrangThai = N'Hoàn thành';

INSERT dbo.HoaDon
    (MaBenhNhan, MaLanKham, TienKham, TienThuoc, TienDichVu,
     PhuongThucThanhToan, TrangThai, NgayLap, NgayThanhToan)
SELECT k.MaBenhNhan, k.MaLanKham, 200000,
       ISNULL(m.MedicineFee, 0), ISNULL(s.ServiceFee, 0),
       N'Tiền mặt', N'Đã thanh toán', k.NgayKham, k.NgayKham
FROM dbo.LanKham k
OUTER APPLY
(
    SELECT SUM(c.SoLuong * t.DonGia) AS MedicineFee
    FROM dbo.DonThuoc d
    INNER JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc = d.MaDonThuoc
    INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
    WHERE d.MaLanKham = k.MaLanKham AND d.DaXoa = 0
) m
OUTER APPLY
(
    SELECT SUM(c.Gia) AS ServiceFee
    FROM dbo.CanLamSang c
    WHERE c.MaLanKham = k.MaLanKham AND c.DaXoa = 0
) s
WHERE k.DaXoa = 0 AND k.TrangThai = N'Hoàn thành'
  AND NOT EXISTS
  (SELECT 1 FROM dbo.HoaDon h WHERE h.MaLanKham = k.MaLanKham AND h.DaXoa = 0);

INSERT dbo.HoaDonChiTiet (MaHoaDon, MaThuoc, LoaiKhoanThu, NoiDung, SoLuong, DonGia)
SELECT h.MaHoaDon, c.MaThuoc, N'THUOC', t.TenThuoc, c.SoLuong, t.DonGia
FROM dbo.HoaDon h
INNER JOIN dbo.DonThuoc d ON d.MaLanKham = h.MaLanKham AND d.DaXoa = 0
INNER JOIN dbo.ChiTietDonThuoc c ON c.MaDonThuoc = d.MaDonThuoc
INNER JOIN dbo.Thuoc t ON t.MaThuoc = c.MaThuoc
WHERE h.DaXoa = 0
  AND NOT EXISTS
  (SELECT 1 FROM dbo.HoaDonChiTiet existing
   WHERE existing.MaHoaDon = h.MaHoaDon AND existing.MaThuoc = c.MaThuoc);

COMMIT TRANSACTION;
GO
