using AppCore.Interfaces.IServices;
using Domain.Constants;

namespace HISRadiologyDepartment.Tests;

internal sealed class FakeIdentityAccountService : IIdentityAccountService
{
    private readonly Dictionary<Guid, (string FullName, string Role)> _users = new();

    public void Register(Guid id, string fullName, string role) =>
        _users[id] = (fullName, role);

    public Task<string?> GetRoleAsync(Guid userId) =>
        Task.FromResult(_users.TryGetValue(userId, out var u) ? u.Role : null);

    public Task<IReadOnlyDictionary<Guid, string>> GetFullNamesAsync(IEnumerable<Guid> userIds)
    {
        var result = new Dictionary<Guid, string>();
        foreach (var id in userIds.Distinct())
        {
            if (_users.TryGetValue(id, out var u))
                result[id] = u.FullName;
        }
        return Task.FromResult<IReadOnlyDictionary<Guid, string>>(result);
    }

    public Task<AccountResult> CreateAsync(string email, string fullName, string role, string? password = null) =>
        throw new NotSupportedException();

    public Task<AccountResult> ChangeRoleAsync(Guid userId, string newRole) =>
        throw new NotSupportedException();

    public Task<AccountResult> DeactivateAsync(Guid userId) =>
        throw new NotSupportedException();

    public Task DeleteAsync(Guid userId) =>
        throw new NotSupportedException();

    public Task<AccountResult> UpdateProfileAsync(Guid userId, string email, string fullName) =>
        throw new NotSupportedException();

    public Task<int> CountActiveInRoleAsync(string role) =>
        Task.FromResult(_users.Values.Count(u => u.Role == role));
}

internal static class TestUsers
{
    public static readonly Guid AdminId = Guid.Parse("00000000-0000-0000-0000-000000000001");
    public static readonly Guid StaffId = Guid.Parse("00000000-0000-0000-0000-000000000002");
    public static readonly Guid Rad1UserId = Guid.Parse("00000000-0000-0000-0000-000000000003");
    public static readonly Guid Rad2UserId = Guid.Parse("00000000-0000-0000-0000-000000000004");
    public static readonly Guid Ref1UserId = Guid.Parse("00000000-0000-0000-0000-000000000005");
    public static readonly Guid Ref2UserId = Guid.Parse("00000000-0000-0000-0000-000000000006");
    public static readonly Guid Patient1UserId = Guid.Parse("00000000-0000-0000-0000-000000000007");
    public static readonly Guid Patient2UserId = Guid.Parse("00000000-0000-0000-0000-000000000008");

    public static ExamCallerContext Admin => new(AdminId, Roles.Administrator, "Admin User");
    public static ExamCallerContext Staff => new(StaffId, Roles.Staff, "Staff User");
    public static ExamCallerContext Rad1 => new(Rad1UserId, Roles.Radiologist, "Dr. Amira Haddad");
    public static ExamCallerContext Rad2 => new(Rad2UserId, Roles.Radiologist, "Dr. Salma Rashid");
    public static ExamCallerContext Ref1 => new(Ref1UserId, Roles.ReferringPhysician, "Dr. Reem Darwish");
    public static ExamCallerContext Ref2 => new(Ref2UserId, Roles.ReferringPhysician, "Dr. Karim Mansour");
    public static ExamCallerContext Patient1 => new(Patient1UserId, Roles.Patient, "Omar Hassan");
    public static ExamCallerContext Patient2 => new(Patient2UserId, Roles.Patient, "Layla Ahmed");

    public static FakeIdentityAccountService BuildAccounts()
    {
        var accounts = new FakeIdentityAccountService();
        accounts.Register(AdminId, "Admin User", Roles.Administrator);
        accounts.Register(StaffId, "Staff User", Roles.Staff);
        accounts.Register(Rad1UserId, "Dr. Amira Haddad", Roles.Radiologist);
        accounts.Register(Rad2UserId, "Dr. Salma Rashid", Roles.Radiologist);
        accounts.Register(Ref1UserId, "Dr. Reem Darwish", Roles.ReferringPhysician);
        accounts.Register(Ref2UserId, "Dr. Karim Mansour", Roles.ReferringPhysician);
        accounts.Register(Patient1UserId, "Omar Hassan", Roles.Patient);
        accounts.Register(Patient2UserId, "Layla Ahmed", Roles.Patient);
        return accounts;
    }
}
