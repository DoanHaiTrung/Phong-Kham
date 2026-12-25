namespace PhongKham.API;

internal static class ClinicalResultFiles
{
    public static string DirectoryPath(IWebHostEnvironment environment)
        // Mac dinh: backend/App_Data/ClinicalResults (dung chung cho cac service).
        => Environment.GetEnvironmentVariable("CLINICAL_RESULTS_DIR")
           ?? Path.GetFullPath(Path.Combine(environment.ContentRootPath, "..", "..", "App_Data", "ClinicalResults"));

    public static string? Resolve(IWebHostEnvironment environment, string? fileName)
    {
        if (string.IsNullOrWhiteSpace(fileName) || !string.Equals(fileName, Path.GetFileName(fileName), StringComparison.Ordinal))
            return null;
        var root = Path.GetFullPath(DirectoryPath(environment));
        var path = Path.GetFullPath(Path.Combine(root, fileName));
        if (!path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) || !File.Exists(path))
            return null;
        return path;
    }

    public static string ContentType(string path)
        => Path.GetExtension(path).ToLowerInvariant() switch
        {
            ".pdf" => "application/pdf",
            ".png" => "image/png",
            ".jpg" or ".jpeg" => "image/jpeg",
            _ => "application/octet-stream"
        };
}
