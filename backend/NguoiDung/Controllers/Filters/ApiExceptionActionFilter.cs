using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace PhongKham.API;

public sealed class ApiExceptionActionFilter(
    IExceptionHandler exceptionHandler,
    ILogger<ApiExceptionActionFilter> logger) : IAsyncActionFilter, IOrderedFilter
{
    public int Order => int.MinValue;

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ActionExecutedContext executed;
        try
        {
            executed = await next();
        }
        catch (Exception exception)
        {
            if (await TryHandleAsync(context.HttpContext, exception))
            {
                context.Result = new EmptyResult();
                return;
            }
            throw;
        }

        if (executed.Exception is not { } actionException || executed.ExceptionHandled) return;
        if (!await TryHandleAsync(context.HttpContext, actionException)) return;

        executed.ExceptionHandled = true;
        executed.Result = new EmptyResult();
    }

    private async Task<bool> TryHandleAsync(HttpContext context, Exception exception)
    {
        try
        {
            return await exceptionHandler.TryHandleAsync(context, exception, context.RequestAborted);
        }
        catch (Exception handlerException)
        {
            logger.LogError(handlerException, "API exception handler failed for {Path}", context.Request.Path);
            return false;
        }
    }
}
