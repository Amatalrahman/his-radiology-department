using AppCore.Common;
using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Patient;
using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.Interfaces.IServices
{
    public interface IPatientService
    {
        Task CreateAsync(RegisterPatientDto dto, Guid createdById);
        Task<PagedResponse<PatientResponseDto>> SearchAsync(PatientSearchDto search);
        Task<PagedResponse<PatientResponseDto>> GetAllAsync(int pageNumber,int pageSize);
        Task <PatientResponseDto?> GetByIdAsync(Guid id);
        Task UpdateAsync(UpdatePatientDto update,Guid id);
    }
}
