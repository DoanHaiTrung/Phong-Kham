using System.Data;

namespace PhongKham.DAL.Helper
{
    public interface IDatabaseHelper
    {
        string ExecuteSProcedure(string sprocedureName, params object?[] paramObjects);
        string ExecuteSProcedureWithTransaction(string sprocedureName, params object?[] paramObjects);
        object? ExecuteScalarSProcedure(out string msgError, string sprocedureName, params object?[] paramObjects);
        DataTable ExecuteSProcedureReturnDataTable(out string msgError, string sprocedureName, params object?[] paramObjects);
        DataSet ExecuteSProcedureReturnDataset(out string msgError, string sprocedureName, params object?[] paramObjects);
    }
}
