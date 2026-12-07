using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Patient;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Specifications;
using Domain.Patients;
using Microsoft.AspNetCore.Http;
using System.Linq.Expressions;

namespace AppCore.Services
{
    public class PatientService: IPatientService
    {
        private readonly IUnitOfWork _unitOfWork;
        private const long MaximumPhotoSize = 5 * 1024 * 1024;
        private const int ImageHeaderLength = 12;
        public PatientService(IUnitOfWork unitOfWork)
        {
            _unitOfWork = unitOfWork;
        }

        public async Task CreateAsync(CreatePatientRequestDto dto, Guid createdById)
        {
            Patient patient = MapToEntity(dto, createdById);

            if (dto.Photo != null)
                patient.PhotoStorageKey = await SavePhotoAsync(dto.Photo);

            await _unitOfWork.Repository<Patient>().AddAsync(patient);
            await _unitOfWork.SaveChangesAsync();
        }

        public async Task<PagedResponse<PatientResponseDto>> GetAllAsync(int pageNumber, int pageSize)
        {
            var patients=await _unitOfWork.Repository<Patient>().GetPagedAsync(pageNumber,pageSize, PatientSelector());
            return new PagedResponse<PatientResponseDto>
            {
                Items = patients.Items,
                TotalCount=patients.TotalCount,
                PageNumber = pageNumber,
                PageSize = pageSize
            };
        }

        public async Task<PatientResponseDto?> GetByIdAsync(Guid id)
        {
            var specification = new PatientSpecification(new PatientSearchDto { Id = id });
            var patient = await _unitOfWork.Repository<Patient>().GetProjectedEntityWithSpecAsync(specification, PatientDetailsSelector());

            if (patient == null)
                throw new KeyNotFoundException("Patient Doesn't Exist");
            return patient;

        }

        public async Task<PagedResponse<PatientResponseDto>> SearchAsync(PatientSearchDto search)
        {
            var repository = _unitOfWork.Repository<Patient>();
            var specification = new PatientSpecification(search);
            var patients= await repository.ListAsync(specification, PatientSelector());
            int totalCount= await repository.CountAsync(specification);
            return new PagedResponse<PatientResponseDto>
            {
                Items = patients,
                TotalCount = totalCount,
                PageNumber = search.PageNumber,
                PageSize = search.PageSize
            };
        }

        public async Task UpdateAsync(UpdatePatientDto update, Guid id)
        {
            var patient = await _unitOfWork.Repository<Patient>().GetByIdAsync(id);

            if (patient == null)
                throw new KeyNotFoundException("Patient not found");

            patient.FullName = update.FullName ?? patient.FullName;
            patient.DateOfBirth = update.DateOfBirth ?? patient.DateOfBirth;
            patient.Gender = update.Gender ?? patient.Gender;
            patient.Email = update.Email ?? patient.Email;
            patient.PhoneNumber = update.PhoneNumber ?? patient.PhoneNumber;
            patient.Address = update.Address ?? patient.Address;
            patient.PhotoStorageKey = update.PhotoStorageKey ?? patient.PhotoStorageKey;
            patient.UpdatedAtUtc = DateTime.UtcNow;

            await _unitOfWork.SaveChangesAsync();
        }



        //Helper Methods
        private Patient MapToEntity(CreatePatientRequestDto dto, Guid createdByUserId)
        {
            return new Patient
            {
                FullName = dto.FullName,
                DateOfBirth = dto.DateOfBirth!.Value,
                Gender = dto.Gender!.Value,
                Email = dto.Email,
                PhoneNumber = dto.PhoneNumber,
                Address = dto.Address,
                CreatedByUserId = createdByUserId
            };
        }

        private Expression<Func<Patient, PatientResponseDto>> PatientSelector()
        {
            return p => new PatientResponseDto
            {
                Id = p.Id,
                FullName = p.FullName,
                DateOfBirth = p.DateOfBirth,
                Gender = p.Gender,
                Email = p.Email,
                PhoneNumber = p.PhoneNumber,
                Address = p.Address,
            };
        }

        private Expression<Func<Patient, PatientResponseDto>> PatientDetailsSelector()
        {
            return p => new PatientResponseDto
            {
                Id = p.Id,
                FullName = p.FullName,
                DateOfBirth = p.DateOfBirth,
                Gender = p.Gender,
                Email = p.Email,
                PhoneNumber = p.PhoneNumber,
                Address = p.Address,
                CreatedAtUtc = p.CreatedAtUtc,
                PhotoStorageKey = p.PhotoStorageKey
            };
        }

        private async Task<string> SavePhotoAsync(IFormFile photo)
        {
            if (photo.Length < ImageHeaderLength ||
                photo.Length > MaximumPhotoSize)
                throw new InvalidDataException("Invalid image size.");

            await using var stream = photo.OpenReadStream();

            var header = new byte[ImageHeaderLength];
            await stream.ReadExactlyAsync(header);

            bool isJpeg = header[0] == 0xFF &&
                          header[1] == 0xD8 &&
                          header[2] == 0xFF;

            bool isPng = header.AsSpan(0, 8).SequenceEqual(
                new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });

            if (!isJpeg && !isPng)
                throw new InvalidDataException("Only JPEG and PNG are allowed.");

            var extension = isJpeg ? ".jpg" : ".png";
            var fileName = $"{Guid.NewGuid()}{extension}";

            var directory = Path.Combine(
                AppContext.BaseDirectory, "PatientPhotos");

            Directory.CreateDirectory(directory);

            var filePath = Path.Combine(directory, fileName);

            stream.Position = 0;

            await using var fileStream = new FileStream(
                filePath, FileMode.CreateNew);

            await stream.CopyToAsync(fileStream);

            return fileName;
        }

    }
}
