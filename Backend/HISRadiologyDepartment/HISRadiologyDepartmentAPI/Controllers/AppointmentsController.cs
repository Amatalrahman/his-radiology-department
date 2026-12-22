using AppCore.DTOs.RequestDto.Appointment;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Appointment;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Doctors;
using Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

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
    public async Task<IActionResult> Count(AppointmentStatus status)
    {
        return Ok(service.CountAsync(status));
    }

    [HttpGet("count/date")]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<IActionResult> Count(AppointmentStatus status,DateTime from,DateTime to)
    {
        return Ok(service.CountAsync(status,from, to));
    }
}
