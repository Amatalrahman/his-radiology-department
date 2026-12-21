using AppCore.DTOs.RequestDto.RadiologyScans;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.RadiologyScans;
using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.Interfaces.IServices
{
    public interface IRadiologyScansService
    {
        Task<ScanResponseDto> UploadAsync(UploadScanDto dto, Guid userId);
        Task<PagedResponse<ScanResponseDto>> GetAllAsync(int page, int size);
        Task<PagedResponse<ScanResponseDto>> SearchAsync(ScanSearchDto filters);
        Task<ScanResponseDto?> GetByIdAsync(Guid id);
        Task<(Stream Content, string ContentType)> DownloadAsync(Guid id);


        //for patient
        Task<PagedResponse<ScanResponseDto>> GetMyScansAsync(Guid userId, int pageNumber, int pageSize);

        Task<PagedResponse<ScanResponseDto>> SearchMyScansAsync(Guid userId, ScanSearchDto search);

        Task<(Stream Content, string ContentType)> DownloadMyScanAsync(Guid userId, Guid scanId);

        Task<ScanResponseDto> GetMyScansByIdAsync(Guid userId, Guid id);

    }
}
