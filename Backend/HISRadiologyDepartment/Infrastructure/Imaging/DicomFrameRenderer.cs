using AppCore.Common;
using AppCore.Interfaces.IServices;
using Dicom;
using Dicom.Imaging;
using Dicom.Imaging.Codec;
using StbImageWriteSharp;

namespace Infrastructure.Imaging;

public sealed class DicomFrameRenderer : IDicomFrameRenderer
{
    private const long MaxFileBytes = 128L * 1024 * 1024;
    private const long MaxFramePixels = 16L * 1024 * 1024;

    public async Task<DicomFrameInfo> ReadInfoAsync(Stream stream, CancellationToken cancellationToken = default)
    {
        var file = await OpenAsync(stream, cancellationToken);
        return Info(file.Dataset);
    }

    public async Task<byte[]> RenderAsync(Stream stream, int frameIndex, CancellationToken cancellationToken = default)
    {
        var file = await OpenAsync(stream, cancellationToken);
        var info = Info(file.Dataset);
        if (frameIndex < 0 || frameIndex >= info.FrameCount)
            throw new ValidationException("frameIndex", $"Frame index must be between 0 and {info.FrameCount - 1}.");
        try
        {
            cancellationToken.ThrowIfCancellationRequested();
            var image = new DicomImage(file.Dataset) { ShowOverlays = false };
            using var rendered = image.RenderImage(frameIndex);
            var source = rendered.Pixels.Data;
            var pixels = new byte[checked(info.Width * info.Height * 4)];
            if (source.Length != pixels.Length / 4) throw new UnsupportedDicomException("The decoded DICOM frame has invalid dimensions.");
            for (var i = 0; i < source.Length; i++)
            {
                if ((i & 65535) == 0) cancellationToken.ThrowIfCancellationRequested();
                var argb = source[i];
                pixels[i * 4] = (byte)(argb >> 16);
                pixels[i * 4 + 1] = (byte)(argb >> 8);
                pixels[i * 4 + 2] = (byte)argb;
                pixels[i * 4 + 3] = 255;
            }
            await using var output = new MemoryStream();
            new ImageWriter().WritePng(pixels, info.Width, info.Height, ColorComponents.RedGreenBlueAlpha, output);
            cancellationToken.ThrowIfCancellationRequested();
            return output.ToArray();
        }
        catch (DicomCodecException) { throw new UnsupportedDicomException("The DICOM transfer syntax has no available decoder on this server."); }
        catch (Exception ex) when (ex is DicomImagingException or DicomDataException or NotSupportedException or ArgumentException or IndexOutOfRangeException)
        { throw new UnsupportedDicomException("This DICOM pixel format cannot be rendered on this server."); }
    }

    private static async Task<DicomFile> OpenAsync(Stream stream, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (stream.CanSeek && stream.Length > MaxFileBytes)
            throw new UnsupportedDicomException("DICOM rendering supports files up to 128 MiB.");
        try
        {
            var file = await DicomFile.OpenAsync(stream);
            cancellationToken.ThrowIfCancellationRequested();
            return file ?? throw new UnsupportedDicomException("The stored file is not a readable DICOM file.");
        }
        catch (Exception ex) when (ex is DicomFileException or DicomDataException or EndOfStreamException)
        { throw new UnsupportedDicomException("The stored file is not a readable DICOM file."); }
    }

    private static DicomFrameInfo Info(DicomDataset dataset)
    {
        try
        {
            if (!dataset.Contains(DicomTag.PixelData)) throw new UnsupportedDicomException("This DICOM object has no integer pixel data to render.");
            var width = dataset.GetSingleValueOrDefault<ushort>(DicomTag.Columns, 0);
            var height = dataset.GetSingleValueOrDefault<ushort>(DicomTag.Rows, 0);
            var frames = dataset.GetSingleValueOrDefault(DicomTag.NumberOfFrames, 1);
            if (width == 0 || height == 0 || (long)width * height > MaxFramePixels || frames < 1 || frames > 100000)
                throw new UnsupportedDicomException("The DICOM image dimensions or frame count are unsupported.");
            int? instance = dataset.TryGetSingleValue<int>(DicomTag.InstanceNumber, out var number) ? number : null;
            dataset.TryGetValues<double>(DicomTag.ImagePositionPatient, out var position);
            dataset.TryGetValues<double>(DicomTag.ImageOrientationPatient, out var orientation);
            return new(frames, width, height, instance, position, orientation);
        }
        catch (DicomDataException) { throw new UnsupportedDicomException("The DICOM image metadata is invalid."); }
    }
}
