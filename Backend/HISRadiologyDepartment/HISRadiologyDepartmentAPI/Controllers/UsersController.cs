using AppCore.DTOs.RequestDto.User;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.User;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Authorize(Roles = Roles.Administrator)]
[Route("api/users")]
public sealed class UsersController(IUserAdministrationService service) : AppointmentControllerBase
{
    [HttpGet]
    public Task<ActionResult<PagedResponse<UserAccountResponse>>> List([FromQuery] UserSearchRequest query) =>
        ExecuteAsync(() => service.GetPagedAsync(query));

    [HttpGet("{id:guid}")]
    public Task<ActionResult<UserAccountResponse>> Get(Guid id) => ExecuteAsync(() => service.GetByIdAsync(id));

    [HttpPost]
    public async Task<ActionResult<UserCreatedResponse>> Create(CreateUserRequest request)
    {
        var result = await ExecuteAsync(() => service.CreateAsync(request));
        return result.Result is OkObjectResult { Value: UserCreatedResponse created }
            ? CreatedAtAction(nameof(Get), new { id = created.User.Id }, created) : result;
    }

    [HttpPut("{id:guid}")]
    public Task<ActionResult<UserAccountResponse>> Update(Guid id, UpdateUserRequest request) =>
        ExecuteAsync(() => service.UpdateAsync(id, request, Caller().UserId));

    [HttpPost("{id:guid}/reset-password")]
    public Task<ActionResult<PasswordResetResponse>> ResetPassword(Guid id) =>
        ExecuteAsync(() => service.ResetPasswordAsync(id));
}
