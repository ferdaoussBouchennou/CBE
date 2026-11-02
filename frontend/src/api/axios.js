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
    (response) => response,
    (error) => {
        const url = error.config?.url || "";
        const isAuthRoute = url.includes("/auth/");
        const status = error.response?.status;
        const errMsg = String(error.response?.data?.error || error.response?.data?.message || "");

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
        return Promise.reject(error);
    }
);

export default api;
