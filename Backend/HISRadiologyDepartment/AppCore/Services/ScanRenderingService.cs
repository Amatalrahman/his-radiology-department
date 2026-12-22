using AppCore.Common;
using AppCore.DTOs.ResponseDto.RadiologyScans;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using Domain.Patients;
using Domain.Radiology_Scans;
using Domain.Specifications;

namespace AppCore.Services;

public sealed class ScanRenderingService(IUnitOfWork unitOfWork, IScanStorage storage, IDicomFrameRenderer renderer) : IScanRenderingService
{
    public async Task<ScanFramesResponse> GetFramesAsync(Guid id, ScanCallerContext caller, CancellationToken cancellationToken = default)
    {
        var scan = await FindAsync(id, caller);
        await using var stream = Open(scan);
        var info = await renderer.ReadInfoAsync(stream, cancellationToken);
        return new(scan.Id, info.FrameCount, info.Width, info.Height, Template(scan.Id, caller));
    }

    public async Task<byte[]> RenderAsync(Guid id, int frameIndex, ScanCallerContext caller, CancellationToken cancellationToken = default)
    {
        var scan = await FindAsync(id, caller);
        if (frameIndex < 0) throw new ValidationException("frameIndex", "Frame indexes are zero based and cannot be negative.");
        await using var stream = Open(scan);
        return await renderer.RenderAsync(stream, frameIndex, cancellationToken);
    }

    public async Task<ScanSeriesResponse> GetSeriesAsync(string seriesUid, Guid? patientId, string? studyUid,
        ScanCallerContext caller, CancellationToken cancellationToken = default)
    {
        ValidateCaller(caller);
        ValidateUid(seriesUid, "seriesUid");
        if (studyUid is not null) ValidateUid(studyUid, "studyUid");
        var patient = caller.Role == Roles.Patient;
        var specification = new SeriesSpecification(seriesUid, patientId, studyUid, patient ? caller.UserId : null);
        var repo = unitOfWork.Repository<RadiologyScans>();
        var count = await repo.CountAsync(specification);
        if (count == 0) throw new NotFoundException("Series not found.");
        if (count > 2000) throw new ValidationException("seriesUid", "Series manifests support up to 2000 instances.");
        var scans = await repo.ListAsync(specification);
        if (scans.Select(s => (s.PatientId, s.StudyInstanceUID)).Distinct().Count() != 1)
            throw new ConflictException("The series UID matches multiple patients or studies. Supply patientId and studyUid.");
        var entries = new List<(RadiologyScans Scan, DicomFrameInfo Info)>();
        foreach (var scan in scans)
        {
            cancellationToken.ThrowIfCancellationRequested();
            await using var stream = Open(scan);
            entries.Add((scan, await renderer.ReadInfoAsync(stream, cancellationToken)));
        }

        // Use geometry only when every instance has finite, matching orientation and position.
        var orientation = entries[0].Info.ImageOrientation;
        double[]? normal = orientation is { Length: 6 } ?
            [orientation[1] * orientation[5] - orientation[2] * orientation[4],
             orientation[2] * orientation[3] - orientation[0] * orientation[5],
             orientation[0] * orientation[4] - orientation[1] * orientation[3]] : null;
        var geometric = normal is not null && normal.All(double.IsFinite) && normal.Sum(n => n * n) > 0.000001
            && entries.All(e => e.Info.ImagePosition is { Length: 3 } position && position.All(double.IsFinite)
                && e.Info.ImageOrientation is { Length: 6 } o
                && o.Zip(orientation!).All(pair => double.IsFinite(pair.First) && Math.Abs(pair.First - pair.Second) < 0.0001));
        var byNumber = entries.All(e => e.Info.InstanceNumber.HasValue);
        var ordered = geometric ? entries.OrderBy(e => e.Info.ImagePosition!.Zip(normal!).Sum(pair => pair.First * pair.Second))
            : byNumber ? entries.OrderBy(e => e.Info.InstanceNumber) : entries.OrderBy(e => e.Scan.UploadedAtUtc);
        var instances = ordered.ThenBy(e => e.Info.InstanceNumber).ThenBy(e => e.Scan.Id).Select(e =>
            new SeriesInstanceResponse(e.Scan.Id, e.Info.InstanceNumber, e.Info.FrameCount, e.Info.Width, e.Info.Height,
                $"{Base(e.Scan.Id, caller)}/frames", Template(e.Scan.Id, caller))).ToList();
        return new(seriesUid, scans[0].StudyInstanceUID, scans[0].PatientId,
            geometric ? "ImagePositionPatient" : byNumber ? "InstanceNumber" : "UploadedAtUtc", instances);
    }

    private async Task<RadiologyScans> FindAsync(Guid id, ScanCallerContext caller)
    {
        ValidateCaller(caller);
        var scan = await unitOfWork.Repository<RadiologyScans>().GetByIdAsync(id) ?? throw new NotFoundException("Scan not found.");
        if (caller.Role == Roles.Patient && !await unitOfWork.Repository<Patient>().AnyAsync(p => p.Id == scan.PatientId && p.ApplicationUserId == caller.UserId))
            throw new NotFoundException("Scan not found.");
        return scan;
    }

    private Stream Open(RadiologyScans scan) => storage.OpenRead(scan.StorageKey)?.Content ?? throw new NotFoundException("Scan file not found.");

    private static void ValidateCaller(ScanCallerContext caller)
    {
        if (caller.UserId == Guid.Empty || !Roles.All.Contains(caller.Role)) throw new ForbiddenException();
    }

    private static void ValidateUid(string uid, string field)
    {
        if (string.IsNullOrEmpty(uid) || uid.Length > 64 || uid.Split('.').Any(part => part.Length == 0 || part.Any(c => c is < '0' or > '9')))
            throw new ValidationException(field, "Provide a DICOM UID containing digits separated by dots, up to 64 characters.");
    }

    private static string Base(Guid id, ScanCallerContext caller) => caller.Role == Roles.Patient
        ? $"/api/radiology-scans/my/{id}" : $"/api/radiology-scans/{id}";
    private static string Template(Guid id, ScanCallerContext caller) => $"{Base(id, caller)}/frames/{{frameIndex}}/rendered";

    private sealed class SeriesSpecification : BaseSpecification<RadiologyScans>
    {
        public SeriesSpecification(string uid, Guid? patientId, string? studyUid, Guid? applicationUserId)
            : base(s => s.SeriesInstanceUID == uid && (!patientId.HasValue || s.PatientId == patientId.Value)
                && (studyUid == null || s.StudyInstanceUID == studyUid)
                && (!applicationUserId.HasValue || s.Patient.ApplicationUserId == applicationUserId.Value)) { }
    }
}
