using Microsoft.Extensions.Configuration;
using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
using System.Text;

namespace PhongKham.DAL.Helper
{
    public class DatabaseHelper : IDatabaseHelper
    {

        //Connection String
        public string StrConnection { get; set; }
        //Connection
        public SqlConnection? sqlConnection { get; set; }
        //NpgsqlTransaction 
        public SqlTransaction? sqlTransaction { get; set; }

        public DatabaseHelper(IConfiguration configuration)
        {
            // Có thể ghi đè bằng ConnectionStrings__DefaultConnection khi chạy máy khác.
            // Mặc định dùng SQL Server Express cài trên chính máy chạy API (localhost).
            StrConnection = configuration["ConnectionStrings:DefaultConnection"]
                ?? "Server=localhost\\SQLEXPRESS;Database=PhongKhamm;Trusted_Connection=True;TrustServerCertificate=True;ConnectRetryCount=3;ConnectRetryInterval=5;";
        }
        public void SetConnectionString(string connectionString)
        {
            StrConnection = connectionString;
        }
        public string OpenConnection()
        {
            try
            {
                if (sqlConnection == null)
                    sqlConnection = new SqlConnection(StrConnection);

                if (sqlConnection.State != ConnectionState.Open)
                    sqlConnection.Open();

                return "";
            }
            catch (Exception exception)
            {
                return exception.Message;
            }
        }
        public string OpenConnectionAndBeginTransaction()
        {
            try
            {
                if (sqlConnection == null)
                    sqlConnection = new SqlConnection(StrConnection);

                if (sqlConnection.State != ConnectionState.Open)
                    sqlConnection.Open();

                sqlTransaction = sqlConnection.BeginTransaction();

                return "";
            }
            catch (Exception exception)
            {
                if (sqlConnection != null)
                    sqlConnection.Dispose();

                if (sqlTransaction != null)
                    sqlTransaction.Dispose();

                return exception.Message;
            }
        }
        public string CloseConnectionAndEndTransaction(bool isRollbackTransaction)
        {
            try
            {
                if (sqlTransaction != null)
                {
                    if (isRollbackTransaction)
                        sqlTransaction.Rollback();
                    else sqlTransaction.Commit();
                }

                if (sqlConnection != null && sqlConnection.State != ConnectionState.Closed)
                    sqlConnection.Close();
                return "";
            }
            catch (Exception exception)
            {
                return exception.Message;
            }
        }
        public string CloseConnection()
        {
            try
            {
                if (sqlConnection != null && sqlConnection.State != ConnectionState.Closed)
                    sqlConnection.Close();
                return "";
            }
            catch (Exception exception)
            {
                return exception.Message;
            }
        }

        #region Execute StoreProcedure
        public string ExecuteSProcedure(string sprocedureName, params object?[] paramObjects)
        {
            string result = "";
            SqlConnection connection = new SqlConnection(StrConnection);
            try
            {
                SqlCommand cmd = new SqlCommand { CommandType = CommandType.StoredProcedure, CommandText = sprocedureName };
                connection.Open();
                cmd.Connection = connection;
                int parameterInput = (paramObjects.Length) / 2;
                int j = 0;
                for (int i = 0; i < parameterInput; i++)
                {
                    string paramName = Convert.ToString(paramObjects[j++]) ?? string.Empty;
                    object? value = paramObjects[j++];
                    if (paramName.ToLower().Contains("json"))
                    {
                        cmd.Parameters.Add(new SqlParameter()
                        {
                            ParameterName = paramName,
                            Value = value ?? DBNull.Value,
                            SqlDbType = SqlDbType.NVarChar
                        });
                    }
                    else
                    {
                        cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                    }
                }
                cmd.ExecuteNonQuery();
                cmd.Dispose();
            }
            catch (Exception exception)
            {
                result = exception.ToString();
            }
            finally
            {
                connection.Close();
            }
            return result;
        }

