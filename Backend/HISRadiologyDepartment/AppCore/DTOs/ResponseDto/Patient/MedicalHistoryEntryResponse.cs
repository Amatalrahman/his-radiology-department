namespace AppCore.DTOs.ResponseDto.Patient;

public sealed record MedicalHistoryEntryResponse(
    Guid Id,
    Guid PatientId,
    DateOnly EntryDate,
    string Title,
    string? Notes,
    Guid? RecordedByUserId,
    DateTime CreatedAtUtc,
    DateTime? UpdatedAtUtc);