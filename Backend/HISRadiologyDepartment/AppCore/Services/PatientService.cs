using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Patient;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Specifications;
using Domain.Constants;
using Domain.Patients;
using Domain.Radiology_Scans;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Diagnostics.Metrics;
using System.Linq.Expressions;

namespace AppCore.Services
{
    public class PatientService: IPatientService
    {
        private readonly IUnitOfWork _unitOfWork;
        private readonly IPatientPhotoStorage _photoStorage;

        public PatientService(IUnitOfWork unitOfWork, IPatientPhotoStorage photoStorage)
        {
            _unitOfWork = unitOfWork;
            _photoStorage = photoStorage;
        }

        public async Task<PatientResponse> CreateAsync(CreatePatientRequestDto dto, Guid createdById)
        {
            Patient patient = MapToEntity(dto, createdById);

            if (dto.Photo != null)
            {
                await using var stream = dto.Photo.OpenReadStream();
                patient.PhotoStorageKey = await _photoStorage.SaveAsync(stream, dto.Photo.Length);
            }

            await _unitOfWork.Repository<Patient>().AddAsync(patient);
            await _unitOfWork.SaveChangesAsync();

            return new PatientResponse(
                patient.Id, patient.FullName, patient.DateOfBirth, patient.Gender,
                patient.PhoneNumber, patient.Email, patient.Address, patient.PhotoStorageKey);
        }

        public async Task<PagedResponse<PatientResponseDto>> GetAllAsync(int pageNumber, int pageSize)
        {
            var patients=await _unitOfWork.Repository<Patient>().GetPagedAsync(pageNumber,pageSize, PatientSelector());
            return new PagedResponse<PatientResponseDto>
            {
                Items = patients.Items,
                TotalCount=patients.TotalCount,
                Page = pageNumber,
                PageSize = pageSize
            };
        }

        public async Task<PatientResponseDto> GetByIdAsync(Guid id)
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
                Page = search.Page,
                PageSize = search.PageSize
            };
        }

        public async Task UpdateAsync(UpdatePatientDto update, Guid id)
        {
            var patient = await _unitOfWork.Repository<Patient>().GetByIdAsync(id);

            if (patient == null)
                throw new KeyNotFoundException("Patient not found");

            if (update.DateOfBirth > DateOnly.FromDateTime(DateTime.UtcNow))
                throw new ArgumentException("Date of birth cannot be in the future.");

            patient.FullName = update.FullName ?? patient.FullName;
            patient.DateOfBirth = update.DateOfBirth ?? patient.DateOfBirth;
            patient.Gender = update.Gender ?? patient.Gender;
            patient.Email = update.Email ?? patient.Email;
            patient.PhoneNumber = update.PhoneNumber ?? patient.PhoneNumber;
            patient.Address = update.Address ?? patient.Address;
            patient.UpdatedAtUtc = DateTime.UtcNow;

            await _unitOfWork.SaveChangesAsync();
        }

        public async Task DeleteAsync(Guid id)
        {
            var repository = _unitOfWork.Repository<Patient>();

            var patient = await repository.GetByIdAsync(id);

            if (patient == null)
                throw new KeyNotFoundException("Patient not found");

            repository.Delete(patient);

            await _unitOfWork.SaveChangesAsync();
        }

        public async Task<(Stream Content, string ContentType)> GetPhotoAsync(Guid id)
        {
            var patient = await GetByIdAsync(id);

            if (string.IsNullOrWhiteSpace(patient.PhotoStorageKey))
                throw new KeyNotFoundException("Patient photo not found.");

            return _photoStorage.OpenRead(patient.PhotoStorageKey)
                ?? throw new KeyNotFoundException("Patient photo not found.");
        }

        public async Task UpdatePhotoAsync(Guid id, Stream content, long length)
        {
            var patient = await _unitOfWork.Repository<Patient>().GetByIdAsync(id)
                ?? throw new KeyNotFoundException("Patient not found");

            patient.PhotoStorageKey = await _photoStorage.SaveAsync(content, length);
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

        public Task<int> Counter()
        {
            return _unitOfWork.Repository<Patient>().CountAsync();
        }
    }
}
