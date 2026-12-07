using Domain.Patients;
using HISRadiologyDepartmentAPI.Contracts.Patients;
using Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HISRadiologyDepartmentAPI.Services.Patients;

public sealed class PatientService(
    ApplicationDbContext dbContext,
    IWebHostEnvironment environment,
    ILogger<PatientService> logger) : IPatientService
{
    private const long MaximumPhotoSize = 5 * 1024 * 1024;
    private const int ImageHeaderLength = 12;

    public async Task<PatientResponse> CreateAsync(
        CreatePatientRequest request,
        CancellationToken cancellationToken)
    {
        var patient = new Patient
        {
            FullName = request.FullName.Trim(),
            DateOfBirth = request.DateOfBirth!.Value,
            Gender = request.Gender!.Value,
            PhoneNumber = request.PhoneNumber.Trim(),
            Email = NormalizeOptional(request.Email),
            Address = NormalizeOptional(request.Address)
        };

        string? savedPhotoPath = null;
        var photoCreated = false;
        var registrationSaved = false;

        try
        {
            if (request.Photo is not null)
            {
                var extension = await GetImageExtensionAsync(request.Photo, cancellationToken);
                var fileName = $"{patient.Id:N}{extension}";
                var uploadDirectory = Path.Combine(GetWebRootPath(), "uploads", "patients");
                Directory.CreateDirectory(uploadDirectory);

                savedPhotoPath = Path.Combine(uploadDirectory, fileName);
                patient.PhotoStorageKey = Path.Combine("uploads", "patients", fileName)
                    .Replace('\\', '/');

                await using var output = new FileStream(
                    savedPhotoPath,
                    FileMode.CreateNew,
                    FileAccess.Write,
                    FileShare.None,
                    bufferSize: 81920,
                    useAsync: true);
                photoCreated = true;
                await request.Photo.CopyToAsync(output, cancellationToken);
            }

            dbContext.Patients.Add(patient);
            await dbContext.SaveChangesAsync(cancellationToken);
            registrationSaved = true;

            return new PatientResponse(
                patient.Id,
                patient.FullName,
                patient.DateOfBirth,
                patient.Gender,
                patient.PhoneNumber,
                patient.Email,
                patient.Address,
                patient.PhotoStorageKey);
        }
        finally
        {
            if (!registrationSaved && photoCreated && savedPhotoPath is not null)
            {
                try
                {
                    File.Delete(savedPhotoPath);
                }
                catch (IOException cleanupException)
                {
                    logger.LogError(
                        cleanupException,
                        "Could not remove a patient photo after registration failed.");
                }
                catch (UnauthorizedAccessException cleanupException)
                {
                    logger.LogError(
                        cleanupException,
                        "Could not remove a patient photo after registration failed.");
                }
            }
        }
    }

    private string GetWebRootPath() =>
        string.IsNullOrWhiteSpace(environment.WebRootPath)
            ? Path.Combine(environment.ContentRootPath, "wwwroot")
            : environment.WebRootPath;

    private static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static async Task<string> GetImageExtensionAsync(
        IFormFile photo,
        CancellationToken cancellationToken)
    {
        if (photo.Length == 0)
        {
            throw new PatientPhotoValidationException("The uploaded photo is empty.");
        }

        if (photo.Length > MaximumPhotoSize)
        {
            throw new PatientPhotoValidationException("The photo must be 5 MB or smaller.");
        }

        var header = new byte[ImageHeaderLength];
        await using var input = photo.OpenReadStream();
        var bytesRead = await input.ReadAtLeastAsync(
            header.AsMemory(),
            ImageHeaderLength,
            throwOnEndOfStream: false,
            cancellationToken);

        if (bytesRead >= 12 &&
            header.AsSpan(0, 4).SequenceEqual("RIFF"u8) &&
            header.AsSpan(8, 4).SequenceEqual("WEBP"u8))
        {
            return ".webp";
        }

        if (bytesRead >= 8 &&
            header.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }))
        {
            return ".png";
        }

        if (bytesRead >= 6 &&
            (header.AsSpan(0, 6).SequenceEqual("GIF87a"u8) ||
             header.AsSpan(0, 6).SequenceEqual("GIF89a"u8)))
        {
            return ".gif";
        }

        if (bytesRead >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF)
        {
            return ".jpg";
        }

        if (bytesRead >= 2 && header[0] == (byte)'B' && header[1] == (byte)'M')
        {
            return ".bmp";
        }

        throw new PatientPhotoValidationException(
            "The photo must be a JPEG, PNG, GIF, WebP, or BMP image.");
    }
}
