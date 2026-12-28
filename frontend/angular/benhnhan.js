(function () {
    "use strict";
    angular.module("MedCare.Patient", ["MedCare.Shared"])
        .controller("PatientPortalController", ["$scope", "PortalBootstrap", function ($scope, portal) {
            $scope.portal = { loading: true, ready: false, error: "", services: [], specialties: [], permissions: [] };
            portal.load("Bệnh nhân").then(function (data) {
                angular.extend($scope.portal, data, { ready: true });
            }, function (error) {
                $scope.portal.error = error.message || "Không xác thực được tài khoản.";
            }).finally(function () {
                $scope.portal.loading = false;
            });
        }]);
})();
