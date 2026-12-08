using AppCore.DTOs.RequestDto;
using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto.Patient;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace HISRadiologyDepartmentAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = $"{Roles.Administrator} , {Roles.Staff}")]
    public class PatientsController : ControllerBase
    {
        private const long MaximumRequestSize = 5 * 1024 * 1024 + 64 * 1024;
        private readonly IPatientService _patientService;

        public PatientsController(IPatientService patientService)
        {
            _patientService = patientService;
        }

        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] PagedRequest request)
        {
            var result = await _patientService.GetAllAsync(request.Page, request.PageSize);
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
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpGet("search")]
        public async Task<IActionResult> Search([FromQuery] PatientSearchDto search)
        {
            var result = await _patientService.SearchAsync(search);
            return Ok(result);
        }

        [HttpPatch("{id:guid}")]
        public async Task<IActionResult> Update(Guid id, [FromBody] UpdatePatientDto update)
        {
            try
            {
                await _patientService.UpdateAsync(update, id);
                return NoContent();
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpDelete("{id:guid}")]
        public async Task<IActionResult> Delete(Guid id)
        {
            try
            {
                await _patientService.DeleteAsync(id);
                return NoContent();
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpPost]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(MaximumRequestSize)]
        public async Task<ActionResult<PatientResponse>> Create([FromForm] CreatePatientRequestDto request)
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
                return ValidationProblem(ModelState);

            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);

            if (!Guid.TryParse(userId, out var createdById))
                return Unauthorized();

            try
            {
                var response = await _patientService.CreateAsync(request, createdById);
                return CreatedAtAction(nameof(GetById), new { id = response.Id }, response);
            }
            catch (InvalidDataException exception)
            {
                ModelState.AddModelError(nameof(request.Photo), exception.Message);
                return ValidationProblem(ModelState);
            }
        }

        [HttpGet("{id:guid}/photo")]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        public async Task<IActionResult> GetPhoto(Guid id)
        {
            try
            {
                var photo = await _patientService.GetPhotoAsync(id);
                return File(photo.Content, photo.ContentType);
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpPut("{id:guid}/photo")]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(MaximumRequestSize)]
        public async Task<IActionResult> UpdatePhoto(Guid id, [FromForm] UpdatePatientPhotoDto request)
        {
            try
            {
                var photo = request.Photo!;
                await using var stream = photo.OpenReadStream();
                await _patientService.UpdatePhotoAsync(id, stream, photo.Length);
                return NoContent();
            }
            catch (InvalidDataException exception)
            {
                ModelState.AddModelError(nameof(request.Photo), exception.Message);
                return ValidationProblem(ModelState);
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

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
