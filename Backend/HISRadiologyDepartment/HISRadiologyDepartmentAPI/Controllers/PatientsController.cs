
using AppCore.DTOs.RequestDto.Patient;
using AppCore.Interfaces.IServices;
using AppCore.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace HISRadiologyDepartmentAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class PatientsController : ControllerBase
    {
        private const long MaximumRequestSize = 5 * 1024 * 1024 + 64 * 1024;
        private readonly IPatientService _patientService;

        public PatientsController(IPatientService patientService)
        {
            _patientService = patientService;
        }

        
        [HttpPost]
        public async Task<IActionResult> Create(
            [FromBody] RegisterPatientDto dto)
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);

            if (!Guid.TryParse(userId, out var createdById))
                return Unauthorized();

            await _patientService.CreateAsync(dto, createdById);

            return StatusCode(StatusCodes.Status201Created,
                new { message = "Patient created successfully" });
        }

      
        [HttpGet]
        public async Task<IActionResult> GetAll(
            [FromQuery] int pageNumber = 1,
            [FromQuery] int pageSize = 10)
        {
            var result = await _patientService.GetAllAsync(
                pageNumber, pageSize);

            return Ok(result);
        }

      
        [HttpGet("{id:guid}")]
        public async Task<IActionResult> GetById(Guid id)
        {
            try
            {
                var patient = await _patientService.GetByIdAsync(id);
                return Ok(patient);
            }
            catch (Exception ex) { 
                HandleException(ex);
            }

            return NoContent();
        }

   
        [HttpGet("search")]
        public async Task<IActionResult> Search(
            [FromQuery] PatientSearchDto search)
        {
            var result = await _patientService.SearchAsync(search);

            return Ok(result);
        }

       
        [HttpPatch("{id:guid}")]
        public async Task<IActionResult> Update(
            Guid id,
            [FromBody] UpdatePatientDto update)
        {
            await _patientService.UpdateAsync(update, id);

            return NoContent();
        }

        [HttpPost]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(MaximumRequestSize)]
        [RequestFormLimits(MultipartBodyLengthLimit = MaximumRequestSize)]
        [ProducesResponseType(typeof(PatientResponse), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        public async Task<ActionResult<PatientResponse>> Create([FromForm] CreatePatientRequest request, CancellationToken cancellationToken)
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




        //Helpers
        private IActionResult HandleException(Exception ex)
        {
            return ex switch
            {
                KeyNotFoundException =>
                    NotFound(new { message = ex.Message }),

                ArgumentException =>
                    BadRequest(new { message = ex.Message }),

                InvalidOperationException =>
                    BadRequest(new { message = ex.Message }),

                UnauthorizedAccessException =>
                    Forbid(),

                _ =>
                    StatusCode(500, new { message = "Internal server error" })
            };
        }
    }
}
