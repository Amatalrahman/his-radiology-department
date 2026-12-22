using AppCore.DTOs.RequestDto.User;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.User;

namespace AppCore.Interfaces.IServices;

/// Administrator management of sign-in accounts and their patient / doctor links.
public interface IUserAdministrationService
{
    Task<PagedResponse<UserAccountResponse>> GetPagedAsync(UserSearchRequest query);
    Task<UserAccountResponse> GetByIdAsync(Guid id);
    Task<UserCreatedResponse> CreateAsync(CreateUserRequest request);
    Task<UserAccountResponse> UpdateAsync(Guid id, UpdateUserRequest request, Guid callerId);
    Task<PasswordResetResponse> ResetPasswordAsync(Guid id);
}
