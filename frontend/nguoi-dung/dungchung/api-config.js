(() => {
    const configuredGatewayBase = document
        .querySelector('meta[name="medcare-api-base"]')
        ?.content;
    const defaultGatewayBase = `${window.location.protocol}//${window.location.hostname}:5000/Yuna`;
    window.MEDCARE_API_BASE = (configuredGatewayBase || defaultGatewayBase).replace(/\/$/, "");
})();
