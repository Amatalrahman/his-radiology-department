using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using AppCore.Interfaces.IServices;
using AppCore.Options;
using Domain.Identity;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace AppCore.Services;

public class JwtTokenService : IJwtTokenService
{
    private readonly JWTOptions _settings;

    public JwtTokenService(IOptions<JWTOptions> options)
    {
        _settings = options.Value;
    }

    public JwtTokenResult CreateToken(ApplicationUser user, IList<string> roles)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.UserName ?? string.Empty),
            new("fullName", user.FullName)
        };

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_settings.SecretKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var expiresAt = DateTime.UtcNow.AddMinutes(_settings.ExpiryMinutes);

        var token = new JwtSecurityToken(
            issuer: _settings.Issuer,
            audience: _settings.Audience,
            claims: claims,
            expires: expiresAt,
            signingCredentials: credentials);

        var tokenText = new JwtSecurityTokenHandler().WriteToken(token);

        return new JwtTokenResult(tokenText, expiresAt);
    }
}