using System.Data;
using System.Data.SqlClient;

namespace PhongKham.Gateway.Models;

// Truy cap CSDL cho phan dang nhap cua Gateway (goi stored procedure).
public sealed class PhongKhamContext(IConfiguration configuration)
{
    private readonly string _connectionString = configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("Thieu ConnectionStrings:DefaultConnection.");

    public async Task<TaiKhoan?> TimTaiKhoanAsync(string username)
    {
        await using var connection = new SqlConnection(_connectionString);
        await using var command = new SqlCommand("dbo.sp_TaiKhoan_DangNhap", connection) { CommandType = CommandType.StoredProcedure };
        command.Parameters.Add("@TenDangNhap", SqlDbType.VarChar, 50).Value = username;
        await connection.OpenAsync();
        await using var reader = await command.ExecuteReaderAsync();
        if (!await reader.ReadAsync()) return null;

        string Get(string name) => Convert.ToString(reader[name]) ?? "";
        return new TaiKhoan
        {
            AccountId = Get("AccountId"),
            Username = Get("Username"),
            DisplayName = Get("DisplayName"),
            Role = Get("Role"),
            PatientId = Get("PatientId"),
            PasswordHash = Get("PasswordHash")
        };
    }

    public async Task CapNhatMatKhauHashAsync(string accountId, string passwordHash)
    {
        await using var connection = new SqlConnection(_connectionString);
        await using var command = new SqlCommand("dbo.sp_TaiKhoan_CapNhatMatKhauHash", connection) { CommandType = CommandType.StoredProcedure };
        command.Parameters.Add("@MaTaiKhoan", SqlDbType.NVarChar, 20).Value = accountId;
        command.Parameters.Add("@PasswordHash", SqlDbType.VarChar, 255).Value = passwordHash;
        await connection.OpenAsync();
        await command.ExecuteNonQueryAsync();
    }
}
