async function patientApi(path, options = {}) {
    if (!window.MedCareAngular) throw new Error("Angular Gateway service chưa được khởi tạo.");
    return window.MedCareAngular.service("PatientApi").request(path, options);
}
