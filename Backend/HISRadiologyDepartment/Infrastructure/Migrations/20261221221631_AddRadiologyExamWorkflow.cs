using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddRadiologyExamWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "RadiologyExams",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PatientId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestedById = table.Column<Guid>(type: "uuid", nullable: false),
                    AssignedRadiologistId = table.Column<Guid>(type: "uuid", nullable: true),
                    Modality = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    BodyPart = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ClinicalIndication = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    Priority = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    SourceAppointmentId = table.Column<Guid>(type: "uuid", nullable: true),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    RequestedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ScheduledAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ConcurrencyStamp = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RadiologyExams", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RadiologyExams_Doctors_AssignedRadiologistId",
                        column: x => x.AssignedRadiologistId,
                        principalTable: "Doctors",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RadiologyExams_Patients_PatientId",
                        column: x => x.PatientId,
                        principalTable: "Patients",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RadiologyScans",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PatientId = table.Column<Guid>(type: "uuid", nullable: false),
                    StorageKey = table.Column<string>(type: "text", nullable: false),
                    StudyInstanceUID = table.Column<string>(type: "text", nullable: true),
                    SeriesInstanceUID = table.Column<string>(type: "text", nullable: true),
                    Modality = table.Column<int>(type: "integer", nullable: true),
                    UploadedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UploadedByUserId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RadiologyScans", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RadiologyScans_Patients_PatientId",
                        column: x => x.PatientId,
                        principalTable: "Patients",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ExamReports",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ExamId = table.Column<Guid>(type: "uuid", nullable: false),
                    Findings = table.Column<string>(type: "character varying(8000)", maxLength: 8000, nullable: false),
                    Impression = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    Outcome = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    FollowUpRecommended = table.Column<bool>(type: "boolean", nullable: false),
                    FollowUpRecommendation = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    FollowUpInDays = table.Column<int>(type: "integer", nullable: true),
                    AuthorId = table.Column<Guid>(type: "uuid", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    FinalizedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExamReports", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ExamReports_RadiologyExams_ExamId",
                        column: x => x.ExamId,
                        principalTable: "RadiologyExams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ExamStatusHistory",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ExamId = table.Column<Guid>(type: "uuid", nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ChangedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ChangedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Note = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExamStatusHistory", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ExamStatusHistory_RadiologyExams_ExamId",
                        column: x => x.ExamId,
                        principalTable: "RadiologyExams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ExamReports_AuthorId",
                table: "ExamReports",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_ExamReports_ExamId",
                table: "ExamReports",
                column: "ExamId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ExamStatusHistory_ExamId_ChangedAtUtc",
                table: "ExamStatusHistory",
                columns: new[] { "ExamId", "ChangedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyExams_AssignedRadiologistId",
                table: "RadiologyExams",
                column: "AssignedRadiologistId");

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyExams_Modality_Priority",
                table: "RadiologyExams",
                columns: new[] { "Modality", "Priority" });

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyExams_PatientId",
                table: "RadiologyExams",
                column: "PatientId");

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyExams_RequestedById",
                table: "RadiologyExams",
                column: "RequestedById");

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyExams_SourceAppointmentId",
                table: "RadiologyExams",
                column: "SourceAppointmentId");

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyExams_Status_RequestedAtUtc",
                table: "RadiologyExams",
                columns: new[] { "Status", "RequestedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyScans_PatientId",
                table: "RadiologyScans",
                column: "PatientId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ExamReports");

            migrationBuilder.DropTable(
                name: "ExamStatusHistory");

            migrationBuilder.DropTable(
                name: "RadiologyScans");

            migrationBuilder.DropTable(
                name: "RadiologyExams");
        }
    }
}
