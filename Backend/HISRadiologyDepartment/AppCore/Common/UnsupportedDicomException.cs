namespace AppCore.Common;

public sealed class UnsupportedDicomException(string message) : Exception(message);
