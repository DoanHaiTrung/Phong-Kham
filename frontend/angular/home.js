(() => {
    "use strict";

    // Shared home/session API: account and permission data is needed by every
    // authenticated page before its role-specific navigation is rendered.
    angular.module("MedCareHome", ["MedCareCore"]).factory("HomeApi", ["ApiClient", function (api) {
        let sessionPromise = null;
        function currentSession(refresh = false) {
            if (refresh || !sessionPromise) {
                sessionPromise = api.request("/account/me").then((session) => session, (error) => {
                    sessionPromise = null;
                    throw error;
                });
            }
            return sessionPromise;
        }
        return {
            request: (path, options) => api.request(path, options),
            currentSession,
            profile: () => api.request("/account/profile"),
            permissions: (refresh = false) => currentSession(refresh).then((session) => session?.permissions || []),
            canView: (session, feature) => {
                const permission = (session?.permissions || []).find((item) => item.feature === feature);
                return Boolean(session?.role === "Admin" || permission?.canView);
            }
        };
    }]);
})();
