using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PhongKham.BLL;

namespace PhongKham.API.Controllers;

[ApiController]
[Authorize]
[Route("api/danhmuc")]
public sealed class DanhMucController(IClinicBusiness clinic) : ControllerBase
{
    // Feature phải trùng tên chức năng trong bảng phân quyền.
    private static readonly MenuItem[] Menu =
    [
        new("dashboard", "Tổng quan", "Tổng quan", 1),
        new("appointments", "Lịch hẹn", "Lịch hẹn", 2),
        new("patients", "Bệnh nhân", "Bệnh nhân", 3),
        new("encounters", "Khám bệnh", "Khám bệnh", 4),
        new("prescriptions", "Đơn thuốc", "Đơn thuốc", 5),
        new("pharmacy", "Nhà thuốc & kho", "Kho thuốc", 6),
        new("invoices", "Thu phí & hóa đơn", "Hóa đơn", 7),
        new("services", "Danh mục dịch vụ & bảng giá", "Danh mục dịch vụ & bảng giá", 8),
        new("reports", "Báo cáo", "Báo cáo", 9),
        new("staff", "Quản lý nhân sự", "Quản lý nhân sự", 10),
        new("users", "Tài khoản & quyền", "Tài khoản & phân quyền", 11),
        new("audit", "Audit log", "Nhật ký hệ thống", 12),
        new("trash", "Thùng rác", "Thùng rác", 13)
    ];

    // Cổng bệnh nhân: dữ liệu đã được khóa theo patient_id trong token.
    private static readonly MenuItem[] PatientMenu =
    [
        new("dashboard", "Tổng quan", "Tổng quan", 1),
        new("appointments", "Lịch hẹn", "Lịch hẹn", 2),
        new("encounters", "Lịch sử khám", "Lịch sử khám", 3),
        new("clinical", "Cận lâm sàng", "Cận lâm sàng", 4),
        new("prescriptions", "Đơn thuốc", "Đơn thuốc", 5),
        new("invoices", "Hóa đơn", "Hóa đơn", 6),
        new("services", "Bảng giá dịch vụ", "Bảng giá dịch vụ", 7)
    ];

    /// Trả danh mục chức năng mà tài khoản đang đăng nhập được xem.
    [HttpGet("get-danhmuc")]
    [ThongDiep("Tải danh mục chức năng thành công.")]
    public ActionResult<IEnumerable<MenuItem>> GetMenu()
    {
        try
        {
            var accountId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (string.IsNullOrWhiteSpace(accountId)) return Unauthorized();
            var role = User.FindFirst(ClaimTypes.Role)?.Value;
            if (role == "Bệnh nhân") return Ok(PatientMenu);
            var permissions = role == "Admin" ? [] : clinic.GetPermissions(accountId);
            bool Can(string feature, PermissionAction action)
                => PermissionPolicy.IsAllowed(role, permissions, feature, action);

            // "Tổng quan": nhân viên được xem nếu chưa cấu hình dòng quyền riêng (giống frontend).
            var staff = role is "Lễ tân" or "Bác sĩ" or "Dược sĩ";
            var dashboardByDefault = staff && !permissions.Any(item => item.Feature == "Tổng quan");

            return Ok(Menu.Where(item => Can(item.Feature, PermissionAction.View)
                    || (item.Key == "dashboard" && dashboardByDefault)
                    // Lễ tân được xem bảng giá (chỉ đọc).
                    || (item.Key == "services" && role == "Lễ tân"))
                .Select(item => item with
                {
                    Name = item.Key == "services" && role == "Lễ tân" ? "Bảng giá dịch vụ" : item.Name,
                    CanCreate = Can(item.Feature, PermissionAction.Create),
                    CanEdit = Can(item.Feature, PermissionAction.Edit),
                    CanDelete = Can(item.Feature, PermissionAction.Delete)
                }).ToArray());
        }
        catch (Exception exception)
        {
            return this.Loi(exception, "Không thể lấy danh mục chức năng.");
        }
    }

    public sealed record MenuItem(string Key, string Name, string Feature, int Order,
        bool CanCreate = false, bool CanEdit = false, bool CanDelete = false);
}
