using AppCore.DTOs.RequestDto;
using AppCore.DTOs.RequestDto.ContactMessage;
using AppCore.DTOs.RequestDto.ContactMessages;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace HISRadiologyDepartmentAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = Roles.Administrator)]
    public class ContactMessagesController : ControllerBase
    {
        private readonly IContactMessageService _contactMessageService;

        public ContactMessagesController(IContactMessageService contactMessageService)
        {
            _contactMessageService = contactMessageService;
        }

        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] PagedRequest request)
        {
            try
            {
                var result = await _contactMessageService.GetAllAsync(
                    request.Page, request.PageSize);

                return Ok(result);
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpGet("{id:guid}")]
        public async Task<IActionResult> GetById(Guid id)
        {
            try
            {
                var message = await _contactMessageService.GetByIdAsync(id);
                return Ok(message);
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpGet("search")]
        public async Task<IActionResult> Search([FromQuery] ContactMessageSearchDto search)
        {
            try
            {
                var result = await _contactMessageService.SearchAsync(search);
                return Ok(result);
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [AllowAnonymous]
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateContactMessageDto request)
        {
            try
            {
                var result = await _contactMessageService.CreateAsync(request);
                return Ok(result);
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpPatch("{id:guid}/status")]
        public async Task<IActionResult> UpdateStatus(
            Guid id, [FromQuery] ContactMessageStatus status)
        {
            try
            {
                await _contactMessageService.UpdateStatusAsync(id, status);
                return NoContent();
            }
            catch (Exception ex)
            {
                return HandleException(ex);
            }
        }

        [HttpPost("{id:guid}/respond")]
        public async Task<IActionResult> Respond(Guid id, [FromBody] string response)
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);

            if (!Guid.TryParse(userId, out var adminId))
                return Unauthorized();

            try
            {
                await _contactMessageService.RespondAsync(id, response, adminId);
                return NoContent();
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