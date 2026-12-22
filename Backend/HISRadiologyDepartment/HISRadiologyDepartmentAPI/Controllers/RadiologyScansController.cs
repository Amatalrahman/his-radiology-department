using AppCore.DTOs.RequestDto.RadiologyScans;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Doctors;
using Domain.Radiology_Scans;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace HISRadiologyDepartmentAPI.Controllers
{
    [Route("api/radiology-scans")]
    [ApiController]
    [Authorize]
    public class RadiologyScansController : ControllerBase
    {
        private readonly IRadiologyScansService _scansService;
        private readonly IUnitOfWork _unitOfWork;

        public RadiologyScansController(IRadiologyScansService scansService,IUnitOfWork unitOfWork)
        {
            _scansService = scansService;
            _unitOfWork = unitOfWork;
        }

  

        [HttpPost("upload")]
        [Authorize(Roles = "Administrator,Radiologist,Staff")]
        [Consumes("multipart/form-data")]
        public async Task<IActionResult> Upload([FromForm] UploadScanDto dto)
        {
            var userId = GetCurrentUserId();

            var result = await _scansService.UploadAsync(dto, userId);

            return CreatedAtAction(
                nameof(GetById),
                new { id = result.Id },
                result);
        }

     

        [HttpGet("{id:guid}")]
        [Authorize(Roles = "Administrator,Radiologist,ReferringPhysician,Staff")]
        public async Task<IActionResult> GetById(Guid id)
        {
            var result = await _scansService.GetByIdAsync(id);

            if (result is null)
                return NotFound(new { message = "Scan not found." });

            return Ok(result);
        }

        [HttpGet]
        [Authorize(Roles = "Administrator,Radiologist,Staff")]
        public async Task<IActionResult> GetAll(
            [FromQuery] int pageNumber = 1,
            [FromQuery] int pageSize = 10)
        {
            var result = await _scansService.GetAllAsync(
                pageNumber, pageSize);

            return Ok(result);
        }

        [HttpGet("search")]
        [Authorize(Roles = "Administrator,Radiologist,ReferringPhysician,Staff")]
        public async Task<IActionResult> Search(
            [FromQuery] ScanSearchDto search)
        {
            var result = await _scansService.SearchAsync(search);

            return Ok(result);
        }

        [HttpGet("{id:guid}/download")]
        [Authorize(Roles = "Administrator,Radiologist,ReferringPhysician,Staff")]
        public async Task<IActionResult> Download(Guid id)
        {
            var result = await _scansService.DownloadAsync(id);

            return File(
                result.Content,
                result.ContentType,
                enableRangeProcessing: true);
        }

        // Patient endpoints

        [HttpGet("my")]
        [Authorize(Roles = "Patient")]
        public async Task<IActionResult> GetMyScans(
            [FromQuery] int pageNumber = 1,
            [FromQuery] int pageSize = 10)
        {
            var userId = GetCurrentUserId();

            var result = await _scansService.GetMyScansAsync(
                userId, pageNumber, pageSize);

            return Ok(result);
        }

        [HttpGet("my/search")]
        [Authorize(Roles = "Patient")]
        public async Task<IActionResult> SearchMyScans(
            [FromQuery] ScanSearchDto search)
        {
            var userId = GetCurrentUserId();

            var result = await _scansService.SearchMyScansAsync(
                userId, search);

            return Ok(result);
        }

        [HttpGet("my/{id:guid}")]
        [Authorize(Roles = "Patient")]
        public async Task<IActionResult> GetMyScanById(Guid id)
        {
            var userId = GetCurrentUserId();

            var result = await _scansService.GetMyScansByIdAsync(
                userId, id);

            return Ok(result);
        }

        [HttpGet("my/{id:guid}/download")]
        [Authorize(Roles = "Patient")]
        public async Task<IActionResult> DownloadMyScan(Guid id)
        {
            var userId = GetCurrentUserId();

            var result = await _scansService.DownloadMyScanAsync(
                userId, id);

            return File(
                result.Content,
                result.ContentType,
                enableRangeProcessing: true);
        }

  

        // Helper method

        private Guid GetCurrentUserId()
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);

            if (!Guid.TryParse(userId, out var id))
                throw new UnauthorizedAccessException(
                    "Invalid user identity.");

            return id;
        }
    }
}