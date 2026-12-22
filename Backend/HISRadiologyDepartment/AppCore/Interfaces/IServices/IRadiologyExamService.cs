using AppCore.DTOs.RequestDto.Exam;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Exam;

namespace AppCore.Interfaces.IServices;

public sealed record ExamCallerContext(Guid UserId, string Role, string FullName);

public interface IRadiologyExamService
{
    Task<ExamResponseDto> CreateAsync(CreateExamRequestDto dto, ExamCallerContext caller);

    Task<ExamResponseDto> GetByIdAsync(Guid id, ExamCallerContext caller);

    Task<PagedResponse<ExamResponseDto>> GetPagedAsync(ExamSearchDto query, ExamCallerContext caller);

    Task<ExamResponseDto> UpdateStatusAsync(Guid id, UpdateExamStatusRequestDto dto, ExamCallerContext caller);

    Task<ExamResponseDto> SaveReportAsync(Guid id, SaveExamReportRequestDto dto, ExamCallerContext caller);

    Task<ExamResponseDto> FinalizeReportAsync(Guid id, string? note, ExamCallerContext caller);

    Task<int> Count();
}
