using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace PhongKham.API;

/// <summary>Gói lỗi chưa được controller xử lý thành phản hồi API an toàn.</summary>
public sealed class TryCatchActionFilter(ILogger<TryCatchActionFilter> logger) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        try
        {
            await next();
        }
        catch (ArgumentException)
        {
            context.Result = new BadRequestObjectResult(new { success = false, message = "Dữ liệu gửi lên không hợp lệ." });
        }
        catch (InvalidOperationException)
        {
            context.Result = new ConflictObjectResult(new { success = false, message = "Thao tác không thể hoàn tất ở trạng thái hiện tại." });
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Unhandled API error for {Path}", context.HttpContext.Request.Path);
            context.Result = new ObjectResult(new { success = false, message = "Hệ thống chưa thể xử lý yêu cầu. Vui lòng thử lại sau." }) { StatusCode = StatusCodes.Status500InternalServerError };
        }
    }
}
