using AppCore.DTOs.RequestDto.Doctor;
using AppCore.DTOs.ResponseDto.Doctor;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Doctors;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Route("api/doctors")]
public class DoctorsController : ControllerBase
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IIdentityAccountService _accounts;

    public DoctorsController(IUnitOfWork unitOfWork, IIdentityAccountService accounts)
    {
        _unitOfWork = unitOfWork;
        _accounts = accounts;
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