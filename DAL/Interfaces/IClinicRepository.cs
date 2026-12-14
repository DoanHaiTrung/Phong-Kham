using PhongKham.Model;
using System;
using System.Collections.Generic;

namespace PhongKham.DAL;

public interface IClinicRepository
{
    List<ClinicAppointmentModel> GetAppointments(string? patientId = null, DateTime? from = null, DateTime? to = null, string? doctor = null);
    ClinicAppointmentModel? GetAppointment(string id);
    ClinicPagedResponse<ClinicPatientModel> GetPatients(int page, int pageSize);
    ClinicPatientModel? GetPatient(string id);
    List<ClinicPatientHistoryModel> GetPatientHistory(string patientId);
    List<ClinicClinicalTestModel> GetClinicalTests(string patientId, string? encounterId = null);
    bool CreateClinicalTest(CreateClinicClinicalTestRequest request, string doctor);
    List<ClinicDrugModel> GetDrugs();
    long CountDrugs();
    ClinicDrugModel? GetDrug(string id);
    List<ClinicEncounterModel> GetEncounters(string? keyword = null, string? status = null, string? patientId = null, string? doctor = null);
    ClinicEncounterModel? GetEncounter(string id);
    List<ClinicPrescriptionModel> GetPrescriptions(string? patientId = null);
    ClinicPagedResponse<ClinicPrescriptionModel> GetPrescriptionsPage(
        int page, int pageSize, string? keyword = null, string? status = null,
        DateTime? from = null, DateTime? to = null, decimal? minTotal = null, decimal? maxTotal = null,
        string? doctor = null, string? sortBy = null, string? sortDirection = null);
    long CountPrescriptions(string? doctor = null);
    ClinicPrescriptionModel? GetPrescription(string id);
    bool CreatePrescription(CreateClinicPrescriptionRequest request);
    bool UpdatePrescription(string id, CreateClinicPrescriptionRequest request);
    bool DeletePrescription(string id);
    string SettlePrescription(string id, string paymentMethod, string pharmacist);
    List<ClinicInvoiceModel> GetInvoices(string? patientId = null, string? keyword = null, string? status = null, DateTime? from = null, DateTime? to = null);
    ClinicPagedResponse<ClinicInvoiceModel> GetInvoicesPage(int page, int pageSize, string? keyword = null, string? status = null, DateTime? from = null, DateTime? to = null);
    ClinicInvoiceModel? GetInvoice(string id);
    string CreateInvoice(CreateClinicInvoiceRequest request);
    bool PayInvoice(string id, string paymentMethod);
    bool DispensePrescription(string id, string pharmacist);
    bool AccountExists(string identity);
    ClinicAuthenticatedAccount? GetAccountForAuthentication(string username);
    ClinicUserProfileModel? GetUserProfile(string accountId);
    bool UpdateUserAvatar(string accountId, string avatarDataUrl);
    bool UpdatePasswordHash(string accountId, string passwordHash);
    bool RegisterPatient(ClinicPatientRegistrationRequest request, string passwordHash);
    bool QueuePasswordReset(string email, string tokenHash, string token, DateTime expiresAt, string resetUrl);
    bool ResetPassword(string tokenHash, string passwordHash);
    List<ClinicEmailNotificationModel> GetPendingNotifications();
    bool MarkNotificationSent(long id, bool sent);
    bool DispatchDueReminders();
    List<ClinicAccountModel> GetPermissionAccounts();
    bool SetAccountActive(string accountId, bool isActive, string changedBy);
    List<ClinicPermissionModel> GetPermissions(string accountId);
    List<ClinicAuditLogModel> GetAuditLogs(string? keyword = null, string? action = null, DateTime? from = null, DateTime? to = null);
    List<ClinicDoctorRevenueModel> GetDoctorRevenue(DateTime from, DateTime to);
    List<ClinicDailyReportModel> GetDailyReport(DateTime? from, DateTime? to);
    List<ClinicAnalysisReportModel> GetAnalysisReport(string type, DateTime from, DateTime to);
    List<ClinicInvoiceModel> GetPaidInvoicesByPaymentDate(DateTime from, DateTime to);
    bool WriteAuditLog(string actor, string action, string objectName, string? recordCode);
    bool UpdatePermission(string accountId, UpdateClinicPermissionRequest request);
    bool CreatePatient(SaveClinicPatientRequest request);
    bool ImportPatients(IReadOnlyList<SaveClinicPatientRequest> patients);
    bool UpdatePatient(string id, SaveClinicPatientRequest request);
    bool DeletePatient(string id);
    bool CreateDrug(SaveClinicDrugRequest request);
    bool UpdateDrug(string id, SaveClinicDrugRequest request);
    bool DeleteDrug(string id);
    bool MoveDrugStock(CreateClinicStockMovementRequest request, string changedBy);
    bool CreateAppointment(SaveClinicAppointmentRequest request);
    bool UpdateAppointment(string id, SaveClinicAppointmentRequest request);
    bool DeleteAppointment(string id);
    bool ConfirmAppointment(string id, string doctor);
    bool RejectAppointment(string id, string doctor, string? reason);
    bool CreateEncounter(SaveClinicEncounterRequest request);
    bool UpdateEncounter(string id, SaveClinicEncounterRequest request);
    bool DeleteEncounter(string id);
}
