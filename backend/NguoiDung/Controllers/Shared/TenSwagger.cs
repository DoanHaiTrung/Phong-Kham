using Microsoft.OpenApi.Models;
using PhongKham.Model;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace PhongKham.API.Controllers;

// Cho phần mô tả dữ liệu trả về trên Swagger trùng với tên thật trong JSON.
public sealed class TenTiengVietSwagger : ISchemaFilter
{
    public void Apply(OpenApiSchema schema, SchemaFilterContext context)
    {
        var loai = context.Type;
        if (schema.Properties.Count == 0 || !TenTiengViet.CuaDuAn(loai)) return;
        var moi = new Dictionary<string, OpenApiSchema>();
        foreach (var (ten, giaTri) in schema.Properties)
        {
            var member = loai.GetProperties().FirstOrDefault(p => p.Name.Equals(ten, StringComparison.OrdinalIgnoreCase));
            var ketQua = member is null ? ten : TenTiengViet.Lay(loai, member.Name);
            if (!moi.ContainsKey(ketQua)) moi[ketQua] = giaTri;
        }
        schema.Properties = moi;
    }
}
