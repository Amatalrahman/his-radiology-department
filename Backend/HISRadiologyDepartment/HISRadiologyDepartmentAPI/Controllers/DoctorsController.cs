using AppCore.DTOs.RequestDto.Doctor;
using AppCore.DTOs.ResponseDto.Doctor;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Doctors;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;
using Microsoft.EntityFrameworkCore;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Route("api/doctors")]
public class DoctorsController : ControllerBase
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IIdentityAccountService _accounts;
    private readonly ILogger<DoctorsController> _logger;

    public DoctorsController(
        IUnitOfWork unitOfWork,
        IIdentityAccountService accounts,
        ILogger<DoctorsController> logger)
    {
        _unitOfWork = unitOfWork;
        _accounts = accounts;
        _logger = logger;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<IEnumerable<DoctorResponse>>> GetAll()
    {
        var doctors = (await _unitOfWork.Repository<Doctor>().GetAllAsync())
            .OrderBy(d => d.FullName)
            .ToList();

        var isAdmin = User.IsInRole(Roles.Administrator);
        var result = new List<DoctorResponse>();
        foreach (var doctor in doctors)
            result.Add(await ToResponseAsync(doctor, isAdmin));

        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    public async Task<ActionResult<DoctorResponse>> GetById(Guid id)
    {
        var doctor = await _unitOfWork.Repository<Doctor>().GetByIdAsync(id);
        if (doctor is null) return NotFound(new { message = "Doctor not found" });

        return Ok(await ToResponseAsync(doctor, User.IsInRole(Roles.Administrator)));
    }

    [HttpPost]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<ActionResult<DoctorResponse>> Create([FromBody] CreateDoctorRequest request)
    {
        if (request.Role == Roles.Patient || !Roles.All.Contains(request.Role))
            ModelState.AddModelError(nameof(request.Role),
                "Role must be Administrator, Staff, Radiologist or ReferringPhysician.");

        var email = request.Email.Trim();
        var emailLower = email.ToLowerInvariant();

        if (await _unitOfWork.Repository<Doctor>().AnyAsync(d => d.Email != null && d.Email.ToLower() == emailLower))
            ModelState.AddModelError(nameof(request.Email), "A doctor with this email already exists.");

        if (!ModelState.IsValid)
            return ValidationProblem(ModelState);

        // 1) Identity DB: the account, with a generated temporary password
        var account = await _accounts.CreateAsync(email, request.FullName.Trim(), request.Role);
        if (!account.Succeeded)
        {
            foreach (var error in account.Errors)
                ModelState.AddModelError(nameof(request.Email), error);
            return ValidationProblem(ModelState);
        }

        // 2) App DB: the doctor row linked to that account. Undo step 1 if this fails.
        var doctor = new Doctor
        {
            FullName = request.FullName.Trim(),
            Specialty = request.Specialty.Trim(),
            Bio = request.Bio.Trim(),
            YearsOfExperience = request.YearsOfExperience,
            Email = email,
            ApplicationUserId = account.UserId
        };

        try
        {
            await _unitOfWork.Repository<Doctor>().AddAsync(doctor);
            await _unitOfWork.SaveChangesAsync();
        }
        catch
        {
            await _accounts.DeleteAsync(account.UserId!.Value);
            throw;
        }

        var response = await ToResponseAsync(doctor, includeRole: true);
        response.TemporaryPassword = account.TemporaryPassword;

        return CreatedAtAction(nameof(GetById), new { id = doctor.Id }, response);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<ActionResult<DoctorResponse>> Update(Guid id, [FromBody] UpdateDoctorRequest request)
    {
        var repo = _unitOfWork.Repository<Doctor>();
        var doctor = await repo.GetByIdAsync(id);
        if (doctor is null) return NotFound(new { message = "Doctor not found" });

        if (request.Role == Roles.Patient || !Roles.All.Contains(request.Role))
            ModelState.AddModelError(nameof(request.Role),
                "Role must be Administrator, Staff, Radiologist or ReferringPhysician.");

        var email = request.Email.Trim();
        var emailLower = email.ToLowerInvariant();
        if (await repo.AnyAsync(d => d.Id != id && d.Email != null && d.Email.ToLower() == emailLower))
            ModelState.AddModelError(nameof(request.Email), "A doctor with this email already exists.");

        if (!ModelState.IsValid) return ValidationProblem(ModelState);

        var userId = doctor.ApplicationUserId;
        string? currentRole = null;

        if (userId.HasValue)
        {
            currentRole = await _accounts.GetRoleAsync(userId.Value);

            // all checks first, so we never change anything and then refuse
            if (currentRole != request.Role)
            {
                if (userId.Value == CallerId())
                    return ConflictProblem("You cannot change your own role.");
                if (await IsLastActiveAdminAsync(currentRole))
                    return ConflictProblem("The last active Administrator cannot be demoted.");
            }

            // Identity writes: the likelier failure (email clash) goes first
            var profile = await _accounts.UpdateProfileAsync(userId.Value, email, request.FullName.Trim());
            if (!profile.Succeeded)
            {
                foreach (var error in profile.Errors) ModelState.AddModelError(nameof(request.Email), error);
                return ValidationProblem(ModelState);
            }

            if (currentRole != request.Role)
            {
                var change = await _accounts.ChangeRoleAsync(userId.Value, request.Role);
                if (!change.Succeeded)
                {
                    foreach (var error in change.Errors) ModelState.AddModelError(nameof(request.Role), error);
                    return ValidationProblem(ModelState);
                }
            }
        }

        doctor.FullName = request.FullName.Trim();
        doctor.Specialty = request.Specialty.Trim();
        doctor.Bio = request.Bio.Trim();
        doctor.YearsOfExperience = request.YearsOfExperience;
        doctor.Email = email;
        doctor.UpdatedAtUtc = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync();

        return Ok(await ToResponseAsync(doctor, includeRole: true));
    }

    [HttpGet ("count")]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<IActionResult> Count()
    {
        return Ok( await _unitOfWork.Repository<Doctor>().CountAsync());
    }

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<IActionResult> Delete(Guid id)
    {
        var repo = _unitOfWork.Repository<Doctor>();
        var doctor = await repo.GetByIdAsync(id);
        if (doctor is null) return NotFound(new { message = "Doctor not found" });

        var userId = doctor.ApplicationUserId;
        if (userId.HasValue)
        {
            if (userId.Value == CallerId())
                return ConflictProblem("You cannot delete your own account.");

            var role = await _accounts.GetRoleAsync(userId.Value);
            if (await IsLastActiveAdminAsync(role))
                return ConflictProblem("The last active Administrator cannot be deleted.");
        }

        try
        {
            repo.Delete(doctor);
            await _unitOfWork.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // later phases add tables (appointments, exams) that point at Doctors
            return ConflictProblem("This doctor is referenced by other records and cannot be deleted.");
        }

        if (userId.HasValue)
        {
            var result = await _accounts.DeactivateAsync(userId.Value);
            if (!result.Succeeded)
                _logger.LogWarning("Doctor {DoctorId} deleted but account {UserId} was not deactivated: {Errors}",
                    id, userId, string.Join("; ", result.Errors));
        }

        return NoContent();
    }

    private Guid? CallerId() =>
        Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    private async Task<bool> IsLastActiveAdminAsync(string? role) =>
        role == Roles.Administrator
        && await _accounts.CountActiveInRoleAsync(Roles.Administrator) <= 1;

    private ActionResult ConflictProblem(string title) =>
        Conflict(new ProblemDetails { Title = title, Status = StatusCodes.Status409Conflict });

    private async Task<DoctorResponse> ToResponseAsync(Doctor doctor, bool includeRole)
    {
        string? role = null;
        if (includeRole && doctor.ApplicationUserId.HasValue)
            role = await _accounts.GetRoleAsync(doctor.ApplicationUserId.Value);

        return new DoctorResponse
        {
            Id = doctor.Id,
            FullName = doctor.FullName,
            Specialty = doctor.Specialty,
            Bio = doctor.Bio,
            YearsOfExperience = doctor.YearsOfExperience,
            Email = doctor.Email,
            Role = role
        };
    }
}