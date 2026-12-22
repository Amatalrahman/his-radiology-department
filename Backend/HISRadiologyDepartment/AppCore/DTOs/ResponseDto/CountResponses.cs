namespace AppCore.DTOs.ResponseDto;

/// How many records fall on one clinic calendar day (yyyy-MM-dd). Days without records are omitted.
public class CountGraphResponseDto
{
    public string Date { get; set; } = string.Empty;
    public int Count { get; set; }
}

/// How many records share one status or modality. Values without records are omitted.
public sealed record CountByResponseDto(string Key, int Count);
