// src/api/axios.js
import axios from "axios";

const api = axios.create({
    baseURL: "http://localhost:8082/api",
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
        if (error.response?.status === 401 && !isAuthRoute) {
            localStorage.removeItem("token");
            window.location.href = "/login";
        }
        return Promise.reject(error);
    }
);

export default api;