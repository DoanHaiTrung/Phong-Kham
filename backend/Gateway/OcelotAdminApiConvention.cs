using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApplicationModels;
using Microsoft.AspNetCore.Mvc.Authorization;
using Microsoft.AspNetCore.Mvc.Filters;
using Ocelot.Configuration.File;
using Ocelot.Configuration.Validator;
using Ocelot.Administration;

namespace PhongKham.Gateway;

// Ocelot mặc định ẩn hai controller này khỏi Swagger.
public sealed class OcelotAdminApiConvention : IApplicationModelConvention
{
    public void Apply(ApplicationModel application)
    {
        var adminOnly = new AuthorizationPolicyBuilder("Bearer").RequireRole("Admin").Build();
        foreach (var controller in application.Controllers)
        {
            if (controller.ControllerType != typeof(FileConfigurationController)
                && controller.ControllerType != typeof(OutputCacheController))
                continue;

            controller.ApiExplorer.IsVisible = true;
            controller.Filters.Add(new AuthorizeFilter(adminOnly));
            if (controller.ControllerType == typeof(FileConfigurationController))
                controller.Filters.Add(new RejectInvalidConfigurationFilter());
        }
    }
}

// Ocelot ghi file trước rồi mới kiểm tra, nên phải kiểm tra ở đây để cấu hình sai không ghi đè ocelot.json.
public sealed class RejectInvalidConfigurationFilter : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (HttpMethods.IsPost(context.HttpContext.Request.Method))
        {
            var valid = context.ModelState.IsValid
                && context.ActionArguments.TryGetValue("configuration", out var value)
                && value is FileConfiguration { Routes.Count: > 0 } configuration
                && await IsValid(context.HttpContext.RequestServices, configuration);
            if (!valid)
            {
                context.Result = new BadRequestObjectResult(new { message = "Cấu hình không hợp lệ hoặc không có route nào." });
                return;
            }
        }

        await next();
    }

    private static async Task<bool> IsValid(IServiceProvider services, FileConfiguration configuration)
    {
        try
        {
            var result = await services.GetRequiredService<IConfigurationValidator>().IsValid(configuration);
            return !result.IsError && !result.Data.IsError;
        }
        catch (Exception)
        {
            return false; // Route thiếu trường bắt buộc làm bộ kiểm tra của Ocelot ném lỗi.
        }
    }
}
