using System.ComponentModel.DataAnnotations;
using Domain.Enums;
using HISRadiologyDepartmentAPI.Contracts.Patients;
using HISRadiologyDepartmentAPI.Services.Patients;
using Microsoft.AspNetCore.Mvc;

namespace HISRadiologyDepartmentAPI.Controllers;

[ApiController]
[Route("api/patients")]
public sealed class PatientsController(IPatientService patientService) : ControllerBase
{
    private const long MaximumRequestSize = 5 * 1024 * 1024 + 64 * 1024;

    /// <summary>Registers a patient and optionally saves a photo.</summary>
    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaximumRequestSize)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaximumRequestSize)]
    [ProducesResponseType(typeof(PatientResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<PatientResponse>> Create(
        [FromForm] CreatePatientRequest request,
        CancellationToken cancellationToken)
    {
        if (request.DateOfBirth > DateOnly.FromDateTime(DateTime.UtcNow))
        {
            ModelState.AddModelError(
                nameof(request.DateOfBirth),
                "Date of birth cannot be in the future.");
        }

        if (request.Gender.HasValue && !Enum.IsDefined(request.Gender.Value))
        {
            ModelState.AddModelError(nameof(request.Gender), "Select a valid gender.");
        }

        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        PatientResponse response;
        try
        {
            response = await patientService.CreateAsync(request, cancellationToken);
        }
        catch (PatientPhotoValidationException exception)
        {
            ModelState.AddModelError(nameof(request.Photo), exception.Message);
            return ValidationProblem(ModelState);
        }

        return Created($"/api/patients/{response.Id}", response);
    }
}
