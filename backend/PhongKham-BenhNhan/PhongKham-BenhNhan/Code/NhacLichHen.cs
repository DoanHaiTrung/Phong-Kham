using System.Data;
using System.Data.SqlClient;

namespace PhongKham.API;

internal static class NhacLichHen
{
    internal static void CancelPendingAppointmentReminders(SqlConnection connection, SqlTransaction transaction, string id)
    {
        using var command = new SqlCommand(@"
            UPDATE dbo.ThongBao SET TrangThai=N'Đã hủy',NoiDung=N''
            WHERE MaLichHen=@MaLichHen AND TrangThai=N'Chờ gửi';
            UPDATE dbo.LichHenNhac SET TrangThai=N'HUY'
            WHERE MaLichHen=@MaLichHen AND TrangThai IN (N'CHO_GUI',N'DA_DAY_HANG_DOI');",
            connection, transaction);
        command.Parameters.Add("@MaLichHen", SqlDbType.NVarChar, 30).Value = id;
        command.ExecuteNonQuery();
    }
}
