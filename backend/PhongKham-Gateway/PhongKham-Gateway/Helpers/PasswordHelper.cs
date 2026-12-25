using System.Security.Cryptography;
using System.Text;

namespace PhongKham.Gateway.Helpers;

// Cung dinh dang hash voi service DangNhap: pbkdf2-sha256$iterations$salt$hash
public static class PasswordHelper
{
    public static bool IsHashed(string stored) => stored.StartsWith("pbkdf2-sha256$", StringComparison.Ordinal);

    public static string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 210_000, HashAlgorithmName.SHA256, 32);
        return $"pbkdf2-sha256$210000${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    public static bool Verify(string password, string stored)
    {
        if (IsHashed(stored))
        {
            var parts = stored.Split('$');
            if (parts.Length != 4 || !int.TryParse(parts[1], out var iterations) || iterations is < 100_000 or > 1_000_000) return false;
            try
            {
                var salt = Convert.FromBase64String(parts[2]);
                var expected = Convert.FromBase64String(parts[3]);
                if (salt.Length < 16 || expected.Length != 32) return false;
                var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, iterations, HashAlgorithmName.SHA256, expected.Length);
                return CryptographicOperations.FixedTimeEquals(actual, expected);
            }
            catch (Exception exception) when (exception is FormatException or ArgumentException) { return false; }
        }

        // Ban ghi cu chua hash: so sanh mot lan roi nang cap.
        return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(password), Encoding.UTF8.GetBytes(stored));
    }
}
