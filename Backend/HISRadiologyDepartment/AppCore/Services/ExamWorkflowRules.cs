using AppCore.DTOs.RequestDto.Exam;
using Domain.Constants;
using Domain.Enums;

namespace AppCore.Services;

/// <summary>
/// Single source of truth for radiology examination workflow transitions,
/// role permissions, queue eligibility, and report completeness validation.
/// Mirrors frontend/src/app/core/exams/exam.rules.ts and phase2-contract.md.
/// </summary>
public static class ExamWorkflowRules
{
    public const int MinCancellationNoteLength = 3;
    public const int MaxFindingsLength = 8000;
    public const int MaxImpressionLength = 4000;
    public const int MaxRecommendationLength = 500;
    public const int MaxFollowUpDays = 3650;

    private static readonly IReadOnlyDictionary<ExamStatus, ExamStatus> NextNormalStage =
        new Dictionary<ExamStatus, ExamStatus>
        {
            [ExamStatus.Pending] = ExamStatus.CheckedIn,
            [ExamStatus.CheckedIn] = ExamStatus.InProgress,
            [ExamStatus.InProgress] = ExamStatus.AwaitingReview,
            [ExamStatus.AwaitingReview] = ExamStatus.ReportFinalized
        };

    private static readonly IReadOnlyDictionary<ExamStatus, string[]> AdvanceRoles =
        new Dictionary<ExamStatus, string[]>
        {
            [ExamStatus.CheckedIn] = [Roles.Administrator, Roles.Staff],
            [ExamStatus.InProgress] = [Roles.Administrator, Roles.Staff, Roles.Radiologist],
            [ExamStatus.AwaitingReview] = [Roles.Administrator, Roles.Staff, Roles.Radiologist],
            [ExamStatus.ReportFinalized] = [Roles.Radiologist]
        };

    public static ExamStatus? GetNextStatus(ExamStatus current) =>
        NextNormalStage.TryGetValue(current, out var next) ? next : null;

    public static bool IsTerminal(ExamStatus status) =>
        status is ExamStatus.ReportFinalized or ExamStatus.Cancelled;

    public static bool IsValidTransition(ExamStatus current, ExamStatus target)
    {
        if (IsTerminal(current))
            return false;

        if (target == ExamStatus.Cancelled)
            return current is ExamStatus.Pending or ExamStatus.CheckedIn;

        return GetNextStatus(current) == target;
    }

    public static bool CanRolePerformTransition(
        string role,
        ExamStatus current,
        ExamStatus target,
        bool isRequester = false)
    {
        if (target == ExamStatus.Cancelled)
        {
            if (role is Roles.Administrator or Roles.Staff)
                return current is ExamStatus.Pending or ExamStatus.CheckedIn;

            return role == Roles.ReferringPhysician
                   && isRequester
                   && current == ExamStatus.Pending;
        }

        return AdvanceRoles.TryGetValue(target, out var allowed) && allowed.Contains(role);
    }

    public static bool ShouldRadiologistClaim(string role, ExamStatus target) =>
        role == Roles.Radiologist
        && target is ExamStatus.InProgress or ExamStatus.AwaitingReview or ExamStatus.ReportFinalized;

    public static bool IsInRadiologistQueue(ExamStatus status, Guid? assignedRadiologistId, Guid? callerDoctorId) =>
        callerDoctorId.HasValue
        && status is not ExamStatus.Pending and not ExamStatus.Cancelled
        && (!assignedRadiologistId.HasValue || assignedRadiologistId.Value == callerDoctorId.Value);

    public static Dictionary<string, string[]> ValidateReport(
        string? findings,
        string? impression,
        ReportOutcome? outcome,
        FollowUpInputDto? followUp)
    {
        var errors = new Dictionary<string, string[]>();

        if (string.IsNullOrWhiteSpace(findings))
            errors["findings"] = ["Findings are required."];
        else if (findings.Trim().Length > MaxFindingsLength)
            errors["findings"] = [$"Findings cannot exceed {MaxFindingsLength} characters."];

        if (string.IsNullOrWhiteSpace(impression))
            errors["impression"] = ["Impression is required."];
        else if (impression.Trim().Length > MaxImpressionLength)
            errors["impression"] = [$"Impression cannot exceed {MaxImpressionLength} characters."];

        if (!outcome.HasValue || !Enum.IsDefined(outcome.Value))
            errors["outcome"] = ["Choose a valid outcome."];

        if (followUp is { Recommended: true })
        {
            if (string.IsNullOrWhiteSpace(followUp.Recommendation))
                errors["recommendation"] = ["Describe the recommended follow-up."];
            else if (followUp.Recommendation.Trim().Length > MaxRecommendationLength)
                errors["recommendation"] = [$"Follow-up recommendation cannot exceed {MaxRecommendationLength} characters."];

            if (followUp.FollowUpInDays.HasValue && (followUp.FollowUpInDays.Value < 1 || followUp.FollowUpInDays.Value > MaxFollowUpDays))
                errors["followUpInDays"] = [$"Follow-up interval must be between 1 and {MaxFollowUpDays} days."];
        }

        return errors;
    }
}
