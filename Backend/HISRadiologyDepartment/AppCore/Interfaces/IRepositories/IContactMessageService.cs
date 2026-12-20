using AppCore.DTOs.RequestDto.ContactMessage;
using AppCore.DTOs.RequestDto.ContactMessages;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.ContactMessage;
using Domain.Enums;
using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.Interfaces.IRepositories
{
    public interface IContactMessageService
    {
        Task<ContactMessageResponseDto> CreateAsync(CreateContactMessageDto dto);

        Task<PagedResponse<ContactMessageResponseDto>> GetAllAsync(
            int pageNumber, int pageSize);

        Task<PagedResponse<ContactMessageResponseDto>> SearchAsync(
            ContactMessageSearchDto dto);

        Task<ContactMessageResponseDto> GetByIdAsync(Guid id);

        Task UpdateStatusAsync(Guid id, ContactMessageStatus status);


        Task RespondAsync(Guid id, string response, Guid adminId);
    }
}
