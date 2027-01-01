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

        private readonly string _connectionString;

        public DatabaseHelper(IConfiguration configuration)
        {
            // Có thể ghi đè bằng ConnectionStrings__DefaultConnection khi chạy máy khác.
            // Mặc định dùng SQL Server Express cài trên chính máy chạy API (localhost).
            _connectionString = configuration["ConnectionStrings:DefaultConnection"]
                ?? "Server=localhost\\SQLEXPRESS;Database=PhongKhamm;Trusted_Connection=True;TrustServerCertificate=True;ConnectRetryCount=3;ConnectRetryInterval=5;";
        }
        #region Execute StoreProcedure
        public string ExecuteSProcedure(string sprocedureName, params object?[] paramObjects)
        {
            string result = "";
            SqlConnection connection = new SqlConnection(_connectionString);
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
            using (SqlConnection connection = new SqlConnection(_connectionString))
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
        public object? ExecuteScalarSProcedure(out string msgError, string sprocedureName, params object?[] paramObjects)
        {
            msgError = "";
            object? result = null;
            SqlConnection connection = new SqlConnection(_connectionString);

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
        public DataTable ExecuteSProcedureReturnDataTable(out string msgError, string sprocedureName, params object?[] paramObjects)
        {
            var tb = new DataTable();
            try
            {
                using var connection = new SqlConnection(_connectionString);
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
                using var connection = new SqlConnection(_connectionString);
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
        #endregion
    }

}
