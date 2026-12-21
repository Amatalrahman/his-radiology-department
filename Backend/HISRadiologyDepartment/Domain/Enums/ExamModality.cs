namespace Domain.Enums;

/// <summary>
/// Supported imaging modalities for radiology examination requests (Phase 2 contract).
/// Separate from <see cref="Modality"/> so Member 4's DICOM upload contract (XRAY/ULTRASOUND/MAMMOGRAPHY) is not broken.
/// </summary>
public enum ExamModality
{
    MRI,
    CT,
    XRay,
    Ultrasound
}
