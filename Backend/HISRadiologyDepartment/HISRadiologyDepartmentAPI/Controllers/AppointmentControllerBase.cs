using System.Security.Claims;
using AppCore.Common;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

public abstract class AppointmentControllerBase : ControllerBase
{
    protected AppointmentCallerContext Caller()
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            throw new ForbiddenException("A valid user identity is required.");
        var role = Roles.All.FirstOrDefault(User.IsInRole) ?? throw new ForbiddenException();
        return new AppointmentCallerContext(id, role, User.FindFirstValue("fullName") ?? User.FindFirstValue(ClaimTypes.Name) ?? string.Empty);
    }

    protected async Task<ActionResult<T>> ExecuteAsync<T>(Func<Task<T>> action)
    {
        try { return Ok(await action()); }
        catch (Exception ex) when (ex is ValidationException or NotFoundException or ForbiddenException or ConflictException or ArgumentOutOfRangeException)
        { return Error(ex); }
    }

    protected async Task<IActionResult> ExecuteEmptyAsync(Func<Task> action)
    {
        try { await action(); return NoContent(); }
        catch (Exception ex) when (ex is ValidationException or NotFoundException or ForbiddenException or ConflictException or ArgumentOutOfRangeException)
        { return Error(ex); }
    }

    protected ObjectResult Error(Exception exception) => exception switch
    {
        ValidationException validation => BadRequest(new ValidationProblemDetails(validation.Errors.ToDictionary(e => e.Key, e => e.Value))
        { Title = validation.Message, Status = 400 }),
        NotFoundException missing => NotFound(new ProblemDetails { Title = missing.Message, Status = 404 }),
        ForbiddenException forbidden => StatusCode(403, new ProblemDetails { Title = "Access denied", Detail = forbidden.Message, Status = 403 }),
        ConflictException conflict => Conflict(new ProblemDetails { Title = conflict.Message, Status = 409 }),
        _ => BadRequest(new ProblemDetails { Title = exception.Message, Status = 400 })
    };
}