        public string ExecuteSProcedureWithTransaction(string sprocedureName, params object?[] paramObjects)
        {
            string result = "";
            using (SqlConnection connection = new SqlConnection(StrConnection))
            {
                connection.Open();
                using (SqlTransaction transaction = connection.BeginTransaction())
                {
                    try
                    {
                        SqlCommand cmd = connection.CreateCommand();
                        cmd.CommandType = CommandType.StoredProcedure;
                        cmd.CommandText = sprocedureName;
                        cmd.Transaction = transaction;
                        cmd.Connection = connection;
                        int parameterInput = (paramObjects.Length) / 2;
                        int j = 0;
                        for (int i = 0; i < parameterInput; i++)
                        {
                            string paramName = Convert.ToString(paramObjects[j++]) ?? string.Empty;
                            object? value = paramObjects[j++];
                            //DbType type = ConvertSystemType2DbType(value);
                            if (paramName.ToLower().Contains("json"))
                            {
                                cmd.Parameters.Add(new SqlParameter()
                                {
                                    ParameterName = paramName,
                                    Value = value ?? DBNull.Value,
                                    SqlDbType = SqlDbType.NVarChar
                                });
                            }
                            else
                            {
                                cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                            }
                        }
                        cmd.ExecuteNonQuery();
                        cmd.Dispose();
                        transaction.Commit();
                    }
                    catch (Exception exception)
                    {
                        result = exception.ToString();
                        try
                        {
                            transaction.Rollback();
                        }
                        catch (Exception) { }
                    }
                    finally
                    {
                        connection.Close();
                    }
                }
            }
            return result;
        }
        public List<string> ExecuteScalarSProcedure(List<StoreParameterInfo> storeParameterInfos)
        {
            var msgErrors = new List<string>();
            List<object> result = new List<object>();
            using (SqlConnection connection = new SqlConnection(StrConnection))
            {
                connection.Open();

                using (SqlCommand cmd = new SqlCommand { CommandType = CommandType.StoredProcedure, Connection = connection })
                {

                    for (int p = 0; p < storeParameterInfos.Count; p++)
                    {
                        try
                        {
                            cmd.CommandText = storeParameterInfos[p].StoreProcedureName;
                            int parameterInput = storeParameterInfos[p].StoreProcedureParams == null ? 0 : (storeParameterInfos[p].StoreProcedureParams.Count) / 2;
                            int j = 0;

                            if (cmd.Parameters != null && cmd.Parameters.Count > 0)
                                cmd.Parameters.Clear();

                            for (int i = 0; i < parameterInput; i++)
                            {
                                string paramName = Convert.ToString(storeParameterInfos[p].StoreProcedureParams![j++]) ?? string.Empty;
                                object? value = storeParameterInfos[p].StoreProcedureParams![j++];
                                if (paramName.ToLower().Contains("json"))
                                {
                                    cmd.Parameters!.Add(new SqlParameter()
                                    {
                                        ParameterName = paramName,
                                        Value = value ?? DBNull.Value,
                                        SqlDbType = SqlDbType.NVarChar
                                    });
                                }
                                else
                                {
                                    cmd.Parameters!.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                                }
                            }

                            cmd.ExecuteNonQuery();
                        }
                        catch (Exception exception)
                        {
                            msgErrors.Add(exception.StackTrace ?? exception.Message);
                        }
                    }
                }
            }
            return msgErrors;
        }
        public List<string> ExecuteSProcedureWithTransaction(List<StoreParameterInfo> storeParameterInfos)
        {
            var msgErrors = new List<string>();
            bool isSuccess = true;
            List<object> result = new List<object>();
            using (SqlConnection connection = new SqlConnection(StrConnection))
            {
                connection.Open();
                using (SqlTransaction transaction = connection.BeginTransaction())
                {
                    using (SqlCommand cmd = connection.CreateCommand())
                    {
                        cmd.CommandType = CommandType.StoredProcedure;
                        cmd.Transaction = transaction;
                        cmd.Connection = connection;

                        for (int p = 0; p < storeParameterInfos.Count; p++)
                        {
                            try
                            {
                                cmd.CommandText = storeParameterInfos[p].StoreProcedureName;
                                int parameterInput = storeParameterInfos[p].StoreProcedureParams == null ? 0 : (storeParameterInfos[p].StoreProcedureParams.Count) / 2;
                                int j = 0;

                                if (cmd.Parameters != null && cmd.Parameters.Count > 0)
                                    cmd.Parameters.Clear();

                                for (int i = 0; i < parameterInput; i++)
                                {
                                    string paramName = Convert.ToString(storeParameterInfos[p].StoreProcedureParams![j++]) ?? string.Empty;
                                    object? value = storeParameterInfos[p].StoreProcedureParams![j++];
                                    if (paramName.ToLower().Contains("json"))
                                    {
                                        cmd.Parameters!.Add(new SqlParameter()
                                        {
                                            ParameterName = paramName,
                                            Value = value ?? DBNull.Value,
                                            SqlDbType = SqlDbType.NVarChar
                                        });
                                    }
                                    else
                                    {
                                        cmd.Parameters!.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                                    }
                                }

                                cmd.ExecuteNonQuery();
                            }
                            catch (Exception exception)
                            {
                                isSuccess = false;
                                msgErrors.Add(exception.StackTrace ?? exception.Message);
                            }
                        }
                    }
                    if (isSuccess)
                        transaction.Commit();
                    else
                    {
                        try
                        {
                            transaction.Rollback();
                        }
                        catch (Exception) { }
                    }
                }
            }
            return msgErrors;
        }
        public object? ExecuteScalarSProcedure(out string msgError, string sprocedureName, params object?[] paramObjects)
        {
            msgError = "";
            object? result = null;
            SqlConnection connection = new SqlConnection(StrConnection);

