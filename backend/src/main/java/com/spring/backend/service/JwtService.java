package com.spring.backend.service;

import com.spring.backend.entity.Utilisateur;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class JwtService {

    @Value("${jwt.secret:cbe_secret_key_super_secure_key_2026_enterprise_business_exchange}")
    private String secretKey;

    @Value("${jwt.expiration-hours:24}")
    private long expirationHours;

    public String generateToken(Utilisateur user) {
        try {
            String headerJson = "{\"alg\":\"HS256\",\"typ\":\"JWT\"}";

            Instant now = Instant.now();
            Instant exp = now.plusSeconds(expirationHours * 3600);

            Long entId = user.getEntreprise() != null ? user.getEntreprise().getId() : null;
            String entNom = user.getEntreprise() != null ? escapeJson(user.getEntreprise().getNom()) : "";

            StringBuilder payload = new StringBuilder();
            payload.append("{");
            payload.append("\"sub\":\"").append(user.getId()).append("\",");
            payload.append("\"email\":\"").append(escapeJson(user.getEmail())).append("\",");
            payload.append("\"nom\":\"").append(escapeJson(user.getNom())).append("\",");
            payload.append("\"prenom\":\"").append(escapeJson(user.getPrenom())).append("\",");
            payload.append("\"role\":\"").append(escapeJson(user.getRole())).append("\",");
            payload.append("\"profil\":\"").append(user.getProfil() != null ? escapeJson(user.getProfil()) : "").append("\",");
            payload.append("\"sv\":").append(user.getSessionVersion() == null ? 0 : user.getSessionVersion()).append(",");
            if (entId != null) {
                payload.append("\"entrepriseId\":").append(entId).append(",");
                payload.append("\"nomEntreprise\":\"").append(entNom).append("\",");
            }
            payload.append("\"iat\":").append(now.getEpochSecond()).append(",");
            payload.append("\"exp\":").append(exp.getEpochSecond());
            payload.append("}");

            String encodedHeader = base64UrlEncode(headerJson.getBytes(StandardCharsets.UTF_8));
            String encodedPayload = base64UrlEncode(payload.toString().getBytes(StandardCharsets.UTF_8));

            String content = encodedHeader + "." + encodedPayload;
            String signature = sign(content, secretKey);

            return content + "." + signature;
        } catch (Exception e) {
            throw new RuntimeException("Erreur lors de la génération du token JWT", e);
        }
    }

    public boolean validateToken(String token) {
        try {
            if (token == null) return false;
            if (token.startsWith("Bearer ")) {
                token = token.substring(7).trim();
            }
            String[] parts = token.split("\\.");
            if (parts.length != 3) {
                return false;
            }
            String content = parts[0] + "." + parts[1];
            String expectedSig = sign(content, secretKey);
            if (!MessageDigest.isEqual(expectedSig.getBytes(StandardCharsets.UTF_8), parts[2].getBytes(StandardCharsets.UTF_8))) {
                return false;
            }

            String payloadJson = new String(base64UrlDecode(parts[1]), StandardCharsets.UTF_8);
            Pattern expPattern = Pattern.compile("\"exp\":\\s*(\\d+)");
            Matcher matcher = expPattern.matcher(payloadJson);
            if (matcher.find()) {
                long exp = Long.parseLong(matcher.group(1));
                if (Instant.now().getEpochSecond() > exp) {
                    return false;
                }
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public String extractEmail(String token) {
        return extractClaim(token, "\"email\":\\s*\"([^\"]+)\"");
    }

    public Long extractUserId(String token) {
        String sub = extractClaim(token, "\"sub\":\\s*\"([^\"]+)\"");
        return sub != null ? Long.parseLong(sub) : null;
    }

    public String extractRole(String token) {
        return extractClaim(token, "\"role\":\\s*\"([^\"]+)\"");
    }

    public String extractProfil(String token) {
        return extractClaim(token, "\"profil\":\\s*\"([^\"]*)\"");
    }

    public Long extractEntrepriseId(String token) {
        String ent = extractClaim(token, "\"entrepriseId\":\\s*(\\d+)");
        return ent != null ? Long.parseLong(ent) : null;
    }

    public Long extractSessionVersion(String token) {
        String version = extractClaim(token, "\"sv\":\\s*(\\d+)");
        return version != null ? Long.parseLong(version) : 0L;
    }

    public String cleanToken(String token) {
        if (token != null && token.startsWith("Bearer ")) {
            return token.substring(7);
        }
        return token;
    }

    private String extractClaim(String token, String regex) {
        try {
            token = cleanToken(token);
            if (token == null) return null;
            if (token.startsWith("Bearer ")) {
                token = token.substring(7).trim();
            }
            String[] parts = token.split("\\.");
            if (parts.length != 3) return null;
            String payloadJson = new String(base64UrlDecode(parts[1]), StandardCharsets.UTF_8);
            Pattern pattern = Pattern.compile(regex);
            Matcher matcher = pattern.matcher(payloadJson);
            if (matcher.find()) {
                return matcher.group(1);
            }
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    private String sign(String data, String key) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        SecretKeySpec secretKeySpec = new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        mac.init(secretKeySpec);
        byte[] hmac = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        return base64UrlEncode(hmac);
    }

    private String base64UrlEncode(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private byte[] base64UrlDecode(String str) {
        return Base64.getUrlDecoder().decode(str);
    }

    private String escapeJson(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
