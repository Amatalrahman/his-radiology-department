namespace AppCore.Interfaces.IServices;

public interface IPatientPhotoStorage
{
    Task<string> SaveAsync(Stream content, long length);
    (Stream Content, string ContentType)? OpenRead(string storageKey);
}
