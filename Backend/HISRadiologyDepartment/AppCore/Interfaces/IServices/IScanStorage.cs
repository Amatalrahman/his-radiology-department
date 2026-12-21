using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.Interfaces.IServices
{
    public interface IScanStorage
    {
        Task<string> SaveAsync(Stream content, long length);

        (Stream Content, string ContentType)? OpenRead(string storageKey);

        void Delete(string storageKey);
    }
}
