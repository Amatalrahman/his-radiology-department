using AppCore.DTOs.RequestDto.RadiologyScans;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.RadiologyScans;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Specifications;
using Domain.Enums;
using Domain.Patients;
using Domain.Radiology_Scans;
using System.Linq.Expressions;
using Dicom;
namespace AppCore.Services
{
    public class RadiologyScansService : IRadiologyScansService
    {
        private readonly IUnitOfWork _unitOfWork;
        private readonly IScanStorage _scanStorage;

        public RadiologyScansService(
            IUnitOfWork unitOfWork,
            IScanStorage scanStorage)
        {
            _unitOfWork = unitOfWork;
            _scanStorage = scanStorage;
        }

        public async Task<ScanResponseDto> UploadAsync(
     UploadScanDto dto, Guid userId)
        {
            var patient = await _unitOfWork.Repository<Patient>()
                .GetByIdAsync(dto.PatientId);

            if (patient == null)
                throw new KeyNotFoundException("Patient not found.");

            if (dto.File == null || dto.File.Length == 0)
                throw new ArgumentException("Invalid DICOM file.");

            // Extract metadata from the actual DICOM file.
            (string StudyInstanceUID, string SeriesInstanceUID, Modality Modality)
                metadata;

            await using (var dicomStream = dto.File.OpenReadStream())
            {
                metadata = await ExtractDicomMetadataAsync(dicomStream);
            }

            string storageKey;

            await using (var stream = dto.File.OpenReadStream())
            {
                storageKey = await _scanStorage.SaveAsync(
                    stream, dto.File.Length);
            }

            try
            {
                var scan = MapToEntity(dto, userId, storageKey, metadata);

                await _unitOfWork.Repository<RadiologyScans>().AddAsync(scan);
                await _unitOfWork.SaveChangesAsync();

                return ScanSelector().Compile().Invoke(scan);
            }
            catch
            {
                _scanStorage.Delete(storageKey);
                throw;
            }
        }

        public async Task<PagedResponse<ScanResponseDto>> GetAllAsync(
            int pageNumber, int pageSize)
        {
            var scans = await _unitOfWork.Repository<RadiologyScans>()
                .GetPagedAsync(pageNumber, pageSize, ScanSelector());

            return new PagedResponse<ScanResponseDto>
            {
                Items = scans.Items,
                TotalCount = scans.TotalCount,
                Page = pageNumber,
                PageSize = pageSize
            };
        }

        public async Task<PagedResponse<ScanResponseDto>> SearchAsync(
            ScanSearchDto search)
        {
            var repository = _unitOfWork.Repository<RadiologyScans>();
            var specification = new ScanSpecification(search);

            var scans = await repository.ListAsync(
                specification, ScanSelector());

            int totalCount = await repository.CountAsync(specification);

            return new PagedResponse<ScanResponseDto>
            {
                Items = scans,
                TotalCount = totalCount,
                Page = search.Page,
                PageSize = search.PageSize
            };
        }

        public async Task<(Stream Content, string ContentType)> DownloadAsync(
            Guid id)
        {
            var scan = await _unitOfWork.Repository<RadiologyScans>()
                .GetByIdAsync(id);

            if (scan == null)
                throw new KeyNotFoundException("Scan not found.");

            return _scanStorage.OpenRead(scan.StorageKey)
                ?? throw new KeyNotFoundException("Scan file not found.");
        }


        public async Task<ScanResponseDto> GetByIdAsync(Guid id)
        {
            var specification = new ScanSpecification(
                new ScanSearchDto { Id = id });

            var scan = await _unitOfWork.Repository<RadiologyScans>()
                .GetProjectedEntityWithSpecAsync(specification, ScanSelector());

            if (scan == null)
                throw new KeyNotFoundException("Scan doesn't exist.");

            return scan;
        }


        public async Task<PagedResponse<ScanResponseDto>> GetMyScansAsync( Guid userId, int pageNumber, int pageSize)
        {
            var search = new ScanSearchDto
            {
                ApplicationUserId = userId,
                Page = pageNumber,
                PageSize = pageSize
            };

            return await SearchMyScansAsync(userId, search);
        }
        public async Task<PagedResponse<ScanResponseDto>> SearchMyScansAsync(Guid userId, ScanSearchDto search)
        {
            search.ApplicationUserId = userId;
            search.PatientId = null;
            var scans = await SearchAsync(search);
            foreach (var scan in scans.Items)
                scan.DownloadUrl = $"/api/radiology-scans/my/{scan.Id}/download";

            return scans;
        }



