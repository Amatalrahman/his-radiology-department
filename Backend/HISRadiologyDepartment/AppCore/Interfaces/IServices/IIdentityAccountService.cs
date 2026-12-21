namespace AppCore.Interfaces.IServices;

public interface IIdentityAccountService
{
    /// Creates a user with exactly one role. If password is null, a temporary one is generated.
    Task<AccountResult> CreateAsync(string email, string fullName, string role, string? password = null);

    /// Replaces the user's role (one role per user in this project).
    Task<AccountResult> ChangeRoleAsync(Guid userId, string newRole);

    /// Sets IsActive = false (the user can no longer log in).
    Task<AccountResult> DeactivateAsync(Guid userId);

    /// Hard delete. Only used to undo a creation when the profile row failed to save.
    Task DeleteAsync(Guid userId);

    /// The user's single role, or null if the user doesn't exist.
    Task<string?> GetRoleAsync(Guid userId);

    /// Updates the account's email/username and full name together.
    Task<AccountResult> UpdateProfileAsync(Guid userId, string email, string fullName);

    /// How many active users hold this role.
    Task<int> CountActiveInRoleAsync(string role);

    /// Resolves display names for a set of Identity user IDs (single query where supported).
    Task<IReadOnlyDictionary<Guid, string>> GetFullNamesAsync(IEnumerable<Guid> userIds);
}

public record AccountResult(
    bool Succeeded,
    Guid? UserId,
    string? TemporaryPassword,
    IReadOnlyList<string> Errors)
{
    public static AccountResult Ok(Guid userId, string? tempPassword = null)
        => new(true, userId, tempPassword, []);

    public static AccountResult Fail(IEnumerable<string> errors)
        => new(false, null, null, errors.ToList());

    public static AccountResult Fail(string error) => Fail([error]);
}