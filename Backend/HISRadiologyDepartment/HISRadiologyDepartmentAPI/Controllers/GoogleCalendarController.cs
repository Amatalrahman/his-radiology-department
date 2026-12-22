using AppCore.DTOs.ResponseDto.Appointment;
using AppCore.Interfaces.IServices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Authorize]
[Route("api/doctors/me/google-calendar")]
public sealed class GoogleCalendarController(IGoogleCalendarConnectionService service) : AppointmentControllerBase
{
    [HttpGet]
    public Task<ActionResult<GoogleConnectionResponse>> Status() => ExecuteAsync(() => service.GetStatusAsync(Caller()));

    [HttpPost("connect")]
    public Task<ActionResult<GoogleAuthorizationResponse>> Connect() => ExecuteAsync(() => service.ConnectAsync(Caller()));

    [HttpDelete]
    public Task<IActionResult> Disconnect() => ExecuteEmptyAsync(() => service.DisconnectAsync(Caller()));

    [AllowAnonymous]
    [HttpGet("/api/integrations/google-calendar/callback")]
    public Task<IActionResult> Callback([FromQuery] string? state, [FromQuery] string? code, [FromQuery] string? error,
        CancellationToken cancellationToken) => ExecuteEmptyAsync(() => service.CompleteAuthorizationAsync(state, code, error, cancellationToken));
}
