using Domain.Enums;

namespace AppCore.DTOs.ResponseDto.Patient;

/// <summary>Patient information returned after successful registration.</summary>
public sealed record PatientResponse(
    Guid Id,
    string FullName,
    DateOnly DateOfBirth,
    Gender Gender,
    string PhoneNumber,
    string? Email,
    string? Address,
    string? PhotoPath);
