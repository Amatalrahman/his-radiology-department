using Domain.Enums;

namespace AppCore.DTOs.ResponseDto.Exam;

public sealed record ExamPriceResponseDto(ExamModality Modality, decimal EstimatedPrice, string Currency);
