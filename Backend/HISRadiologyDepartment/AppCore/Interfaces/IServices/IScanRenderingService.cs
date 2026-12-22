using AppCore.DTOs.ResponseDto.RadiologyScans;

namespace AppCore.Interfaces.IServices;

public sealed record ScanCallerContext(Guid UserId, string Role);
public sealed record DicomFrameInfo(int FrameCount, int Width, int Height, int? InstanceNumber,
    double[]? ImagePosition, double[]? ImageOrientation);

public interface IDicomFrameRenderer
{
    Task<DicomFrameInfo> ReadInfoAsync(Stream stream, CancellationToken cancellationToken = default);
    Task<byte[]> RenderAsync(Stream stream, int frameIndex, CancellationToken cancellationToken = default);
}

public interface IScanRenderingService
{
    Task<ScanFramesResponse> GetFramesAsync(Guid id, ScanCallerContext caller, CancellationToken cancellationToken = default);
    Task<byte[]> RenderAsync(Guid id, int frameIndex, ScanCallerContext caller, CancellationToken cancellationToken = default);
    Task<ScanSeriesResponse> GetSeriesAsync(string seriesUid, Guid? patientId, string? studyUid,
        ScanCallerContext caller, CancellationToken cancellationToken = default);
}
