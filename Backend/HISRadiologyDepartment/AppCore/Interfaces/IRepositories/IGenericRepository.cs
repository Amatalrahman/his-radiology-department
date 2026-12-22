using System.Linq.Expressions;
using AppCore.Common;
using Domain.Specifications;

namespace AppCore.Interfaces.IRepositories;

public interface IGenericRepository<T> where T : class
{
    // CRUD
    Task AddAsync(T entity);

    void Update(T entity);

    void Delete(T entity);

    void DeleteRange(IEnumerable<T> entities);
    Task<T?> GetByIdAsync(Guid id);

    Task<T?> FirstOrDefaultAsync(Expression<Func<T, bool>> predicate);

    Task<IReadOnlyList<T>> GetAllAsync();

    // Pagination
    Task<PagedResult<T>> GetPagedAsync(
        int pageNumber,
        int pageSize,
        Expression<Func<T, bool>>? criteria = null);

    Task<PagedResult<TResult>> GetPagedAsync<TResult>(
        int pageNumber,
        int pageSize,
        Expression<Func<T, TResult>> selector,
        Expression<Func<T, bool>>? criteria = null);


    IQueryable<T> QuerySync();

    //Specifications 

    Task<IReadOnlyList<T>> ListAsync(ISpecification<T> specification);

    Task<IReadOnlyList<TResult>> ListAsync<TResult>(
        ISpecification<T> specification,
        Expression<Func<T, TResult>> selector);

    Task<T?> GetEntityWithSpecAsync(ISpecification<T> specification);

    Task<TResult?> GetProjectedEntityWithSpecAsync<TResult>(
        ISpecification<T> specification,
        Expression<Func<T, TResult>> selector);

    Task<int> CountAsync(ISpecification<T> specification);


    // Count / Exists
    Task<bool> AnyAsync(Expression<Func<T, bool>> predicate);

    Task<int> CountAsync(Expression<Func<T, bool>>? criteria = null);

    
}