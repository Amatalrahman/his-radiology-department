using System.Buffers.Binary;
using System.IO.Compression;
using System.Net;
using System.Security.Claims;
using System.Text.Encodings.Web;
using AppCore.Common;
using AppCore.Interfaces.IServices;
using AppCore.Services;
using Dicom;
using Dicom.Imaging;
using Dicom.IO.Buffer;
using Domain.Constants;
using Domain.Radiology_Scans;
using Infrastructure.Imaging;
using HISRadiologyDepartmentAPI.Controllers;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

namespace HISRadiologyDepartment.Tests;

public sealed class ScanRenderingTests
{
    private sealed class ScanTestAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var token = Request.Headers.Authorization.ToString();
            if (token is not ("Bearer patient" or "Bearer staff")) return Task.FromResult(AuthenticateResult.NoResult());
            var patient = token == "Bearer patient";
            var identity = new ClaimsIdentity([
                new(ClaimTypes.NameIdentifier, (patient ? TestUsers.Patient1UserId : TestUsers.StaffId).ToString()),
                new(ClaimTypes.Role, patient ? Roles.Patient : Roles.Staff)], Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name)));
        }
    }
    private const string Study = "1.2.840.100.1";
    private const string Series = "1.2.840.100.2";
    private static ScanCallerContext Staff => new(TestUsers.StaffId, Roles.Staff);
    private static ScanCallerContext Patient => new(TestUsers.Patient1UserId, Roles.Patient);

    private sealed class MemoryStorage : IScanStorage
    {
        public Dictionary<string, byte[]> Files { get; } = [];
        public (Stream Content, string ContentType)? OpenRead(string key) => Files.TryGetValue(key, out var bytes)
            ? (new MemoryStream(bytes, writable: false), "application/dicom") : null;
        public Task<string> SaveAsync(Stream content, long length) => throw new NotSupportedException();
        public void Delete(string storageKey) => Files.Remove(storageKey);
    }

    private static byte[] DicomBytes(byte[] frames, int instance = 1, double? position = null, bool inverted = false, bool rgb = false)
    {
        var dataset = new DicomDataset(DicomTransferSyntax.ExplicitVRLittleEndian)
        {
            { DicomTag.SOPClassUID, DicomUID.SecondaryCaptureImageStorage },
            { DicomTag.SOPInstanceUID, DicomUID.Generate() },
            { DicomTag.StudyInstanceUID, Study }, { DicomTag.SeriesInstanceUID, Series },
            { DicomTag.Modality, "CT" }, { DicomTag.InstanceNumber, instance },
            { DicomTag.Rows, (ushort)1 }, { DicomTag.Columns, (ushort)1 },
            { DicomTag.BitsAllocated, (ushort)8 }, { DicomTag.BitsStored, (ushort)8 },
            { DicomTag.HighBit, (ushort)7 }, { DicomTag.PixelRepresentation, (ushort)0 },
            { DicomTag.SamplesPerPixel, (ushort)(rgb ? 3 : 1) },
            { DicomTag.PhotometricInterpretation, rgb ? "RGB" : inverted ? "MONOCHROME1" : "MONOCHROME2" },
            { DicomTag.WindowCenter, 127.5 }, { DicomTag.WindowWidth, 256.0 }
        };
        if (rgb) dataset.Add(DicomTag.PlanarConfiguration, (ushort)0);
        if (position.HasValue)
        {
            dataset.Add(DicomTag.ImagePositionPatient, 0.0, 0.0, position.Value);
            dataset.Add(DicomTag.ImageOrientationPatient, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0);
        }
        var pixels = DicomPixelData.Create(dataset, true);
        if (rgb) pixels.AddFrame(new MemoryByteBuffer(frames));
        else foreach (var frame in frames) pixels.AddFrame(new MemoryByteBuffer([frame]));
        using var stream = new MemoryStream(); new DicomFile(dataset).Save(stream); return stream.ToArray();
    }

    private static byte[] FirstPixel(byte[] png)
    {
        Assert.Equal(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }, png[..8]);
        Assert.Equal(1, BinaryPrimitives.ReadInt32BigEndian(png.AsSpan(16, 4)));
        Assert.Equal(1, BinaryPrimitives.ReadInt32BigEndian(png.AsSpan(20, 4)));
        using var compressed = new MemoryStream();
        for (var offset = 8; offset + 12 <= png.Length;)
        {
            var length = BinaryPrimitives.ReadInt32BigEndian(png.AsSpan(offset, 4));
            if (System.Text.Encoding.ASCII.GetString(png, offset + 4, 4) == "IDAT") compressed.Write(png, offset + 8, length);
            offset += length + 12;
        }
        compressed.Position = 0;
        using var inflate = new ZLibStream(compressed, CompressionMode.Decompress);
        using var row = new MemoryStream(); inflate.CopyTo(row);
        // For the first 1x1 pixel every PNG predictor has zero left/upper neighbours.
        return row.ToArray()[1..5];
    }

    [Fact]
    public async Task SingleAndMultipleFramesRenderAsDifferentPngPixels()
    {
        var renderer = new DicomFrameRenderer();
        var bytes = DicomBytes([0, 255]);
        using var metadata = new MemoryStream(bytes);
        var info = await renderer.ReadInfoAsync(metadata);
        Assert.Equal(2, info.FrameCount); Assert.Equal(1, info.Width);
        using var first = new MemoryStream(bytes); using var second = new MemoryStream(bytes);
        var black = FirstPixel(await renderer.RenderAsync(first, 0));
        var white = FirstPixel(await renderer.RenderAsync(second, 1));
        Assert.True(black[0] < 5); Assert.True(white[0] > 250);
        Assert.Equal(255, black[3]); Assert.Equal(255, white[3]);
    }

    [Fact]
    public async Task ColorChannelsAndMonochromeInversionArePreserved()
    {
        var renderer = new DicomFrameRenderer();
        using var rgb = new MemoryStream(DicomBytes([255, 0, 0], rgb: true));
        Assert.Equal(new byte[] { 255, 0, 0, 255 }, FirstPixel(await renderer.RenderAsync(rgb, 0)));
        using var inverse = new MemoryStream(DicomBytes([0], inverted: true));
        Assert.True(FirstPixel(await renderer.RenderAsync(inverse, 0))[0] > 250);
    }

    [Fact]
    public async Task SignedSixteenBitPixelsUseTheDicomWindow()
    {
        var file = DicomFile.Open(new MemoryStream(DicomBytes([0])));
        var dataset = file.Dataset; dataset.Remove(DicomTag.PixelData);
        dataset.AddOrUpdate(DicomTag.BitsAllocated, (ushort)16);
        dataset.AddOrUpdate(DicomTag.BitsStored, (ushort)16);
        dataset.AddOrUpdate(DicomTag.HighBit, (ushort)15);
        dataset.AddOrUpdate(DicomTag.PixelRepresentation, (ushort)1);
        dataset.AddOrUpdate(DicomTag.WindowCenter, 0.0);
        dataset.AddOrUpdate(DicomTag.WindowWidth, 65536.0);
        var pixels = DicomPixelData.Create(dataset, true);
        pixels.AddFrame(new MemoryByteBuffer([0, 128]));
        pixels.AddFrame(new MemoryByteBuffer([255, 127]));
        using var bytes = new MemoryStream(); file.Save(bytes);
        using var first = new MemoryStream(bytes.ToArray()); using var second = new MemoryStream(bytes.ToArray());
        var renderer = new DicomFrameRenderer();
        Assert.True(FirstPixel(await renderer.RenderAsync(first, 0))[0] < 5);
        Assert.True(FirstPixel(await renderer.RenderAsync(second, 1))[0] > 250);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(1)]
    public async Task InvalidFrameIndexesAreValidationErrors(int frame)
    {
        using var stream = new MemoryStream(DicomBytes([10]));
        await Assert.ThrowsAsync<ValidationException>(() => new DicomFrameRenderer().RenderAsync(stream, frame));
    }

    [Fact]
    public async Task CorruptFilesAndMissingPixelsAreUnsupported()
    {
        using var bad = new MemoryStream([1, 2, 3, 4]);
        await Assert.ThrowsAsync<UnsupportedDicomException>(() => new DicomFrameRenderer().ReadInfoAsync(bad));
        var file = DicomFile.Open(new MemoryStream(DicomBytes([1]))); file.Dataset.Remove(DicomTag.PixelData);
        using var noPixels = new MemoryStream(); file.Save(noPixels); noPixels.Position = 0;
        await Assert.ThrowsAsync<UnsupportedDicomException>(() => new DicomFrameRenderer().ReadInfoAsync(noPixels));
    }

    [Fact]
    public async Task PatientsCannotReadAnotherPatientsFramesOrSeries()
    {
        using var fixture = new AppointmentFixture(); await fixture.SeedAsync();
        var storage = new MemoryStorage(); storage.Files["scan"] = DicomBytes([32]);
        var scan = new RadiologyScans { PatientId = fixture.OtherPatient.Id, StorageKey = "scan", StudyInstanceUID = Study, SeriesInstanceUID = Series };
        fixture.Db.Set<RadiologyScans>().Add(scan); await fixture.Db.SaveChangesAsync();
        var service = new ScanRenderingService(fixture.UnitOfWork, storage, new DicomFrameRenderer());
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetFramesAsync(scan.Id, Patient));
        await Assert.ThrowsAsync<NotFoundException>(() => service.RenderAsync(scan.Id, 0, Patient));
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetSeriesAsync(Series, null, null, Patient));
        Assert.Equal(1, (await service.GetFramesAsync(scan.Id, Staff)).FrameCount);
    }

    [Fact]
    public async Task SeriesUsesGeometryBeforeInstanceNumberAndReturnsPatientUrls()
    {
        using var fixture = new AppointmentFixture(); await fixture.SeedAsync();
        var storage = new MemoryStorage(); var ids = new List<Guid>();
        foreach (var (instance, z) in new[] { (1, 20.0), (2, 10.0) })
        {
            var key = instance.ToString(); storage.Files[key] = DicomBytes([32], instance, z);
            var scan = new RadiologyScans { PatientId = fixture.Patient.Id, StorageKey = key, StudyInstanceUID = Study, SeriesInstanceUID = Series };
            fixture.Db.Set<RadiologyScans>().Add(scan); ids.Add(scan.Id);
        }
        await fixture.Db.SaveChangesAsync();
        var service = new ScanRenderingService(fixture.UnitOfWork, storage, new DicomFrameRenderer());
        var result = await service.GetSeriesAsync(Series, fixture.Patient.Id, Study, Patient);
        Assert.Equal("ImagePositionPatient", result.Ordering);
        Assert.Equal(ids[1], result.Instances[0].ScanId);
        Assert.Contains("/my/", result.Instances[0].FramesUrl);
        Assert.Contains("{frameIndex}", result.Instances[0].RenderedFrameUrlTemplate);
    }

    [Fact]
    public async Task SeriesFallsBackToInstanceNumberAndRejectsAmbiguousPatientGroups()
    {
        using var fixture = new AppointmentFixture(); await fixture.SeedAsync(); var storage = new MemoryStorage();
        foreach (var i in new[] { 2, 1 })
        {
            storage.Files[i.ToString()] = DicomBytes([32], i);
            fixture.Db.Set<RadiologyScans>().Add(new() { PatientId = fixture.Patient.Id, StorageKey = i.ToString(), StudyInstanceUID = Study, SeriesInstanceUID = Series });
        }
        await fixture.Db.SaveChangesAsync();
        var service = new ScanRenderingService(fixture.UnitOfWork, storage, new DicomFrameRenderer());
        var ordered = await service.GetSeriesAsync(Series, null, null, Staff);
        Assert.Equal("InstanceNumber", ordered.Ordering); Assert.Equal(1, ordered.Instances[0].InstanceNumber);
        fixture.Db.Set<RadiologyScans>().Add(new() { PatientId = fixture.OtherPatient.Id, StorageKey = "1", StudyInstanceUID = Study, SeriesInstanceUID = Series });
        await fixture.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<ConflictException>(() => service.GetSeriesAsync(Series, null, null, Staff));
        Assert.Equal(2, (await service.GetSeriesAsync(Series, fixture.Patient.Id, null, Staff)).Instances.Count);
        await Assert.ThrowsAsync<ValidationException>(() => service.GetSeriesAsync("bad/uid", null, null, Staff));
    }

    [Fact]
    public async Task HttpEndpointsRequireAuthenticationProtectPatientsAndReturnUncachedPng()
    {
        using var fixture = new AppointmentFixture(); await fixture.SeedAsync();
        var storage = new MemoryStorage(); storage.Files["own"] = DicomBytes([128]); storage.Files["bad"] = [1, 2, 3];
        var own = new RadiologyScans { PatientId = fixture.Patient.Id, StorageKey = "own", SeriesInstanceUID = Series, StudyInstanceUID = Study };
        var other = new RadiologyScans { PatientId = fixture.OtherPatient.Id, StorageKey = "own", SeriesInstanceUID = Series, StudyInstanceUID = Study };
        var corrupt = new RadiologyScans { PatientId = fixture.Patient.Id, StorageKey = "bad" };
        fixture.Db.Set<RadiologyScans>().AddRange(own, other, corrupt); await fixture.Db.SaveChangesAsync();
        var builder = WebApplication.CreateBuilder(); builder.WebHost.UseUrls("http://127.0.0.1:0"); builder.Logging.ClearProviders();
        builder.Services.AddControllers().AddApplicationPart(typeof(ScanRenderingController).Assembly);
        builder.Services.AddSingleton<IScanRenderingService>(new ScanRenderingService(fixture.UnitOfWork, storage, new DicomFrameRenderer()));
        builder.Services.AddAuthentication("ScanTest").AddScheme<AuthenticationSchemeOptions, ScanTestAuthentication>("ScanTest", _ => { });
        builder.Services.AddAuthorization();
        await using var app = builder.Build(); app.UseAuthentication(); app.UseAuthorization(); app.MapControllers(); await app.StartAsync();
        try
        {
            using var client = new HttpClient { BaseAddress = new Uri(app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single()) };
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync($"/api/radiology-scans/{own.Id}/frames")).StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "patient");
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/radiology-scans/{own.Id}/frames")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/radiology-scans/my/{other.Id}/frames")).StatusCode);
            var png = await client.GetAsync($"/api/radiology-scans/my/{own.Id}/frames/0/rendered");
            Assert.Equal(HttpStatusCode.OK, png.StatusCode); Assert.Equal("image/png", png.Content.Headers.ContentType?.MediaType);
            Assert.True(png.Headers.CacheControl?.NoStore); FirstPixel(await png.Content.ReadAsByteArrayAsync());
            Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync($"/api/radiology-scans/my/{own.Id}/frames/1/rendered")).StatusCode);
            Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await client.GetAsync($"/api/radiology-scans/my/{corrupt.Id}/frames")).StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "staff");
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/radiology-scans/{own.Id}/frames/0/rendered")).StatusCode);
            Assert.Equal(HttpStatusCode.Conflict, (await client.GetAsync($"/api/radiology-scans/series/{Series}/instances")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/radiology-scans/series/{Series}/instances?patientId={fixture.Patient.Id}")).StatusCode);
        }
        finally { await app.StopAsync(); }
    }
}
