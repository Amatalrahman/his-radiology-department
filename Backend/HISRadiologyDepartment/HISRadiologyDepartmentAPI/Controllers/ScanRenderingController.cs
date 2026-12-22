using System.Security.Claims;
using AppCore.Common;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Authorize]
[Route("api/radiology-scans")]
[TypeFilter(typeof(ScanRenderingExceptionFilter))]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class ScanRenderingController(IScanRenderingService service) : ControllerBase
{
    private const string ClinicalRoles = "Administrator,Staff,Radiologist,ReferringPhysician";

    [HttpGet("{id:guid}/frames")]
    [Authorize(Roles = ClinicalRoles)]
    public async Task<IActionResult> Frames(Guid id, CancellationToken cancellationToken) =>
        Ok(await service.GetFramesAsync(id, Caller(), cancellationToken));

    [HttpGet("{id:guid}/frames/{frameIndex:int}/rendered")]
    [Authorize(Roles = ClinicalRoles)]
    public async Task<IActionResult> Render(Guid id, int frameIndex, CancellationToken cancellationToken) =>
        File(await service.RenderAsync(id, frameIndex, Caller(), cancellationToken), "image/png");

    [HttpGet("series/{seriesUid}/instances")]
    [Authorize(Roles = ClinicalRoles)]
    public async Task<IActionResult> Series(string seriesUid, [FromQuery] Guid? patientId, [FromQuery] string? studyUid, CancellationToken cancellationToken) =>
        Ok(await service.GetSeriesAsync(seriesUid, patientId, studyUid, Caller(), cancellationToken));

    [HttpGet("my/{id:guid}/frames")]
    [Authorize(Roles = Roles.Patient)]
    public Task<IActionResult> MyFrames(Guid id, CancellationToken cancellationToken) => Frames(id, cancellationToken);

    [HttpGet("my/{id:guid}/frames/{frameIndex:int}/rendered")]
    [Authorize(Roles = Roles.Patient)]
    public Task<IActionResult> MyRender(Guid id, int frameIndex, CancellationToken cancellationToken) => Render(id, frameIndex, cancellationToken);

    [HttpGet("my/series/{seriesUid}/instances")]
    [Authorize(Roles = Roles.Patient)]
    public Task<IActionResult> MySeries(string seriesUid, [FromQuery] Guid? patientId, [FromQuery] string? studyUid, CancellationToken cancellationToken) =>
        Series(seriesUid, patientId, studyUid, cancellationToken);

    private ScanCallerContext Caller()
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)) throw new ForbiddenException();
        return new(id, Roles.All.FirstOrDefault(User.IsInRole) ?? throw new ForbiddenException());
    }
}

public sealed class ScanRenderingExceptionFilter : IExceptionFilter
{
    public void OnException(ExceptionContext context)
    {
        var status = context.Exception switch
        { ValidationException => 400, NotFoundException => 404, ForbiddenException => 403, UnsupportedDicomException => 415, ConflictException => 409, _ => 0 };
        if (status == 0) return;
        context.Result = new ObjectResult(context.Exception is ValidationException validation
            ? new ValidationProblemDetails(validation.Errors.ToDictionary(e => e.Key, e => e.Value)) { Title = validation.Message, Status = status }
            : new ProblemDetails { Title = context.Exception.Message, Status = status }) { StatusCode = status };
        context.ExceptionHandled = true;
    }
}
