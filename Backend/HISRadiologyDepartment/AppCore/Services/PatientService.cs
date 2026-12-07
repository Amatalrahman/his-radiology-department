using AppCore.DTOs.RequestDto.Patient;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Patient;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Specifications;
using Domain.Patients;
using System;
using System.Collections.Generic;
using System.Linq.Expressions;
using System.Text;

namespace AppCore.Services
{
    public class PatientService:IPatientService
    {
        private readonly IUnitOfWork _unitOfWork;

        public PatientService(IUnitOfWork unitOfWork)
        {
            _unitOfWork = unitOfWork;
        }

        public async Task CreateAsync(RegisterPatientDto dto,Guid createdById)
        {

            Patient patient = MapToEntity(dto, createdById);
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
        private Patient MapToEntity(RegisterPatientDto dto, Guid createdByUserId)
        {
            return new Patient
            {
                FullName = dto.FullName,
                DateOfBirth = dto.DateOfBirth,
                Gender = dto.Gender,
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
    }
}
