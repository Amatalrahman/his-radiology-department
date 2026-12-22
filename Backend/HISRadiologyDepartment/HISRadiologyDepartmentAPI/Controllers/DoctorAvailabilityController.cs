using AppCore.DTOs.RequestDto.Appointment;
using AppCore.DTOs.ResponseDto.Appointment;
using AppCore.Interfaces.IServices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Authorize]
[Route("api/doctors/{doctorId:guid}")]
public sealed class DoctorAvailabilityController(IDoctorAvailabilityService service) : AppointmentControllerBase
{
    [HttpGet("availability")]
    public Task<ActionResult<IReadOnlyList<AppointmentSlot>>> Slots(Guid doctorId, [FromQuery] AvailabilityRequest query) =>
        ExecuteAsync(() => service.GetSlotsAsync(doctorId, query, Caller()));

    [HttpGet("working-hours")]
    public Task<ActionResult<DoctorScheduleResponse>> WorkingHours(Guid doctorId) => ExecuteAsync(() => service.GetWorkingHoursAsync(doctorId, Caller()));

    [HttpPut("working-hours")]
    public Task<ActionResult<DoctorScheduleResponse>> ReplaceHours(Guid doctorId, WorkingHoursRequest request) =>
        ExecuteAsync(() => service.ReplaceWorkingHoursAsync(doctorId, request, Caller()));

    [HttpGet("time-off")]
    public Task<ActionResult<IReadOnlyList<TimeOffResponse>>> TimeOff(Guid doctorId) => ExecuteAsync(() => service.GetTimeOffAsync(doctorId, Caller()));

    [HttpPost("time-off")]
    public async Task<ActionResult<TimeOffResponse>> AddTimeOff(Guid doctorId, CreateTimeOffRequest request)
    {
        var result = await ExecuteAsync(() => service.AddTimeOffAsync(doctorId, request, Caller()));
        return result.Result is OkObjectResult { Value: TimeOffResponse entry }
            ? CreatedAtAction(nameof(TimeOff), new { doctorId }, entry) : result;
    }

    [HttpDelete("time-off/{timeOffId:guid}")]
    public Task<IActionResult> DeleteTimeOff(Guid doctorId, Guid timeOffId) =>
        ExecuteEmptyAsync(() => service.DeleteTimeOffAsync(doctorId, timeOffId, Caller()));
}