            try
            {
                SqlCommand cmd = new SqlCommand { CommandType = CommandType.StoredProcedure, CommandText = sprocedureName };
                connection.Open();
                cmd.Connection = connection;
                int parameterInput = (paramObjects.Length) / 2;
                int j = 0;
                for (int i = 0; i < parameterInput; i++)
                {
                    string paramName = Convert.ToString(paramObjects[j++]) ?? string.Empty;
                    object? value = paramObjects[j++];
                    if (paramName.ToLower().Contains("jsonb"))
                    {
                        cmd.Parameters.Add(new SqlParameter()
                        {
                            ParameterName = paramName,
                            Value = value ?? DBNull.Value,
                            SqlDbType = SqlDbType.NVarChar
                        });
                    }
                    else if (paramName.ToLower().Contains("json"))
                    {
                        cmd.Parameters.Add(new SqlParameter()
                        {
                            ParameterName = paramName,
                            Value = value ?? DBNull.Value,
                            SqlDbType = SqlDbType.NVarChar
                        });
                    }
                    else
                    {
                        cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                    }
                }

                result = cmd.ExecuteScalar();
                cmd.Dispose();
            }
            catch (Exception exception)
            {
                result = null;
                msgError = exception.ToString();
            }
            finally
            {
                connection.Close();
            }
            return result;
        }
        public List<object> ExecuteScalarSProcedure(out List<string> msgErrors, List<StoreParameterInfo> storeParameterInfos)
        {
            msgErrors = new List<string>();
            List<object> result = new List<object>();
            using (SqlConnection connection = new SqlConnection(StrConnection))
            {
                connection.Open();

                using (SqlCommand cmd = new SqlCommand { CommandType = CommandType.StoredProcedure, Connection = connection })
                {

                    for (int p = 0; p < storeParameterInfos.Count; p++)
                    {
                        try
                        {
                            cmd.CommandText = storeParameterInfos[p].StoreProcedureName;
                            int parameterInput = storeParameterInfos[p].StoreProcedureParams == null ? 0 : (storeParameterInfos[p].StoreProcedureParams.Count) / 2;
                            int j = 0;

                            if (cmd.Parameters != null && cmd.Parameters.Count > 0)
                                cmd.Parameters.Clear();

                            for (int i = 0; i < parameterInput; i++)
                            {
                                string paramName = Convert.ToString(storeParameterInfos[p].StoreProcedureParams![j++]) ?? string.Empty;
                                object? value = storeParameterInfos[p].StoreProcedureParams![j++];
                                if (paramName.ToLower().Contains("json"))
                                {
                                    cmd.Parameters!.Add(new SqlParameter()
                                    {
                                        ParameterName = paramName,
                                        Value = value ?? DBNull.Value,
                                        SqlDbType = SqlDbType.NVarChar
                                    });
                                }
                                else
                                {
                                    cmd.Parameters!.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                                }
                            }

                            var rresult = cmd.ExecuteScalar();
                            result.Add(rresult);
                        }
                        catch (Exception exception)
                        {
                            result.Add(null!);
                            msgErrors.Add(exception.StackTrace ?? exception.Message);
                        }
                    }
                }
            }
            return result;
        }
        public List<object> ExecuteScalarSProcedureWithTransaction(out List<string> msgErrors, List<StoreParameterInfo> storeParameterInfos)
        {
            msgErrors = new List<string>();
            bool isSuccess = true;
            List<object> result = new List<object>();
            using (SqlConnection connection = new SqlConnection(StrConnection))
            {
                connection.Open();
                using (SqlTransaction transaction = connection.BeginTransaction())
                {
                    using (SqlCommand cmd = connection.CreateCommand())
                    {
                        cmd.CommandType = CommandType.StoredProcedure;
                        cmd.Transaction = transaction;
                        cmd.Connection = connection;

                        for (int p = 0; p < storeParameterInfos.Count; p++)
                        {
                            try
                            {
                                cmd.CommandText = storeParameterInfos[p].StoreProcedureName;
                                int parameterInput = storeParameterInfos[p].StoreProcedureParams == null ? 0 : (storeParameterInfos[p].StoreProcedureParams.Count) / 2;
                                int j = 0;

                                if (cmd.Parameters != null && cmd.Parameters.Count > 0)
                                    cmd.Parameters.Clear();

                                for (int i = 0; i < parameterInput; i++)
                                {
                                    string paramName = Convert.ToString(storeParameterInfos[p].StoreProcedureParams![j++]) ?? string.Empty;
                                    object? value = storeParameterInfos[p].StoreProcedureParams![j++];
                                    if (paramName.ToLower().Contains("json"))
                                    {
                                        cmd.Parameters!.Add(new SqlParameter()
                                        {
                                            ParameterName = paramName,
                                            Value = value ?? DBNull.Value,
                                            SqlDbType = SqlDbType.NVarChar
                                        });
                                    }
                                    else
                                    {
                                        cmd.Parameters!.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                                    }
                                }

                                var rresult = cmd.ExecuteScalar();
                                result.Add(rresult);
                            }
                            catch (Exception exception)
                            {
                                isSuccess = false;
                                result.Add(null!);
                                msgErrors.Add(exception.StackTrace ?? exception.Message);
                            }
                        }
                    }
                    if (isSuccess)
                        transaction.Commit();
                    else
                    {
                        try
                        {
                            transaction.Rollback();
                        }
                        catch (Exception) { }
                    }
                }
            }
            return result;
        }
        public object? ExecuteScalarSProcedureWithTransaction(out string msgError, string sprocedureName, params object?[] paramObjects)
        {
            msgError = "";
            object? result = null;
            using (SqlConnection connection = new SqlConnection(StrConnection))
            {
                connection.Open();
                using (SqlTransaction transaction = connection.BeginTransaction())
                {
                    try
                    {
                        SqlCommand cmd = connection.CreateCommand();
                        cmd.CommandType = CommandType.StoredProcedure;
                        cmd.CommandText = sprocedureName;
                        cmd.Transaction = transaction;
                        cmd.Connection = connection;

                        int parameterInput = (paramObjects.Length) / 2;
                        int j = 0;
                        for (int i = 0; i < parameterInput; i++)
                        {
                            string paramName = Convert.ToString(paramObjects[j++]) ?? string.Empty;
                            object? value = paramObjects[j++];
                            if (paramName.ToLower().Contains("json"))
                            {
                                cmd.Parameters.Add(new SqlParameter()
                                {
                                    ParameterName = paramName,
                                    Value = value ?? DBNull.Value,
                                    SqlDbType = SqlDbType.NVarChar
                                });
                            }
                            else
                            {
                                cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                            }
                        }

                        result = cmd.ExecuteScalar();
                        cmd.Dispose();
                        transaction.Commit();
                    }
                    catch (Exception exception)
                    {

                        result = null;
                        msgError = exception.ToString();
                        try
                        {
                            transaction.Rollback();
                        }
                        catch (Exception) { }
                    }
                    finally
                    {
                        connection.Close();
                    }
                }
            }
            return result;
        }
        public DataTable ExecuteSProcedureReturnDataTable(out string msgError, string sprocedureName, params object?[] paramObjects)
        {
            var tb = new DataTable();
            try
            {
                using var connection = new SqlConnection(StrConnection);
                using var cmd = new SqlCommand(sprocedureName, connection)
                {
                    CommandType = CommandType.StoredProcedure
                };

                int parameterInput = (paramObjects.Length) / 2;

                int j = 0;
                for (int i = 0; i < parameterInput; i++)
                {
                    string paramName = (Convert.ToString(paramObjects[j++]) ?? string.Empty).Trim();
                    object? value = paramObjects[j++];
                    if (paramName.ToLower().Contains("json"))
                    {
                        cmd.Parameters.Add(new SqlParameter()
                        {
                            ParameterName = paramName,
                            Value = value ?? DBNull.Value,
                            SqlDbType = SqlDbType.NVarChar
                        });
                    }
                    else
                    {
                        cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                    }
                }

                using var ad = new SqlDataAdapter(cmd);
                ad.Fill(tb);
                msgError = "";
            }
            catch (Exception exception)
            {
                tb = null!;
                msgError = exception.ToString();
            }
            return tb;
        }
        public DataSet ExecuteSProcedureReturnDataset(out string msgError, string sprocedureName, params object?[] paramObjects)
        {
            var tb = new DataSet();
            try
            {
                using var connection = new SqlConnection(StrConnection);
                using var cmd = new SqlCommand(sprocedureName, connection)
                {
                    CommandType = CommandType.StoredProcedure
                };

                int parameterInput = (paramObjects.Length) / 2;

                int j = 0;
                for (int i = 0; i < parameterInput; i++)
                {
                    string paramName = Convert.ToString(paramObjects[j++]) ?? string.Empty;
                    object? value = paramObjects[j++];
                    if (paramName.ToLower().Contains("json"))
                    {
                        cmd.Parameters.Add(new SqlParameter()
                        {
                            ParameterName = paramName,
                            Value = value ?? DBNull.Value,
                            SqlDbType = SqlDbType.NVarChar
                        });
                    }
                    else
                    {
                        cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                    }
                }

                using var ad = new SqlDataAdapter(cmd);
                ad.Fill(tb);
                msgError = "";
            }
            catch (Exception exception)
            {
                tb = null!;
                msgError = exception.ToString();
            }

            return tb;
        }
        public string ExecuteSProcedure(SqlConnection npgsqlConnection, string sprocedureName, params object?[] paramObjects)
        {
            string result = "";
            // NpgsqlConnection connection = new NpgsqlConnection(strConnectionString);
            try
            {
                SqlCommand cmd = new SqlCommand { CommandType = CommandType.StoredProcedure, CommandText = sprocedureName };
                if (npgsqlConnection.State != ConnectionState.Open)
                {
                    return "CONNECTION_NOT_OPENING";
                }

                cmd.Connection = npgsqlConnection;
                int parameterInput = (paramObjects.Length) / 2;
                int j = 0;
                for (int i = 0; i < parameterInput; i++)
                {
                    string paramName = Convert.ToString(paramObjects[j++]) ?? string.Empty;
                    object? value = paramObjects[j++];
                    if (paramName.ToLower().Contains("json"))
                    {
                        cmd.Parameters.Add(new SqlParameter()
                        {
                            ParameterName = paramName,
                            Value = value ?? DBNull.Value,
                            SqlDbType = SqlDbType.NVarChar
                        });
                    }
                    else
                    {
                        cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                    }
                }
                cmd.ExecuteNonQuery();
                cmd.Dispose();
            }
            catch (Exception exception)
            {
                result = exception.ToString();
            }
            return result;
        }
        public List<Object> ReturnValuesFromExecuteSProcedure(out string msgError, string sprocedureName, int outputParamCountNumber, params object?[] paramObjects)
        {
            List<Object> result = new List<Object>();
            SqlConnection connection = new SqlConnection(StrConnection);
            try
            {
                SqlCommand cmd = new SqlCommand { CommandType = CommandType.StoredProcedure, CommandText = sprocedureName };
                connection.Open();
                cmd.Connection = connection;

                int numberOutput = outputParamCountNumber * 2;

                int parameterInput = (paramObjects.Length - numberOutput) / 2;

                int j = 0;
                for (int i = 0; i < parameterInput; i++)
                {
                    string paramName = Convert.ToString(paramObjects[j++]) ?? string.Empty;
                    object? value = paramObjects[j++];
                    if (paramName.ToLower().Contains("json"))
                    {
                        cmd.Parameters.Add(new SqlParameter()
                        {
                            ParameterName = paramName,
                            Value = value ?? DBNull.Value,
                            SqlDbType = SqlDbType.NVarChar
                        });
                    }
                    else
                    {
                        cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value));
                    }
                }

                for (int i = parameterInput * 2 - numberOutput; i < parameterInput * 2; i++)
                {
                    string paramName = Convert.ToString(paramObjects[j++]) ?? string.Empty;
                    object? value = paramObjects[j++];
                    cmd.Parameters.Add(new SqlParameter(paramName, value ?? DBNull.Value) { Direction = ParameterDirection.Output, Size = 1000, IsNullable = true });
                }

                cmd.ExecuteNonQuery();

                foreach (SqlParameter sqlParameter in cmd.Parameters)
                    if (sqlParameter.Direction == ParameterDirection.Output)
                        result.Add(sqlParameter.Value);

                cmd.Dispose();
                msgError = "";
            }
            catch (Exception exception)
            {
                msgError = exception.ToString();
            }
            finally
            {
                connection.Close();
            }
            return result;
        }
        #endregion
    }

}
