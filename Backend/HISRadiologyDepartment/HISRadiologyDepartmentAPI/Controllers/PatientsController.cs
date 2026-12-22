using AppCore.DTOs.RequestDto;
using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto.Patient;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Appointments;
using Domain.Constants;
using Domain.Doctors;
using Domain.Exams;
using Domain.Patients;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace HISRadiologyDepartmentAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = $"{Roles.Administrator},{Roles.Staff},{Roles.ReferringPhysician}")]
    public class PatientsController : ControllerBase
    {
        private const string ManageRoles = $"{Roles.Administrator},{Roles.Staff}";
        private readonly IPatientService _patientService;
        private readonly IUnitOfWork _unitOfWork;

        public PatientsController(IPatientService patientService, IUnitOfWork unitOfWork)
        {
            _patientService = patientService;
            _unitOfWork = unitOfWork;
        }

        [HttpGet]
        [Authorize(Roles = ManageRoles)]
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
                if (User.IsInRole(Roles.ReferringPhysician))
                {
                    if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
                        return Forbid();

                    var hasAppointment = await _unitOfWork.Repository<Appointment>()
                        .AnyAsync(a => a.PatientId == id && a.Doctor.ApplicationUserId == userId);
                    var hasExam = hasAppointment || await _unitOfWork.Repository<RadiologyExam>()
                        .AnyAsync(e => e.PatientId == id && e.RequestedById == userId);
                    if (!hasExam) return Forbid();
                }

                var patient = await _patientService.GetByIdAsync(id);
                return Ok(patient);
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpGet("search")]
        [Authorize(Roles = ManageRoles)]
        public async Task<IActionResult> Search([FromQuery] string search)
        {
            PatientSearchDto searchDto = new PatientSearchDto { FullName = search };
            var result = await _patientService.SearchAsync(searchDto);
            return Ok(result);
        }

        [HttpPatch("{id:guid}")]
        [Authorize(Roles = ManageRoles)]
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
        [Authorize(Roles = ManageRoles)]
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
        [Authorize(Roles = ManageRoles)]
        [Consumes("multipart/form-data")]
        public async Task<ActionResult<PatientResponse>> Create([FromForm] CreatePatientRequestDto request)
        {
            if (request.DateOfBirth > DateOnly.FromDateTime(DateTime.UtcNow))
            {
                ModelState.AddModelError(
                    nameof(request.DateOfBirth),
                    "Date of birth cannot be in the future.");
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

        [HttpGet("count")]

        [Authorize(Roles = Roles.Administrator)]
        public async Task<IActionResult> Counter()
        {

            return Ok(await _unitOfWork.Repository<Patient>().CountAsync());
        }

        [HttpGet("{id:guid}/photo")]
        [Authorize(Roles = ManageRoles)]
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
        [Authorize(Roles = ManageRoles)]
        [Consumes("multipart/form-data")]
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
