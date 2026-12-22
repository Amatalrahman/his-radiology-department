using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Patient;

namespace AppCore.Interfaces.IServices
{
    public interface IPatientService
    {
        Task<PatientResponse> CreateAsync(CreatePatientRequestDto dto, Guid createdById);
        Task<PagedResponse<PatientResponseDto>> SearchAsync(PatientSearchDto search);
        Task<PagedResponse<PatientResponseDto>> GetAllAsync(int pageNumber, int pageSize);
        Task<PatientResponseDto> GetByIdAsync(Guid id);
        Task UpdateAsync(UpdatePatientDto update, Guid id);
        Task DeleteAsync(Guid id);
        Task<(Stream Content, string ContentType)> GetPhotoAsync(Guid id);
        Task UpdatePhotoAsync(Guid id, Stream content, long length);
        Task<int> Counter();
    }
}
