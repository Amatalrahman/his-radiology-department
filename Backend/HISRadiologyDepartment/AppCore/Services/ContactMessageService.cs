using AppCore.DTOs.RequestDto.ContactMessage;
using AppCore.DTOs.RequestDto.ContactMessages;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.ContactMessage;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Specifications;
using Domain.Contact_Message;
using Domain.Enums;
using System.Linq.Expressions;

namespace AppCore.Services
{
    public class ContactMessageService : IContactMessageService
    {
        private readonly IUnitOfWork _unitOfWork;

        public ContactMessageService(IUnitOfWork unitOfWork)
        {
            _unitOfWork = unitOfWork;
        }

        public async Task<ContactMessageResponseDto> CreateAsync(CreateContactMessageDto dto)
        {
            ContactMessage contactMessage = MapToEntity(dto);

            await _unitOfWork.Repository<ContactMessage>().AddAsync(contactMessage);
            await _unitOfWork.SaveChangesAsync();

            return new ContactMessageResponseDto
            {
                Id = contactMessage.Id,
                FullName = contactMessage.FullName,
                Email = contactMessage.Email,
                Subject = contactMessage.Subject,
                Message = contactMessage.Message,
                CreatedAtUtc = contactMessage.CreatedAtUtc,
                Status = contactMessage.Status
            };
        }

        public async Task<PagedResponse<ContactMessageResponseDto>> GetAllAsync(
            int pageNumber, int pageSize)
        {
            var messages = await _unitOfWork.Repository<ContactMessage>()
                .GetPagedAsync(pageNumber, pageSize, ContactMessageSelector());

            return new PagedResponse<ContactMessageResponseDto>
            {
                Items = messages.Items,
                TotalCount = messages.TotalCount,
                Page = pageNumber,
                PageSize = pageSize
            };
        }

        public async Task<PagedResponse<ContactMessageResponseDto>> SearchAsync(
            ContactMessageSearchDto search)
        {
            var repository = _unitOfWork.Repository<ContactMessage>();

            var specification = new ContactMessageSpecification(search);

            var messages = await repository.ListAsync(
                specification, ContactMessageSelector());

            int totalCount = await repository.CountAsync(specification);

            return new PagedResponse<ContactMessageResponseDto>
            {
                Items = messages,
                TotalCount = totalCount,
                Page = search.Page,
                PageSize = search.PageSize
            };
        }

        public async Task<ContactMessageResponseDto> GetByIdAsync(Guid id)
        {
            var specification = new ContactMessageSpecification(
                new ContactMessageSearchDto { Id = id });

            var message = await _unitOfWork.Repository<ContactMessage>()
                .GetProjectedEntityWithSpecAsync(
                    specification, ContactMessageDetailsSelector());

            if (message == null)
                throw new KeyNotFoundException("Contact message not found");

            return message;
        }

        public async Task UpdateStatusAsync(Guid id, ContactMessageStatus status)
        {
            var message = await _unitOfWork.Repository<ContactMessage>()
                .GetByIdAsync(id);

            if (message == null)
                throw new KeyNotFoundException("Contact message not found");

            message.Status = status;

            await _unitOfWork.SaveChangesAsync();
        }

        public async Task RespondAsync(Guid id, string response, Guid adminId)
        {
            if (string.IsNullOrWhiteSpace(response))
                throw new ArgumentException("Response cannot be empty.");
            if (response.Trim().Length > 2000)
                throw new ArgumentException("Response cannot exceed 2000 characters.");

            var message = await _unitOfWork.Repository<ContactMessage>()
                .GetByIdAsync(id);

            if (message == null)
                throw new KeyNotFoundException("Contact message not found");

            message.AdminResponse = response.Trim();
            message.RespondedByUserId = adminId;
            message.RespondedAtUtc = DateTime.UtcNow;
            message.Status = ContactMessageStatus.Resolved;

            await _unitOfWork.SaveChangesAsync();
        }

        // Helper Methods

        private ContactMessage MapToEntity(CreateContactMessageDto dto)
        {
            return new ContactMessage
            {
                FullName = dto.FullName.Trim(),
                Email = dto.Email.Trim(),
                Subject = dto.Subject.Trim(),
                Message = dto.Message.Trim(),
                CreatedAtUtc = DateTime.UtcNow,
                Status = ContactMessageStatus.Pending
            };
        }

        private Expression<Func<ContactMessage, ContactMessageResponseDto>>
            ContactMessageSelector()
        {
            return c => new ContactMessageResponseDto
            {
                Id = c.Id,
                FullName = c.FullName,
                Email = c.Email,
                Subject = c.Subject,
                CreatedAtUtc = c.CreatedAtUtc,
                Status = c.Status,
            
            };
        }

        private Expression<Func<ContactMessage, ContactMessageResponseDto>>
            ContactMessageDetailsSelector()
        {
            return c => new ContactMessageResponseDto
            {
                Id = c.Id,
                FullName = c.FullName,
                Email = c.Email,
                Subject = c.Subject,
                Message = c.Message,
                CreatedAtUtc = c.CreatedAtUtc,
                Status = c.Status,
                AdminResponse = c.AdminResponse,
            };
        }
    }
}
