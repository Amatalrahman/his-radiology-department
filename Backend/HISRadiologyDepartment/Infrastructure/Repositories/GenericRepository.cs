using AppCore.Common;
using AppCore.Interfaces.IRepositories;
using Domain.Specifications;
using Infrastructure.Persistence;
using Infrastructure.Specifications;
using Microsoft.EntityFrameworkCore;
using System.Linq.Expressions;

namespace Infrastructure.Repositories
{
    public class GenericRepository<T> : IGenericRepository<T> where T : class
    {
        private readonly ApplicationDbContext _context;
        private readonly DbSet<T> _dbSet;



        public GenericRepository(ApplicationDbContext context)
        {
            _context = context;
            _dbSet = context.Set<T>();
        }



        //CRUD
        public async Task<T?> GetByIdAsync(Guid id)
        {
            return await _dbSet.FindAsync(id);
        }

        public async Task AddAsync(T entity)
        {
            await _dbSet.AddAsync(entity);
        }

        public void Update(T entity)
        {
            _dbSet.Update(entity);
        }

        public void Delete(T entity)
        {
            _dbSet.Remove(entity);
        }

        public void DeleteRange(IEnumerable<T> entities)
        {
            _dbSet.RemoveRange(entities);
        }

        public async Task<T?> FirstOrDefaultAsync(Expression<Func<T, bool>> predicate)
        {
            return await _dbSet.FirstOrDefaultAsync(predicate);
        }

        public async Task<IReadOnlyList<T>> GetAllAsync()
        {
            return await _dbSet
                .AsNoTracking()
                .ToListAsync();
        }



        //Pagination
        public async Task<PagedResult<T>> GetPagedAsync(
             int pageNumber,
             int pageSize,
             Expression<Func<T, bool>>? criteria = null)
        {
            ValidatePagination(pageNumber, pageSize);
            var query = ApplyCriteria(criteria);

            var totalCount = await query.CountAsync();

            var items = await ApplyPagination(query, pageNumber, pageSize)
                .ToListAsync();

            return new PagedResult<T>
            {
                Items = items,
                TotalCount = totalCount
            };
        }


        public async Task<PagedResult<TResult>> GetPagedAsync<TResult>(
                int pageNumber,
                int pageSize,
                Expression<Func<T, TResult>> selector,
                Expression<Func<T, bool>>? criteria = null)
        {

            ValidatePagination(pageNumber, pageSize);
            var query = ApplyCriteria(criteria);

            var totalCount = await query.CountAsync();

            var items = await ApplyPagination(query, pageNumber, pageSize)
                .Select(selector)
                .ToListAsync();

            return new PagedResult<TResult>
            {
                Items = items,
                TotalCount = totalCount
            };
        }


       
     
        //Specifications
      
        public async Task<IReadOnlyList<T>> ListAsync(
            ISpecification<T> specification)
        {
            var query = SpecificationEvaluator.GetQuery(
                _dbSet.AsNoTracking(),
                specification);

            return await query.ToListAsync();
        }

        public async Task<IReadOnlyList<TResult>> ListAsync<TResult>(ISpecification<T> spec, Expression<Func<T, TResult>> selector)
        {
            var query = SpecificationEvaluator.GetQuery(
                  _dbSet.AsNoTracking(),
                  spec);

            return await query
                .Select(selector)
                .ToListAsync();
        }

        public async Task<int> CountAsync(
            ISpecification<T> specification)
        {
            var query = SpecificationEvaluator.GetQuery(
                _dbSet.AsNoTracking(),
                specification,
                applyPaging: false);

            return await query.CountAsync();
        }


        public async Task<T?> GetEntityWithSpecAsync(
            ISpecification<T> specification)
        {
            var query = SpecificationEvaluator.GetQuery(
                _dbSet.AsQueryable(),
                specification,
                applyPaging: false);

            return await query.FirstOrDefaultAsync();
        }


        public async Task<TResult?> GetProjectedEntityWithSpecAsync<TResult>(
            ISpecification<T> specification,
            Expression<Func<T, TResult>> selector)
        {
            var query = SpecificationEvaluator.GetQuery(
                _dbSet.AsNoTracking(),
                specification,
                applyPaging: false);

            return await query
                .Select(selector)
                .FirstOrDefaultAsync();
        }

      



        //Count/Any
        public async Task<int> CountAsync(Expression<Func<T, bool>>? criteria = null)
        {
            var query = _dbSet.AsNoTracking();
            if (criteria != null)
                query = query.Where(criteria);
            return await query.CountAsync();
        }
        public async Task<bool> AnyAsync(Expression<Func<T, bool>> predicate)
        {
            return await _dbSet.AnyAsync(predicate);
        }





        //Helper Method


        private void ValidatePagination(int pageNumber, int pageSize)
        {
            if (pageNumber < 1)
                throw new ArgumentOutOfRangeException(nameof(pageNumber));

            if (pageSize < 1 || pageSize > 100)
                throw new ArgumentOutOfRangeException(nameof(pageSize));

            if (((long)pageNumber - 1) * pageSize > int.MaxValue)
                throw new ArgumentOutOfRangeException(nameof(pageNumber));
        }

        private IQueryable<T> ApplyCriteria(
                Expression<Func<T, bool>>? criteria)
        {
            IQueryable<T> query = _dbSet.AsNoTracking();

            if (criteria != null)
                query = query.Where(criteria);

            return query;
        }

        private IQueryable<T> ApplyPagination(
            IQueryable<T> query,
            int pageNumber,
            int pageSize)
        {
            ValidatePagination(pageNumber, pageSize);

            var entityType = _context.Model.FindEntityType(typeof(T));
            var primaryKey = entityType?.FindPrimaryKey();

            if (primaryKey == null || primaryKey.Properties.Count != 1)
                throw new InvalidOperationException(
                    $"{typeof(T).Name} must have a single primary key.");

            var keyName = primaryKey.Properties[0].Name;

            return query
                .OrderBy(x => EF.Property<object>(x, keyName))
                .Skip((pageNumber - 1) * pageSize)
                .Take(pageSize);
        }

        public IQueryable<T> QuerySync()
        {
            return _dbSet.AsNoTracking();
        }
    }
}
