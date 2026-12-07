using Domain.Identity;

namespace Infrastructure.Auth;

public interface IJwtTokenService
{
    JwtTokenResult CreateToken(ApplicationUser user, IList<string> roles);
}

public record JwtTokenResult(string Token, DateTime ExpiresAtUtc);