        public async Task<(Stream Content, string ContentType)> DownloadMyScanAsync( Guid userId, Guid scanId)
        {
            var specification = new ScanSpecification(
                new ScanSearchDto
                {
                    Id = scanId,
                    ApplicationUserId = userId
                });

            var scan = await _unitOfWork.Repository<RadiologyScans>()
                .ListAsync(specification);

            var entity = scan.FirstOrDefault();

            if (entity == null)
                throw new KeyNotFoundException("Scan not found.");

            return _scanStorage.OpenRead(entity.StorageKey)
                ?? throw new KeyNotFoundException("Scan file not found.");
        }

        public async Task<ScanResponseDto> GetMyScansByIdAsync(Guid userId,Guid id)
        {
            var specification = new ScanSpecification(
              new ScanSearchDto { Id = id,ApplicationUserId=userId });

            var scan = await _unitOfWork.Repository<RadiologyScans>()
                .GetProjectedEntityWithSpecAsync(specification, ScanSelector());

            if (scan == null)
                throw new KeyNotFoundException("Scan doesn't exist.");

            scan.DownloadUrl = $"/api/radiology-scans/my/{scan.Id}/download";
            return scan;
        }


        // Helper Methods

        private RadiologyScans MapToEntity(UploadScanDto dto, Guid userId, string storageKey,
            (string StudyInstanceUID, string SeriesInstanceUID, Modality Modality) metadata)
        {
            return new RadiologyScans
            {
                PatientId = dto.PatientId,
                StorageKey = storageKey,
                UploadedAtUtc = DateTime.UtcNow,
                UploadedByUserId = userId,

                Modality = metadata.Modality,
                StudyInstanceUID = metadata.StudyInstanceUID,
                SeriesInstanceUID = metadata.SeriesInstanceUID
            };
        }

        private Expression<Func<RadiologyScans, ScanResponseDto>> ScanSelector()
        {
            return s => new ScanResponseDto
            {
                Id = s.Id,
                PatientId = s.PatientId,
                Modality = s.Modality,
                UploadedAtUtc = s.UploadedAtUtc,
                UploadedByUserId = s.UploadedByUserId,
                StudyInstanceUID = s.StudyInstanceUID,
                SeriesInstanceUID=s.SeriesInstanceUID,
                DownloadUrl = $"/api/radiology-scans/{s.Id}/download"
            };
        }


        private async Task<(string StudyInstanceUID, string SeriesInstanceUID, Modality Modality)>
    ExtractDicomMetadataAsync(Stream stream)
        {
            DicomFile dicomFile;

            try
            {
                dicomFile = await DicomFile.OpenAsync(stream);
            }
            catch (Exception ex) when (
                ex is DicomFileException ||
                ex is DicomDataException)
            {
                throw new ArgumentException("The uploaded file is not a valid DICOM file.", ex);
            }

            var dataset = dicomFile.Dataset;

            if (!dataset.TryGetSingleValue(
                DicomTag.StudyInstanceUID, out string studyUID))
            {
                throw new ArgumentException("Study Instance UID is missing.");
            }

            if (!dataset.TryGetSingleValue(
                DicomTag.SeriesInstanceUID, out string seriesUID))
            {
                throw new ArgumentException("Series Instance UID is missing.");
            }

            if (!dataset.TryGetSingleValue(
                DicomTag.Modality, out string dicomModality))
            {
                throw new ArgumentException("DICOM Modality is missing.");
            }

            var modality = dicomModality switch
            {
                "MR" => Modality.MRI,
                "CT" => Modality.CT,
                "US" => Modality.ULTRASOUND,
                "MG" => Modality.MAMMOGRAPHY,
                "CR" or "DX" => Modality.XRAY,

                _ => throw new ArgumentException(
                    $"Unsupported DICOM modality: {dicomModality}")
            };

            return (studyUID, seriesUID, modality);
        }


    }
}
