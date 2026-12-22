using System.Security.Claims;
using AppCore.Common;
using AppCore.DTOs.RequestDto.Exam;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Exam;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Route("api/exams")]
[Authorize]
public class ExamsController : ControllerBase
{
    private const string ReadRoles =
        $"{Roles.Administrator},{Roles.Staff},{Roles.Radiologist},{Roles.ReferringPhysician},{Roles.Patient}";

    private const string RequestRoles =
        $"{Roles.Administrator},{Roles.Staff},{Roles.ReferringPhysician}";

    private const string StatusRoles =
        $"{Roles.Administrator},{Roles.Staff},{Roles.Radiologist},{Roles.ReferringPhysician}";

    private readonly IRadiologyExamService _examService;

    public ExamsController(IRadiologyExamService examService)
    {
        _examService = examService;
    }

    [HttpGet]
    [Authorize(Roles = ReadRoles)]
    public async Task<ActionResult<PagedResponse<ExamResponseDto>>> GetAll([FromQuery] ExamSearchDto query)
    {
        var caller = GetCaller();
        if (caller is null) return Unauthorized();

        try
        {
            var result = await _examService.GetPagedAsync(query, caller);
            return Ok(result);
        }
        catch (Exception ex) when (IsHandled(ex))
        {
            return HandleException(ex);
        }
    }

    [HttpGet("{id:guid}")]
    [Authorize(Roles = ReadRoles)]
    public async Task<ActionResult<ExamResponseDto>> GetById(Guid id)
    {
        var caller = GetCaller();
        if (caller is null) return Unauthorized();

        try
        {
            var result = await _examService.GetByIdAsync(id, caller);
            return Ok(result);
        }
        catch (Exception ex) when (IsHandled(ex))
        {
            return HandleException(ex);
        }
    }

    /// Estimated price per modality, for everyone who may request an exam.
    [HttpGet("prices")]
    [Authorize(Roles = RequestRoles)]
    public ActionResult<IEnumerable<ExamPriceResponseDto>> GetPrices() =>
        Ok(ExamPrices.All.Select(price => new ExamPriceResponseDto(price.Key, price.Value, ExamPrices.Currency)));

    [HttpPost]
    [Authorize(Roles = RequestRoles)]
    public async Task<ActionResult<ExamResponseDto>> Create([FromBody] CreateExamRequestDto request)
    {
        var caller = GetCaller();
        if (caller is null) return Unauthorized();

        try
        {
            var created = await _examService.CreateAsync(request, caller);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }
        catch (Exception ex) when (IsHandled(ex))
        {
            return HandleException(ex);
        }
    }

    [HttpPost("{id:guid}/status")]
    [Authorize(Roles = StatusRoles)]
    public async Task<ActionResult<ExamResponseDto>> UpdateStatus(Guid id, [FromBody] UpdateExamStatusRequestDto request)
    {
        var caller = GetCaller();
        if (caller is null) return Unauthorized();

        try
        {
            var updated = await _examService.UpdateStatusAsync(id, request, caller);
            return Ok(updated);
        }
        catch (Exception ex) when (IsHandled(ex))
        {
            return HandleException(ex);
        }
    }

    [HttpPut("{id:guid}/report")]
    [Authorize(Roles = Roles.Radiologist)]
    public async Task<ActionResult<ExamResponseDto>> SaveReport(Guid id, [FromBody] SaveExamReportRequestDto request)
    {
        var caller = GetCaller();
        if (caller is null) return Unauthorized();

        try
        {
            var updated = await _examService.SaveReportAsync(id, request, caller);
            return Ok(updated);
        }
        catch (Exception ex) when (IsHandled(ex))
        {
            return HandleException(ex);
        }
    }


    [HttpGet("count")]

    [Authorize(Roles = Roles.Administrator)]
    public async Task<IActionResult> Count()
    {
        return Ok(await _examService.Count());
    }

    [HttpGet("count/status")]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<IActionResult> CountByStatus([FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to)
    {
        return Ok(await _examService.CountByStatusAsync(from, to));
    }

    [HttpGet("count/modality")]
    [Authorize(Roles = Roles.Administrator)]
    public async Task<IActionResult> CountByModality([FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to)
    {
        return Ok(await _examService.CountByModalityAsync(from, to));
    }

    private ExamCallerContext? GetCaller()
    {
        var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(idClaim, out var userId))
            return null;

        var role = Roles.All.FirstOrDefault(r => User.IsInRole(r));
        if (role is null)
            return null;

        var fullName = User.FindFirstValue("fullName")
            ?? User.FindFirstValue(ClaimTypes.Name)
            ?? string.Empty;

        return new ExamCallerContext(userId, role, fullName);
    }

    private static bool IsHandled(Exception ex) => ex is
        ValidationException
        or NotFoundException
        or ForbiddenException
        or ConflictException
        or DbUpdateConcurrencyException
        or ArgumentOutOfRangeException;

    private ActionResult HandleException(Exception ex) => ex switch
    {
        ValidationException vex => BadRequest(new ValidationProblemDetails(
            vex.Errors.ToDictionary(kv => kv.Key, kv => kv.Value))
        {
            Title = vex.Message,
            Status = StatusCodes.Status400BadRequest
        }),

        NotFoundException nf => NotFound(new ProblemDetails
        {
            Title = nf.Message,
            Status = StatusCodes.Status404NotFound
        }),

        ForbiddenException fb => StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails
        {
            Title = "Access denied",
            Detail = fb.Message,
            Status = StatusCodes.Status403Forbidden
        }),

        ConflictException cf => Conflict(new ProblemDetails
        {
            Title = cf.Message,
            Detail = cf.Message,
            Status = StatusCodes.Status409Conflict
        }),

        DbUpdateConcurrencyException => Conflict(new ProblemDetails
        {
            Title = "Conflict detected",
            Detail = "This examination was modified by another user. Please refresh and try again.",
            Status = StatusCodes.Status409Conflict
        }),

        ArgumentOutOfRangeException aor => BadRequest(new ProblemDetails
        {
            Title = aor.Message,
            Status = StatusCodes.Status400BadRequest
        }),

        _ => StatusCode(StatusCodes.Status500InternalServerError, new ProblemDetails
        {
            Title = "Internal server error",
            Status = StatusCodes.Status500InternalServerError
        })
    };
}
