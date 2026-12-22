using System.Security.Cryptography;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Identity;

public class IdentityAccountService : IIdentityAccountService
{
    private readonly UserManager<ApplicationUser> _users;

    public IdentityAccountService(UserManager<ApplicationUser> users) => _users = users;

    public async Task<AccountResult> CreateAsync(
        string email, string fullName, string role, string? password = null)
    {
        if (!Roles.All.Contains(role))
            return AccountResult.Fail($"Unknown role '{role}'.");

        var generated = password is null;
        password ??= GeneratePassword();

        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            FullName = fullName,
            EmailConfirmed = true,
            IsActive = true
        };

        var create = await _users.CreateAsync(user, password);
        if (!create.Succeeded)
            return AccountResult.Fail(create.Errors.Select(e => e.Description));

        var addRole = await _users.AddToRoleAsync(user, role);
        if (!addRole.Succeeded)
        {
            await _users.DeleteAsync(user);   // never leave an account without a role
            return AccountResult.Fail(addRole.Errors.Select(e => e.Description));
        }

        return AccountResult.Ok(user.Id, generated ? password : null);
    }

    public async Task<AccountResult> ChangeRoleAsync(Guid userId, string newRole)
    {
        if (!Roles.All.Contains(newRole))
            return AccountResult.Fail($"Unknown role '{newRole}'.");

        var user = await _users.FindByIdAsync(userId.ToString());
        if (user is null) return AccountResult.Fail("Account not found.");

        var current = await _users.GetRolesAsync(user);
        if (current.Count == 1 && current[0] == newRole) return AccountResult.Ok(user.Id);

        var remove = await _users.RemoveFromRolesAsync(user, current);
        if (!remove.Succeeded)
            return AccountResult.Fail(remove.Errors.Select(e => e.Description));

        var add = await _users.AddToRoleAsync(user, newRole);
        if (!add.Succeeded)
        {
            await _users.AddToRolesAsync(user, current);   // put the old roles back
            return AccountResult.Fail(add.Errors.Select(e => e.Description));
        }

        return AccountResult.Ok(user.Id);
    }

    public async Task<AccountResult> DeactivateAsync(Guid userId)
    {
        var user = await _users.FindByIdAsync(userId.ToString());
        if (user is null) return AccountResult.Fail("Account not found.");

        user.IsActive = false;
        var update = await _users.UpdateAsync(user);

        return update.Succeeded
            ? AccountResult.Ok(user.Id)
            : AccountResult.Fail(update.Errors.Select(e => e.Description));
    }

    public async Task DeleteAsync(Guid userId)
    {
        var user = await _users.FindByIdAsync(userId.ToString());
        if (user is not null) await _users.DeleteAsync(user);
    }

    // 12 chars, guaranteed to satisfy the password rules (upper, lower, digit, symbol).
    internal static string GeneratePassword()
    {
        const string upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        const string lower = "abcdefghijkmnopqrstuvwxyz";
        const string digits = "23456789";
        const string symbols = "!@#$%^&*";
        const string all = upper + lower + digits + symbols;

        var chars = new List<char>
        {
            Pick(upper), Pick(lower), Pick(digits), Pick(symbols)
        };
        while (chars.Count < 12) chars.Add(Pick(all));

        // shuffle so the guaranteed characters aren't always first
        return new string(chars.OrderBy(_ => RandomNumberGenerator.GetInt32(int.MaxValue)).ToArray());
    }

    private static char Pick(string set) => set[RandomNumberGenerator.GetInt32(set.Length)];

    public async Task<string?> GetRoleAsync(Guid userId)
    {
        var user = await _users.FindByIdAsync(userId.ToString());
        if (user is null) return null;
        return (await _users.GetRolesAsync(user)).FirstOrDefault();
    }

    public async Task<AccountResult> UpdateProfileAsync(Guid userId, string email, string fullName)
    {
        var user = await _users.FindByIdAsync(userId.ToString());
        if (user is null) return AccountResult.Fail("Account not found.");

        user.UserName = email;     // the email is the sign-in username
        user.Email = email;
        user.FullName = fullName;

        // one UpdateAsync validates uniqueness and refreshes the normalized columns together
        var update = await _users.UpdateAsync(user);
        return update.Succeeded
            ? AccountResult.Ok(user.Id)
            : AccountResult.Fail(update.Errors.Select(e => e.Description));
    }

    public async Task<int> CountActiveInRoleAsync(string role)
    {
        var inRole = await _users.GetUsersInRoleAsync(role);
        return inRole.Count(u => u.IsActive);
    }

    public async Task<IReadOnlyDictionary<Guid, string>> GetFullNamesAsync(IEnumerable<Guid> userIds)
    {
        var ids = userIds.Distinct().ToList();
        if (ids.Count == 0)
            return new Dictionary<Guid, string>();

        return await _users.Users
            .AsNoTracking()
            .Where(u => ids.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FullName);
    }

}