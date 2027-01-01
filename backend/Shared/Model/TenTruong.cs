using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text.Json.Serialization.Metadata;

namespace PhongKham.Model;

/// Tên trường cũ (tiếng Anh) vẫn được nhận khi gửi lên, để giao diện và client cũ không hỏng.
[AttributeUsage(AttributeTargets.Property)]
public sealed class TenCuAttribute(string ten) : Attribute
{
    public string Ten { get; } = ten;
}

public static class TenTruong
{
    public static IJsonTypeInfoResolver BoDocJson() => new DefaultJsonTypeInfoResolver { Modifiers = { DoiTenTraVe, ThemTenCu } };

    // Đổi tên thuộc tính trả về sang tiếng Việt. Lớp nhận dữ liệu (đã khai JsonPropertyName) thì giữ nguyên.
    private static void DoiTenTraVe(JsonTypeInfo type)
    {
        if (type.Kind != JsonTypeInfoKind.Object || !TenTiengViet.CuaDuAn(type.Type)) return;
        var daDung = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in type.Properties)
        {
            if (property.AttributeProvider is not PropertyInfo member) continue;
            if (member.IsDefined(typeof(System.Text.Json.Serialization.JsonPropertyNameAttribute))
                || member.IsDefined(typeof(TenCuAttribute))) continue;
            var ten = TenTiengViet.Lay(type.Type, member.Name);
            if (daDung.Add(ten)) { property.Name = ten; continue; }
            // Trùng nghĩa (ví dụ Id và Code cùng là mã): chỉ trả một lần.
            property.Name = "_" + member.Name;
            property.ShouldSerialize = static (_, _) => false;
        }
    }

    private static void ThemTenCu(JsonTypeInfo type)
    {
        if (type.Kind != JsonTypeInfoKind.Object) return;
        foreach (var property in type.Properties.ToArray())
        {
            if (property.AttributeProvider is not PropertyInfo member) continue;
            var old = member.GetCustomAttribute<TenCuAttribute>();
            if (old is null) continue;
            property.IsRequired = false; // việc bắt buộc nhập vẫn do [Required] kiểm tra
            if (string.Equals(old.Ten, property.Name, StringComparison.OrdinalIgnoreCase)) continue;
            var alias = type.CreateJsonPropertyInfo(member.PropertyType, old.Ten);
            alias.Set = (target, value) => member.SetValue(target, value);
            type.Properties.Add(alias);
        }
    }
}

/// Ô ngày để trống ("") được hiểu là không nhập, thay vì báo lỗi định dạng.
public sealed class NgayTrongThanhNull<T> : System.Text.Json.Serialization.JsonConverter<T?> where T : struct
{
    public override T? Read(ref System.Text.Json.Utf8JsonReader reader, Type type, System.Text.Json.JsonSerializerOptions options)
    {
        if (reader.TokenType == System.Text.Json.JsonTokenType.String && string.IsNullOrWhiteSpace(reader.GetString())) return null;
        // Ném JsonException trống để hệ thống tự ghi đúng tên trường bị lỗi.
        try { return System.Text.Json.JsonSerializer.Deserialize<T>(ref reader); }
        catch (System.Text.Json.JsonException) { throw new System.Text.Json.JsonException(); }
    }

    public override void Write(System.Text.Json.Utf8JsonWriter writer, T? value, System.Text.Json.JsonSerializerOptions options)
    {
        if (value is { } v) System.Text.Json.JsonSerializer.Serialize(writer, v);
        else writer.WriteNullValue();
    }
}
