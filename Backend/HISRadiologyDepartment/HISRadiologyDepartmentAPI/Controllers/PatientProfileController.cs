using System.Security.Claims;
using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto.Patient;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Patients;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Route("api/patients")]
public class PatientProfileController : ControllerBase
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IIdentityAccountService _accounts;

    public PatientProfileController(IUnitOfWork unitOfWork, IIdentityAccountService accounts)
    {
        _unitOfWork = unitOfWork;
        _accounts = accounts;
    }

    [HttpGet("me")]
    [Authorize(Roles = Roles.Patient)]
    public async Task<ActionResult<PatientResponseDto>> GetMine()
    {
        var patient = await FindMineAsync();
        return patient is null ? NoLinkedRecord() : Ok(ToDto(patient));
    }

    [HttpPatch("me")]
    [Authorize(Roles = Roles.Patient)]
    public async Task<IActionResult> UpdateMine([FromBody] UpdateOwnProfileDto dto)
    {
        var patient = await FindMineAsync();
        if (patient is null) return NoLinkedRecord();

        patient.PhoneNumber = dto.PhoneNumber ?? patient.PhoneNumber;
        patient.Address = dto.Address ?? patient.Address;
        patient.UpdatedAtUtc = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync();

        return NoContent();
    }

    /// Staff/Admin: give an existing patient a sign-in account (username = the patient's email).
    [HttpPost("{id:guid}/account")]
    [Authorize(Roles = $"{Roles.Administrator},{Roles.Staff}")]
    public async Task<IActionResult> CreateAccount(Guid id)
    {
        var patient = await _unitOfWork.Repository<Patient>().GetByIdAsync(id);
        if (patient is null) return NotFound(new { message = "Patient not found" });

        if (patient.ApplicationUserId.HasValue)
            return Conflict(new ProblemDetails { Title = "This patient already has an account.", Status = 409 });

        if (string.IsNullOrWhiteSpace(patient.Email))
            return BadRequest(new ProblemDetails { Title = "Add an email address to the patient first.", Status = 400 });

        // 1) Identity DB: the account
        var account = await _accounts.CreateAsync(patient.Email, patient.FullName, Roles.Patient);
        if (!account.Succeeded)
            return BadRequest(new ProblemDetails { Title = string.Join(" ", account.Errors), Status = 400 });

        // 2) App DB: link it. Undo step 1 if this fails.
        try
        {
            patient.ApplicationUserId = account.UserId;
            patient.UpdatedAtUtc = DateTime.UtcNow;
            await _unitOfWork.SaveChangesAsync();
        }
        catch
        {
            await _accounts.DeleteAsync(account.UserId!.Value);
            throw;
        }

        return Created($"/api/patients/{id}", new
        {
            userId = account.UserId,
            username = patient.Email,
            temporaryPassword = account.TemporaryPassword
        });
    }

    private async Task<Patient?> FindMineAsync()
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return null;
        return await _unitOfWork.Repository<Patient>().FirstOrDefaultAsync(p => p.ApplicationUserId == userId);
    }

    private ActionResult NoLinkedRecord() =>
        NotFound(new { message = "No patient record is linked to this account." });

    private static PatientResponseDto ToDto(Patient p) => new()
    {
        Id = p.Id,
        FullName = p.FullName,
        DateOfBirth = p.DateOfBirth,
        Gender = p.Gender,
        Email = p.Email,
        PhoneNumber = p.PhoneNumber,
        Address = p.Address,
        PhotoStorageKey = p.PhotoStorageKey,
        CreatedAtUtc = p.CreatedAtUtc,
        UpdatedAtUtc = p.UpdatedAtUtc
    };
}