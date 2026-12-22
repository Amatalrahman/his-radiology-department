using AppCore.Common;
using AppCore.DTOs.RequestDto.User;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.User;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Doctors;
using Domain.Identity;
using Domain.Patients;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Identity;

public class UserAdministrationService(
    ApplicationIdentityDbContext identityDb, UserManager<ApplicationUser> users,
    IIdentityAccountService accounts, IUnitOfWork unitOfWork) : IUserAdministrationService
{
    public async Task<PagedResponse<UserAccountResponse>> GetPagedAsync(UserSearchRequest query)
    {
        if (((long)query.Page - 1) * query.PageSize > int.MaxValue)
            throw new ArgumentOutOfRangeException(nameof(query.Page));

        var rows = identityDb.Users.AsNoTracking().Select(u => new
        {
            User = u,
            Role = identityDb.UserRoles.Where(link => link.UserId == u.Id)
                .Join(identityDb.Roles, link => link.RoleId, role => role.Id, (link, role) => role.Name)
                .FirstOrDefault()
        });

        if (!string.IsNullOrWhiteSpace(query.Role)) rows = rows.Where(x => x.Role == query.Role);
        if (query.Active.HasValue) rows = rows.Where(x => x.User.IsActive == query.Active.Value);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim().ToLower();
            rows = rows.Where(x => x.User.FullName.ToLower().Contains(term)
                || (x.User.Email != null && x.User.Email.ToLower().Contains(term)));
        }

        var total = await rows.CountAsync();
        var page = await rows.OrderBy(x => x.User.FullName).ThenBy(x => x.User.Id)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .ToListAsync();

        return new PagedResponse<UserAccountResponse>
        {
            Items = await MapAsync(page.Select(x => (x.User, x.Role)).ToList()),
            Page = query.Page,
            PageSize = query.PageSize,
            TotalCount = total
        };
    }

    public async Task<UserAccountResponse> GetByIdAsync(Guid id) => await ToResponseAsync(await FindAsync(id));

    public async Task<UserCreatedResponse> CreateAsync(CreateUserRequest request)
    {
        ValidateRole(request.Role);
        await ValidateLinksAsync(null, request.Role, request.PatientId, request.DoctorId);

        var account = await accounts.CreateAsync(request.Email.Trim(), request.FullName.Trim(), request.Role);
        if (!account.Succeeded) throw Failed("email", account.Errors);

        var userId = account.UserId!.Value;
        try
        {
            await SaveLinksAsync(userId, request.PatientId, request.DoctorId);
        }
        catch
        {
            // The two databases share no transaction, so undo the account by hand.
            await accounts.DeleteAsync(userId);
            throw;
        }

        return new UserCreatedResponse(await GetByIdAsync(userId), account.TemporaryPassword);
    }

    public async Task<UserAccountResponse> UpdateAsync(Guid id, UpdateUserRequest request, Guid callerId)
    {
        ValidateRole(request.Role);
        var user = await FindAsync(id);
        var currentRole = await accounts.GetRoleAsync(id);
        var isActive = request.IsActive!.Value;

        // All checks first, so nothing is changed and then refused.
        if (id == callerId && (!isActive || request.Role != currentRole))
            throw new ConflictException("You cannot deactivate your own account or change your own role.");
        if (currentRole == Roles.Administrator && user.IsActive && (!isActive || request.Role != Roles.Administrator)
            && await accounts.CountActiveInRoleAsync(Roles.Administrator) <= 1)
            throw new ConflictException("At least one active Administrator is required.");
        await ValidateLinksAsync(id, request.Role, request.PatientId, request.DoctorId);

        if (request.Role != currentRole)
        {
            var change = await accounts.ChangeRoleAsync(id, request.Role);
            if (!change.Succeeded) throw Failed("role", change.Errors);
        }

        user.FullName = request.FullName.Trim();
        user.IsActive = isActive;
        var update = await users.UpdateAsync(user);
        if (!update.Succeeded) throw Failed("fullName", update.Errors.Select(e => e.Description));

        await SaveLinksAsync(id, request.PatientId, request.DoctorId);
        return await ToResponseAsync(user);
    }

    public async Task<PasswordResetResponse> ResetPasswordAsync(Guid id)
    {
        var user = await FindAsync(id);
        var password = IdentityAccountService.GeneratePassword();

        // One save replaces the hash and the security stamp, so the account is never left without a password.
        user.PasswordHash = users.PasswordHasher.HashPassword(user, password);
        var update = await users.UpdateSecurityStampAsync(user);
        if (!update.Succeeded) throw Failed("password", update.Errors.Select(e => e.Description));

        return new PasswordResetResponse(password);
    }

    private async Task<ApplicationUser> FindAsync(Guid id) =>
        await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("User not found.");

    private static void ValidateRole(string role)
    {
        if (!Roles.All.Contains(role)) throw new ValidationException("role", "Choose one of the listed roles.");
    }

    private static ValidationException Failed(string field, IEnumerable<string> errors) =>
        new(new Dictionary<string, string[]> { [field] = errors.ToArray() });

    private async Task ValidateLinksAsync(Guid? userId, string role, Guid? patientId, Guid? doctorId)
    {
        if (patientId.HasValue)
        {
            if (role != Roles.Patient)
                throw new ValidationException("patientId", "Only a Patient account can be linked to a patient record.");
            var patient = await unitOfWork.Repository<Patient>().GetByIdAsync(patientId.Value)
                ?? throw new ValidationException("patientId", "Patient record not found.");
            if (patient.ApplicationUserId.HasValue && patient.ApplicationUserId != userId)
                throw new ValidationException("patientId", "This patient record is already linked to another account.");
        }

        if (doctorId.HasValue)
        {
            if (role == Roles.Patient)
                throw new ValidationException("doctorId", "A Patient account cannot be linked to a doctor profile.");
            var doctor = await unitOfWork.Repository<Doctor>().GetByIdAsync(doctorId.Value)
                ?? throw new ValidationException("doctorId", "Doctor profile not found.");
            if (doctor.ApplicationUserId.HasValue && doctor.ApplicationUserId != userId)
                throw new ValidationException("doctorId", "This doctor profile is already linked to another account.");
        }
    }

    private async Task SaveLinksAsync(Guid userId, Guid? patientId, Guid? doctorId)
    {
        var patients = unitOfWork.Repository<Patient>();
        var linkedPatient = await patients.FirstOrDefaultAsync(p => p.ApplicationUserId == userId);
        if (linkedPatient?.Id != patientId)
        {
            if (linkedPatient is not null) linkedPatient.ApplicationUserId = null;
            if (patientId.HasValue) (await patients.GetByIdAsync(patientId.Value))!.ApplicationUserId = userId;
        }

        var doctors = unitOfWork.Repository<Doctor>();
        var linkedDoctor = await doctors.FirstOrDefaultAsync(d => d.ApplicationUserId == userId);
        if (linkedDoctor?.Id != doctorId)
        {
            if (linkedDoctor is not null) linkedDoctor.ApplicationUserId = null;
            if (doctorId.HasValue) (await doctors.GetByIdAsync(doctorId.Value))!.ApplicationUserId = userId;
        }

        await unitOfWork.SaveChangesAsync();
    }

    private async Task<UserAccountResponse> ToResponseAsync(ApplicationUser user) =>
        (await MapAsync([(user, await accounts.GetRoleAsync(user.Id))])).Single();

    private async Task<List<UserAccountResponse>> MapAsync(IReadOnlyList<(ApplicationUser User, string? Role)> rows)
    {
        var ids = rows.Select(x => (Guid?)x.User.Id).ToList();
        var patients = await unitOfWork.Repository<Patient>().QuerySync()
            .Where(p => p.ApplicationUserId != null && ids.Contains(p.ApplicationUserId))
            .ToDictionaryAsync(p => p.ApplicationUserId!.Value, p => p.Id);
        var doctors = await unitOfWork.Repository<Doctor>().QuerySync()
            .Where(d => d.ApplicationUserId != null && ids.Contains(d.ApplicationUserId))
            .ToDictionaryAsync(d => d.ApplicationUserId!.Value, d => d.Id);

        return rows.Select(x => new UserAccountResponse
        {
            Id = x.User.Id,
            Email = x.User.Email ?? string.Empty,
            FullName = x.User.FullName,
            Role = x.Role ?? string.Empty,
            IsActive = x.User.IsActive,
            PatientId = patients.TryGetValue(x.User.Id, out var patientId) ? patientId : null,
            DoctorId = doctors.TryGetValue(x.User.Id, out var doctorId) ? doctorId : null,
            CreatedAtUtc = x.User.CreatedAtUtc
        }).ToList();
    }
}
