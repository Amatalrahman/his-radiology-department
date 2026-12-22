using AppCore.DTOs.RequestDto.Appointment;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Appointment;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Doctors;
using Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Authorize]
[Route("api/appointments")]

public sealed class AppointmentsController(IAppointmentService service) : AppointmentControllerBase
{



    [HttpGet]
    public Task<ActionResult<PagedResponse<AppointmentResponse>>> List([FromQuery] AppointmentSearchRequest query) =>
        ExecuteAsync(() => service.GetPagedAsync(query, Caller()));

    [HttpGet("{id:guid}")]
    public Task<ActionResult<AppointmentResponse>> Get(Guid id) => ExecuteAsync(() => service.GetByIdAsync(id, Caller()));

    [HttpPost]
    public async Task<ActionResult<AppointmentResponse>> Create(CreateAppointmentRequest request)
    {
        var result = await ExecuteAsync(() => service.CreateAsync(request, Caller()));
        return result.Result is OkObjectResult { Value: AppointmentResponse created }
            ? CreatedAtAction(nameof(Get), new { id = created.Id }, created) : result;
    }

    [HttpPost("{id:guid}/reschedule")]
    public Task<ActionResult<AppointmentResponse>> Reschedule(Guid id, RescheduleAppointmentRequest request) =>
        ExecuteAsync(() => service.RescheduleAsync(id, request, Caller()));

    [HttpPost("{id:guid}/cancel")]
    public Task<ActionResult<AppointmentResponse>> Cancel(Guid id, CancelAppointmentRequest request) =>
        ExecuteAsync(() => service.CancelAsync(id, request, Caller()));

    [HttpPost("{id:guid}/status")]
    public Task<ActionResult<AppointmentResponse>> Status(Guid id, UpdateAppointmentStatusRequest request) =>
        ExecuteAsync(() => service.UpdateStatusAsync(id, request, Caller()));

    [HttpPost("{id:guid}/calendar-sync")]
    public Task<ActionResult<AppointmentResponse>> RetrySync(Guid id) => ExecuteAsync(() => service.RetryCalendarSyncAsync(id, Caller()));

    [HttpGet("count")]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<IActionResult> Count([FromQuery, BindRequired] AppointmentStatus status)
    {
        return Ok(await service.CountAsync(status));
    }

    /// from and to are clinic calendar dates (yyyy-MM-dd), both included.
    [HttpGet("count/date")]
    [Authorize(Roles = Roles.Administrator)]
    public Task<ActionResult<List<CountGraphResponseDto>>> Count(
        [FromQuery, BindRequired] AppointmentStatus status, [FromQuery, BindRequired] DateOnly from, [FromQuery, BindRequired] DateOnly to) =>
        ExecuteAsync(() => service.CountAsync(status, from, to));

    /// from and to are UTC instants like in the list endpoint; leave them out to count everything.
    [HttpGet("count/status")]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<IActionResult> CountByStatus([FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to)
    {
        return Ok(await service.CountByStatusAsync(from, to));
    }
}
