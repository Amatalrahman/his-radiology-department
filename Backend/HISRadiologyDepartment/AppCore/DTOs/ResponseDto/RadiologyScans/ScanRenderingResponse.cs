namespace AppCore.DTOs.ResponseDto.RadiologyScans;

public sealed record ScanFramesResponse(Guid ScanId, int FrameCount, int Width, int Height, string RenderedFrameUrlTemplate);
public sealed record SeriesInstanceResponse(Guid ScanId, int? InstanceNumber, int FrameCount, int Width, int Height,
    string FramesUrl, string RenderedFrameUrlTemplate);
public sealed record ScanSeriesResponse(string SeriesInstanceUid, string? StudyInstanceUid, Guid PatientId,
    string Ordering, IReadOnlyList<SeriesInstanceResponse> Instances);
