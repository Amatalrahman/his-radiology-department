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

    /// Exams that are in progress right now.
    Task<int> Count();

    /// Exams per workflow status requested in [from, to). A missing bound is open.
    Task<List<CountByResponseDto>> CountByStatusAsync(DateTimeOffset? from, DateTimeOffset? to);

    /// Exams per modality requested in [from, to). A missing bound is open.
    Task<List<CountByResponseDto>> CountByModalityAsync(DateTimeOffset? from, DateTimeOffset? to);
}
