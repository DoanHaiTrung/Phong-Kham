namespace PhongKham.Gateway.Models;

public sealed class TaiKhoan
{
    public string AccountId { get; set; } = "";
    public string Username { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string Role { get; set; } = "";
    public string PatientId { get; set; } = "";
    public string PasswordHash { get; set; } = "";
}
