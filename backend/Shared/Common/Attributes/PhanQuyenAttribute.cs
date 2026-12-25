using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using PhongKham.BLL;

namespace PhongKham.API;

[AttributeUsage(AttributeTargets.Method, AllowMultiple = true)]
public sealed class PermissionAuthorizeAttribute : TypeFilterAttribute
{
    public PermissionAuthorizeAttribute(string feature, PermissionAction action = PermissionAction.View)
        : base(typeof(PermissionAuthorizationFilter))
    {
        Arguments = [feature, action];
    }
}

public enum PermissionAction
{
    View,
    Create,
    Edit,
    Delete
}

public sealed class PermissionAuthorizationFilter(
    IClinicBusiness clinic,
    string feature,
    PermissionAction action) : IAsyncAuthorizationFilter
{
    private static readonly IReadOnlyDictionary<string, HashSet<string>> RoleFeatures = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal)
    {
        ["Lễ tân"] = new(StringComparer.Ordinal) { "Tổng quan", "Lịch hẹn", "Bệnh nhân", "Hóa đơn" },
        ["Bác sĩ"] = new(StringComparer.Ordinal) { "Tổng quan", "Lịch hẹn", "Bệnh nhân", "Khám bệnh", "Đơn thuốc" },
        ["Dược sĩ"] = new(StringComparer.Ordinal) { "Tổng quan", "Đơn thuốc", "Kho thuốc" }
    };

    public Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        if (context.HttpContext.User.Identity?.IsAuthenticated != true)
        {
            context.Result = new UnauthorizedResult();
            return Task.CompletedTask;
        }

        var accountIdValue = context.HttpContext.User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrWhiteSpace(accountIdValue))
        {
            context.Result = new ForbidResult();
            return Task.CompletedTask;
        }

        // Admin luôn có toàn quyền, kể cả khi quyền theo tài khoản bị cấu hình thiếu.
        if (context.HttpContext.User.IsInRole("Admin"))
            return Task.CompletedTask;

        // Dược sĩ được ngừng hoạt động thuốc khi quyền Kho thuốc cho phép; các xóa khác chỉ dành cho Admin.
        if (action == PermissionAction.Delete
            && !(context.HttpContext.User.IsInRole("Dược sĩ") && feature == "Kho thuốc"))
        {
            context.Result = new ForbidResult();
            return Task.CompletedTask;
        }

        // Quyền theo tài khoản không thể mở rộng nghiệp vụ ngoài vai trò được giao.
        // Bệnh nhân chỉ dùng /api/portal, nơi mọi thao tác được khóa theo patient_id trong token.
        var role = context.HttpContext.User.FindFirst(ClaimTypes.Role)?.Value;
        if (role is null || !RoleFeatures.TryGetValue(role, out var allowedFeatures) || !allowedFeatures.Contains(feature))
        {
            context.Result = new ForbidResult();
            return Task.CompletedTask;
        }

        if (!IsActionAllowedForRole(role, feature, action))
        {
            context.Result = new ForbidResult();
            return Task.CompletedTask;
        }

        var permission = clinic.GetPermissions(accountIdValue!)
            .FirstOrDefault(item => string.Equals(item.Feature, feature, StringComparison.Ordinal));
        var allowed = permission is not null && action switch
        {
            PermissionAction.View => permission.CanView,
            PermissionAction.Create => permission.CanCreate,
            PermissionAction.Edit => permission.CanEdit,
            PermissionAction.Delete => permission.CanDelete,
            _ => false
        };

        if (!allowed)
            context.Result = new ForbidResult();

        return Task.CompletedTask;
    }

    private static bool IsActionAllowedForRole(string role, string feature, PermissionAction action)
    {
        if (action == PermissionAction.View) return true;
        return role switch
        {
            "Lễ tân" => feature switch
            {
                "Hóa đơn" => action == PermissionAction.Edit,
                "Lịch hẹn" or "Bệnh nhân" => action is PermissionAction.Create or PermissionAction.Edit,
                _ => false
            },
            "Bác sĩ" => feature is "Khám bệnh" or "Đơn thuốc"
                && action is PermissionAction.Create or PermissionAction.Edit,
            "Dược sĩ" => feature == "Kho thuốc"
                && action is PermissionAction.Create or PermissionAction.Edit or PermissionAction.Delete,
            _ => false
        };
    }
}
