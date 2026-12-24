(() => {
    const scriptUrl = document.currentScript?.src;
    window.MEDCARE_FRONTEND_ROOT = scriptUrl
        ? new URL("../", scriptUrl).href
        : new URL(".", window.location.href).href;
    const configuredGatewayBase = document
        .querySelector('meta[name="medcare-api-base"]')
        ?.content;
    const gatewayProtocol = window.location.protocol === "https:" ? "https:" : "http:";
    const gatewayHost = window.location.hostname || "localhost";
    const defaultGatewayBase = `${gatewayProtocol}//${gatewayHost}:5000/Yuna`;
    try {
        const gatewayBase = new URL(configuredGatewayBase || defaultGatewayBase, window.location.href);
        gatewayBase.pathname = gatewayBase.pathname.replace(/\/+$/, "");
        window.MEDCARE_API_BASE = gatewayBase.toString().replace(/\/$/, "");
    } catch {
        window.MEDCARE_API_BASE = defaultGatewayBase.replace(/\/$/, "");
    }
})();
