using Domain.Identity;

namespace AppCore.Interfaces.IServices;

public interface IJwtTokenService
{
    JwtTokenResult CreateToken(ApplicationUser user, IList<string> roles);
}

public record JwtTokenResult(string Token, DateTime ExpiresAtUtc);