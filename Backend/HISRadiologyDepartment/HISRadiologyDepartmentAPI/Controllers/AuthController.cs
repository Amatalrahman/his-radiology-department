using AppCore.DTOs.RequestDto.Auth;
using AppCore.DTOs.ResponseDto.Auth;
using AppCore.Interfaces.IServices;
using Domain.Identity;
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

    public AuthController(
        UserManager<ApplicationUser> userManager,
        IJwtTokenService tokenService)
    {
        _userManager = userManager;
        _tokenService = tokenService;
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
            await _userManager.AccessFailedAsync(user);   // +1 failed attempt
            return InvalidLogin();
        }

        await _userManager.ResetAccessFailedCountAsync(user); // success clears the counter

        var roles = await _userManager.GetRolesAsync(user);
        var result = _tokenService.CreateToken(user, roles);

        return Ok(new LoginResponse
        {
            Token = result.Token,
            ExpiresAt = result.ExpiresAtUtc,
            User = new UserInfo
            {
                Id = user.Id.ToString(),
                Username = user.UserName ?? string.Empty,
                FullName = user.FullName,
                Role = roles.FirstOrDefault() ?? string.Empty
            }
        });
    }
    [HttpPost("logout")]
    public IActionResult Logout()
    {
        return NoContent();
    }
    private ActionResult InvalidLogin() => Unauthorized(new ProblemDetails
    {
        Title = "Invalid username or password.",
        Status = StatusCodes.Status401Unauthorized
    });
}