using System;
using System.Collections.Generic;
using System.Text;

namespace Domain.Constants
{
    public static class Roles
    {
        public const string Administrator = "Administrator";
        public const string Radiologist = "Radiologist";
        public const string ReferringPhysician = "ReferringPhysician";
        public const string Patient = "Patient";
        public const string Staff = "Patient";

        public static readonly IReadOnlyList<string> All =
        [
            Administrator,
            Radiologist,
            ReferringPhysician,
            Patient,
            Staff
        ];
    }
}
