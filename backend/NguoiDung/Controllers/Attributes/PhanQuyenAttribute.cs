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
        Arguments = [feature, action, ""];
        _feature = feature;
        _action = action;
    }

    private readonly string _feature;
    private readonly PermissionAction _action;

    // Các vai trò mặc định được dùng chức năng; tài khoản được Admin cấp thêm quyền thì không bị chặn.
    public string Roles
    {
        get => (string)Arguments![2];
        set => Arguments = [_feature, _action, value];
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
    PermissionAction action,
    string roles) : IAsyncAuthorizationFilter
{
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

        var role = context.HttpContext.User.FindFirst(ClaimTypes.Role)?.Value;
        var permissions = role == "Admin" ? [] : clinic.GetPermissions(accountIdValue!);
        var dungVaiTro = roles.Length == 0 || role == "Admin" || roles.Split(',').Contains(role);
        // "A|B": có quyền ở một trong các chức năng là được.
        var duocPhep = feature.Split('|').Any(ten => PermissionPolicy.IsGranted(role, permissions, ten, action)
            || (dungVaiTro && PermissionPolicy.IsAllowed(role, permissions, ten, action)));
        if (!duocPhep)
            context.Result = new ForbidResult();

        return Task.CompletedTask;
    }
}

// Luật quyền dùng chung cho bộ lọc API và danh mục chức năng.
public static class PermissionPolicy
{
    private static readonly IReadOnlyDictionary<string, HashSet<string>> RoleFeatures = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal)
    {
        ["Lễ tân"] = new(StringComparer.Ordinal) { "Tổng quan", "Lịch hẹn", "Bệnh nhân", "Hóa đơn" },
        ["Bác sĩ"] = new(StringComparer.Ordinal) { "Tổng quan", "Lịch hẹn", "Bệnh nhân", "Khám bệnh", "Đơn thuốc" },
        ["Dược sĩ"] = new(StringComparer.Ordinal) { "Tổng quan", "Đơn thuốc", "Kho thuốc" }
    };

    // Quyền Admin cấp thêm cho riêng một tài khoản, kể cả ngoài vai trò. Tắt đi là mất ngay.
    // Không cấp được quyền xóa và quyền phân quyền (tránh tự nâng quyền).
    public static bool IsGranted(string? role, IEnumerable<PhongKham.Model.ClinicPermissionModel> permissions,
        string feature, PermissionAction action)
    {
        if (role is null || !RoleFeatures.ContainsKey(role)) return false;
        if (action == PermissionAction.Delete || feature == "Tài khoản & phân quyền") return false;
        var permission = permissions.FirstOrDefault(item => string.Equals(item.Feature, feature, StringComparison.Ordinal));
        return permission is { IsCustom: true } && action switch
        {
            PermissionAction.View => permission.CanView,
            PermissionAction.Create => permission.CanCreate,
            PermissionAction.Edit => permission.CanEdit,
            _ => false
        };
    }

    public static bool IsAllowed(string? role, IEnumerable<PhongKham.Model.ClinicPermissionModel> permissions,
        string feature, PermissionAction action)
    {
        // Admin luôn có toàn quyền.
        if (role == "Admin") return true;
        // Quyền xóa chỉ dành cho Admin.
        if (action == PermissionAction.Delete) return false;
        if (IsGranted(role, permissions, feature, action)) return true;
        // Ngoài phần được cấp thêm, quyền theo vai trò như bình thường.
        if (role is null || !RoleFeatures.TryGetValue(role, out var features) || !features.Contains(feature))
            return false;
        if (!IsActionAllowedForRole(role, feature, action)) return false;

        var permission = permissions.FirstOrDefault(item => string.Equals(item.Feature, feature, StringComparison.Ordinal));
        return permission is not null && action switch
        {
            PermissionAction.View => permission.CanView,
            PermissionAction.Create => permission.CanCreate,
            PermissionAction.Edit => permission.CanEdit,
            _ => false
        };
    }

    private static bool IsActionAllowedForRole(string role, string feature, PermissionAction action)
    {
        if (action == PermissionAction.View) return true;
        return role switch
        {
            "Lễ tân" => feature switch
            {
                "Hóa đơn" => action is PermissionAction.Create or PermissionAction.Edit,
                "Lịch hẹn" or "Bệnh nhân" => action is PermissionAction.Create or PermissionAction.Edit,
                _ => false
            },
            "Bác sĩ" => feature is "Khám bệnh" or "Đơn thuốc"
                && action is PermissionAction.Create or PermissionAction.Edit,
            "Dược sĩ" => feature == "Kho thuốc"
                && action is PermissionAction.Create or PermissionAction.Edit,
            _ => false
        };
    }
}
