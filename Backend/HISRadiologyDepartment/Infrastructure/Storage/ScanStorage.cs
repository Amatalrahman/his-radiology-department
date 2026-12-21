using AppCore.Interfaces.IServices;
using Microsoft.Extensions.Configuration;

namespace Infrastructure.Services
{
    public class ScanStorage : IScanStorage
    {
        private readonly string _storagePath;

        public ScanStorage(IConfiguration configuration)
        {
            _storagePath = configuration["Storage:ScansPath"]
                ?? throw new InvalidOperationException(
                    "Scan storage path is not configured.");

            Directory.CreateDirectory(_storagePath);
        }

        public async Task<string> SaveAsync(Stream content, long length)
        {
            var storageKey = $"{Guid.NewGuid()}.dcm";
            var filePath = GetFilePath(storageKey);

            try
            {
                await using var fileStream = new FileStream(
                    filePath,
                    FileMode.CreateNew,
                    FileAccess.Write,
                    FileShare.None,
                    bufferSize: 81920,
                    useAsync: true);

                await content.CopyToAsync(fileStream);

                if (fileStream.Length != length)
                    throw new IOException("Uploaded file size mismatch.");

                return storageKey;
            }
            catch
            {
                if (File.Exists(filePath))
                    File.Delete(filePath);

                throw;
            }
        }

        public (Stream Content, string ContentType)? OpenRead(
            string storageKey)
        {
            var filePath = GetFilePath(storageKey);

            if (!File.Exists(filePath))
                return null;

            var stream = new FileStream(
                filePath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.Read);

            return (stream, "application/dicom");
        }

        public void Delete(string storageKey)
        {
            var filePath = GetFilePath(storageKey);

            if (File.Exists(filePath))
                File.Delete(filePath);
        }

        private string GetFilePath(string storageKey)
        {
            if (string.IsNullOrWhiteSpace(storageKey) ||
                Path.GetFileName(storageKey) != storageKey ||
                !Guid.TryParseExact(
                    Path.GetFileNameWithoutExtension(storageKey), "D", out _))
            {
                throw new ArgumentException("Invalid storage key.");
            }

            return Path.Combine(_storagePath, storageKey);
        }
    }
}