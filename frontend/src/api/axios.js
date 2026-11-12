// src/api/axios.js
import axios from "axios";

const api = axios.create({
    baseURL: "http://localhost:8083/api",
});

// Ajoute automatiquement le JWT à chaque requête
api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Si le token est expiré ou invalide, retour à la connexion
// On exclut les routes d'auth pour ne pas boucler
api.interceptors.response.use(
    (response) => { if(/\/projects(?:\/|$)|\/reunions(?:\/|$)|\/notifications(?:\/|$)/.test(String(response.config?.url||'')))window.dispatchEvent(new CustomEvent('cbe:network-restored')); return response; },
    (error) => {
        const url = error.config?.url || "";
        const isAuthRoute = url.includes("/auth/");
        const status = error.response?.status;
        const errMsg = String(error.response?.data?.error || error.response?.data?.message || "");

        // Les erreurs techniques (SQL, Java, traces, noms de classes) ne sont
        // jamais destinées à l'interface. Les erreurs métier 4xx restent utiles.
        const looksTechnical = /(?:\bSQL\w*\b|Hibernate|SQLException|Exception|Error:|stack trace|constraint|column|table|org\.springframework|com\.spring|cannot.*(?:null|insert|update)|failed to|could not execute|SQLState|JDBC|DataIntegrityViolation|Duplicate entry|foreign key|CommunicationsException|Connection refused|Unknown column|at com\.)/i.test(errMsg);
        const hasGenericServerMessage = /^(?:internal server error|server error|erreur interne du serveur|erreur serveur\.?|une erreur est survenue\.?|erreur inattendue\.?)$/i.test(errMsg.trim());
        if (error.response && (looksTechnical || (status >= 500 && (!errMsg.trim() || hasGenericServerMessage)))) {
            const friendlyMessage = status >= 500
                ? "Une erreur technique est survenue. Réessayez. Si le problème persiste, contactez l’administrateur."
                : "Cette action n’a pas pu être effectuée. Vérifiez les informations puis réessayez.";
            if (error.response.data && typeof error.response.data === 'object') {
                error.response.data.error = friendlyMessage;
                error.response.data.message = friendlyMessage;
            } else {
                error.response.data = { error: friendlyMessage, message: friendlyMessage };
            }
            error.message = friendlyMessage;
        }

        // Si non authentifié (401) ou 403 lié à un token expiré/manquant/invalide
        const isAuthFailure =
            status === 401 ||
            (status === 403 && (
                !localStorage.getItem("token") ||
                errMsg.toLowerCase().includes("authentifi") ||
                errMsg.toLowerCase().includes("token") ||
                errMsg.toLowerCase().includes("access denied") ||
                errMsg.toLowerCase().includes("forbidden")
            ));

        if (isAuthFailure && !isAuthRoute) {
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            window.location.href = "/login";
        }
        const config=error.config;
        const isConnectionFailure=!error.response&&(error.code==='ERR_NETWORK'||error.code==='ECONNREFUSED'||String(error.message||'').toLowerCase().includes('network'));
        if (isConnectionFailure) {
            error.message = "Le serveur est momentanément indisponible. Vérifiez votre connexion puis réessayez.";
        }
        const path=String(config?.url||'');
        const shouldRetry=isConnectionFailure&&(/\/projects(?:\/|$)|\/reunions(?:\/|$)|\/notifications(?:\/|$)/.test(path));
        if(shouldRetry){
            window.dispatchEvent(new CustomEvent('cbe:network-lost'));
            config.__retryCount=config.__retryCount||0;
            if(config.__retryCount<3){const attempt=config.__retryCount++;const delay=[1500,4000,8000][attempt];return new Promise(resolve=>setTimeout(resolve,delay)).then(()=>api.request(config));}
        }
        return Promise.reject(error);
    }
);

export default api;
