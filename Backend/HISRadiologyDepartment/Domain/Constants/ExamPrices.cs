using Domain.Enums;

namespace Domain.Constants;

/// Estimated price of an examination by modality. Shown when requesting an exam; not a final bill.
public static class ExamPrices
{
    public const string Currency = "EGP";

    public const decimal Mri = 3500m;
    public const decimal Ct = 2000m;
    public const decimal XRay = 300m;
    public const decimal Ultrasound = 500m;

    public static readonly IReadOnlyDictionary<ExamModality, decimal> All = new Dictionary<ExamModality, decimal>
    {
        [ExamModality.MRI] = Mri,
        [ExamModality.CT] = Ct,
        [ExamModality.XRay] = XRay,
        [ExamModality.Ultrasound] = Ultrasound
    };
}
