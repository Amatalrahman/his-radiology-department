using System.Security.Claims;
using AppCore.DTOs.RequestDto.Auth;
using AppCore.DTOs.ResponseDto.Auth;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Doctors;
using Domain.Identity;
using Domain.Patients;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IJwtTokenService _tokenService;
    private readonly IIdentityAccountService _accounts;
    private readonly IUnitOfWork _unitOfWork;

    public AuthController(
        UserManager<ApplicationUser> userManager,
        IJwtTokenService tokenService,
        IIdentityAccountService accounts,
        IUnitOfWork unitOfWork)
    {
        _userManager = userManager;
        _tokenService = tokenService;
        _accounts = accounts;
        _unitOfWork = unitOfWork;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request)
    {
        var user = await _userManager.FindByNameAsync(request.Username);

        if (user is null || !user.IsActive || await _userManager.IsLockedOutAsync(user))
            return InvalidLogin();

        if (!await _userManager.CheckPasswordAsync(user, request.Password))
        {
            await _userManager.AccessFailedAsync(user);
            return InvalidLogin();
        }

        await _userManager.ResetAccessFailedCountAsync(user);

        return Ok(await BuildLoginResponseAsync(user));
    }

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<ActionResult<LoginResponse>> Register([FromBody] RegisterRequest request)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        if (request.DateOfBirth > today)
            ModelState.AddModelError(nameof(request.DateOfBirth), "Date of birth cannot be in the future.");
        else if (request.DateOfBirth < new DateOnly(1900, 1, 1))
            ModelState.AddModelError(nameof(request.DateOfBirth), "Date of birth cannot be before 1900.");

        if (!ModelState.IsValid)
            return ValidationProblem(ModelState);

        var email = request.Email.Trim();

        if (await _userManager.FindByEmailAsync(email) is not null)
        {
            ModelState.AddModelError(nameof(request.Email), "An account with this email already exists.");
            return ValidationProblem(ModelState);
        }

        // 1) Identity DB: the account, with the Patient role
        var account = await _accounts.CreateAsync(email, request.FullName.Trim(), Roles.Patient, request.Password);
        if (!account.Succeeded)
        {
            // after the email check, what is left is almost always a password-rule error
            foreach (var error in account.Errors)
                ModelState.AddModelError(nameof(request.Password), error);
            return ValidationProblem(ModelState);
        }

        // 2) App DB: the linked Patient row. The two DBs share no transaction,
        //    so if this fails we undo step 1 by hand.
        try
        {
            var patient = new Patient
            {
                FullName = request.FullName.Trim(),
                DateOfBirth = request.DateOfBirth!.Value,
                Gender = request.Gender!.Value,
                Email = email,
                PhoneNumber = request.PhoneNumber,
                ApplicationUserId = account.UserId,
                CreatedByUserId = null            // self-registered
            };

            await _unitOfWork.Repository<Patient>().AddAsync(patient);
            await _unitOfWork.SaveChangesAsync();
        }
        catch
        {
            await _accounts.DeleteAsync(account.UserId!.Value);
            throw;                                // the client gets a 500, no orphan account is left
        }

        var user = await _userManager.FindByIdAsync(account.UserId!.Value.ToString());
        return Created("/api/auth/me", await BuildLoginResponseAsync(user!));
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<UserInfo>> Me()
    {
        var id = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = id is null ? null : await _userManager.FindByIdAsync(id);

        if (user is null || !user.IsActive)
            return Unauthorized();

        var roles = await _userManager.GetRolesAsync(user);
        return Ok(await BuildUserInfoAsync(user, roles));
    }

    [HttpPost("logout")]
    public IActionResult Logout()
    {
        return NoContent();
    }

    private async Task<LoginResponse> BuildLoginResponseAsync(ApplicationUser user)
    {
        var roles = await _userManager.GetRolesAsync(user);
        var token = _tokenService.CreateToken(user, roles);

        return new LoginResponse
        {
            Token = token.Token,
            ExpiresAt = token.ExpiresAtUtc,
            User = await BuildUserInfoAsync(user, roles)
        };
    }

    private async Task<UserInfo> BuildUserInfoAsync(ApplicationUser user, IList<string> roles)
    {
        // the link between the two databases is just this Guid column
        var patient = await _unitOfWork.Repository<Patient>()
            .FirstOrDefaultAsync(p => p.ApplicationUserId == user.Id);
        var doctor = await _unitOfWork.Repository<Doctor>()
            .FirstOrDefaultAsync(d => d.ApplicationUserId == user.Id);

        return new UserInfo
        {
            Id = user.Id.ToString(),
            Username = user.UserName ?? string.Empty,
            FullName = user.FullName,
            Role = roles.FirstOrDefault() ?? string.Empty,
            PatientId = patient?.Id,
            DoctorId = doctor?.Id
        };
    }

    private ActionResult InvalidLogin() => Unauthorized(new ProblemDetails
    {
        Title = "Invalid username or password.",
        Status = StatusCodes.Status401Unauthorized
    });
}