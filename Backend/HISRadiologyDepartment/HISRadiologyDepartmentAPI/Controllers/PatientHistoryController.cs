using System.Security.Claims;
using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto.Patient;
using AppCore.Interfaces.IRepositories;
using AppCore.Specifications;
using Domain.Constants;
using Domain.Patients;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Route("api/patients")]
public class PatientHistoryController : ControllerBase
{
    private const string ReadRoles =
        $"{Roles.Administrator},{Roles.Staff},{Roles.Radiologist},{Roles.ReferringPhysician},{Roles.Patient}";
    private const string WriteRoles =
        $"{Roles.Administrator},{Roles.Radiologist},{Roles.ReferringPhysician}";

    private readonly IUnitOfWork _unitOfWork;

    public PatientHistoryController(IUnitOfWork unitOfWork) => _unitOfWork = unitOfWork;

    [HttpGet("me/history")]
    [Authorize(Roles = Roles.Patient)]
    public async Task<IActionResult> GetMine()
    {
        var userId = CallerId();
        var patient = userId is null ? null
            : await _unitOfWork.Repository<Patient>().FirstOrDefaultAsync(p => p.ApplicationUserId == userId);

        if (patient is null)
            return NotFound(new { message = "No patient record is linked to this account." });

        return Ok(await ListAsync(patient.Id));
    }

    [HttpGet("{patientId:guid}/history")]
    [Authorize(Roles = ReadRoles)]
    public async Task<IActionResult> GetForPatient(Guid patientId)
    {
        var patient = await _unitOfWork.Repository<Patient>().GetByIdAsync(patientId);
        if (patient is null) return NotFound(new { message = "Patient not found" });

        // a patient may only read their own history
        if (User.IsInRole(Roles.Patient) && patient.ApplicationUserId != CallerId())
            return Forbid();

        return Ok(await ListAsync(patientId));
    }

    [HttpPost("{patientId:guid}/history")]
    [Authorize(Roles = WriteRoles)]
    public async Task<IActionResult> Create(Guid patientId, [FromBody] MedicalHistoryEntryRequest request)
    {
        ValidateDate(request);
        if (!ModelState.IsValid) return ValidationProblem(ModelState);

        if (await _unitOfWork.Repository<Patient>().GetByIdAsync(patientId) is null)
            return NotFound(new { message = "Patient not found" });

        var entry = new PatientMedicalHistoryEntry
        {
            PatientId = patientId,
            EntryDate = request.EntryDate!.Value,
            Title = request.Title.Trim(),
            Notes = request.Notes?.Trim(),
            RecordedByUserId = CallerId()
        };

        await _unitOfWork.Repository<PatientMedicalHistoryEntry>().AddAsync(entry);
        await _unitOfWork.SaveChangesAsync();

        return Created($"/api/patients/{patientId}/history/{entry.Id}", ToResponse(entry));
    }

    [HttpPut("{patientId:guid}/history/{entryId:guid}")]
    [Authorize(Roles = WriteRoles)]
    public async Task<IActionResult> Update(Guid patientId, Guid entryId, [FromBody] MedicalHistoryEntryRequest request)
    {
        ValidateDate(request);
        if (!ModelState.IsValid) return ValidationProblem(ModelState);

        var entry = await FindEntryAsync(patientId, entryId);
        if (entry is null) return NotFound(new { message = "History entry not found" });

        entry.EntryDate = request.EntryDate!.Value;
        entry.Title = request.Title.Trim();
        entry.Notes = request.Notes?.Trim();
        entry.UpdatedAtUtc = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync();

        return Ok(ToResponse(entry));
    }

    [HttpDelete("{patientId:guid}/history/{entryId:guid}")]
    [Authorize(Roles = WriteRoles)]
    public async Task<IActionResult> Delete(Guid patientId, Guid entryId)
    {
        var entry = await FindEntryAsync(patientId, entryId);
        if (entry is null) return NotFound(new { message = "History entry not found" });

        _unitOfWork.Repository<PatientMedicalHistoryEntry>().Delete(entry);
        await _unitOfWork.SaveChangesAsync();

        return NoContent();
    }

    // the entry must belong to the patient in the URL, so /patients/A/history/{B's entry} is a 404
    private async Task<PatientMedicalHistoryEntry?> FindEntryAsync(Guid patientId, Guid entryId)
    {
        var entry = await _unitOfWork.Repository<PatientMedicalHistoryEntry>().GetByIdAsync(entryId);
        return entry is not null && entry.PatientId == patientId ? entry : null;
    }

    private async Task<IReadOnlyList<MedicalHistoryEntryResponse>> ListAsync(Guid patientId)
    {
        var entries = await _unitOfWork.Repository<PatientMedicalHistoryEntry>()
            .ListAsync(new PatientHistorySpecification(patientId));
        return entries.Select(ToResponse).ToList();
    }

    private void ValidateDate(MedicalHistoryEntryRequest request)
    {
        if (request.EntryDate > DateOnly.FromDateTime(DateTime.UtcNow))
            ModelState.AddModelError(nameof(request.EntryDate), "Entry date cannot be in the future.");
    }

    private Guid? CallerId() =>
        Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    private static MedicalHistoryEntryResponse ToResponse(PatientMedicalHistoryEntry e) =>
        new(e.Id, e.PatientId, e.EntryDate, e.Title, e.Notes, e.RecordedByUserId, e.CreatedAtUtc, e.UpdatedAtUtc);
}