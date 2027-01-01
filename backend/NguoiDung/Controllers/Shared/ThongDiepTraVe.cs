using System.Collections;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace PhongKham.API.Controllers;

// Câu thông báo trả về khi chức năng chạy thành công.
[AttributeUsage(AttributeTargets.Method)]
public sealed class ThongDiepAttribute(string noiDung) : Attribute
{
    public string NoiDung { get; } = noiDung;
}

public sealed record PhanHoi(string Message, object? Data);

// Mọi API trả cùng một dạng: thành công { message, data }, lỗi { message }.
public sealed class ThongDiepTraVe : IAlwaysRunResultFilter
{
    public void OnResultExecuting(ResultExecutingContext context)
    {
        var status = (context.Result as ObjectResult)?.StatusCode
            ?? (context.Result as StatusCodeResult)?.StatusCode
            ?? StatusCodes.Status200OK;

        if (status >= 400)
        {
            // NotFound(), Unauthorized()... không kèm nội dung thì bổ sung câu tiếng Việt.
            if (context.Result is StatusCodeResult || context.Result is ObjectResult { Value: ProblemDetails })
            {
                var rieng = (context.Result as ObjectResult)?.Value is ProblemDetails { Extensions: var them }
                    && them.TryGetValue("message", out var cau) ? cau as string : null;
                context.Result = new ObjectResult(new { message = rieng ?? ThongBaoLoi(status) }) { StatusCode = status };
            }
            return;
        }

        var thongDiep = context.ActionDescriptor.EndpointMetadata.OfType<ThongDiepAttribute>().FirstOrDefault()?.NoiDung
            ?? "Thực hiện thành công.";

        switch (context.Result)
        {
            case ObjectResult ketQua:
                var data = ketQua.Value;
                // Action đã tự đặt câu thông báo (ví dụ theo từng tình huống) thì giữ câu đó.
                var rieng = data?.GetType().GetProperty("message")?.GetValue(data) as string
                    ?? data?.GetType().GetProperty("Message")?.GetValue(data) as string;
                if (data is ICollection { Count: 0 }) thongDiep = "Chưa có dữ liệu.";
                ketQua.Value = new PhanHoi(rieng ?? thongDiep, data);
                ketQua.DeclaredType = typeof(PhanHoi);
                break;
            case StatusCodeResult: // NoContent(), StatusCode(201)
                context.Result = new ObjectResult(new PhanHoi(thongDiep, null))
                {
                    StatusCode = status == StatusCodes.Status204NoContent ? StatusCodes.Status200OK : status
                };
                break;
        }
    }

    public void OnResultExecuted(ResultExecutedContext context) { }

    public static string ThongBaoLoi(int status) => status switch
    {
        400 => "Dữ liệu gửi lên không hợp lệ.",
        401 => "Bạn cần đăng nhập để dùng chức năng này.",
        403 => "Bạn không có quyền dùng chức năng này.",
        404 => "Không tìm thấy dữ liệu.",
        405 => "Đường dẫn này không hỗ trợ phương thức đã gọi.",
        415 => "Định dạng dữ liệu gửi lên không được hỗ trợ.",
        429 => "Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.",
        _ => "Không thực hiện được. Vui lòng thử lại."
    };
}
