package com.spring.backend.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class EmailService {

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${spring.mail.username:noreply@cbe.ma}")
    private String fromEmail;

    public void sendPartnerCredentials(String toEmail, String partnerName, String tempPassword, String companyName) {
        String subject = "Vos identifiants d'accès à la plateforme CBE (" + companyName + ")";
        String body = String.format(
                "Bonjour %s,\n\n" +
                "L'entreprise %s vous a créé un compte partenaire sur la plateforme CBE.\n\n" +
                "Vos identifiants de connexion :\n" +
                "- Identifiant / Email : %s\n" +
                "- Mot de passe temporaire : %s\n\n" +
                "Veuillez vous connecter à l'adresse suivante : http://localhost:5173/login\n" +
                "Il vous sera demandé de modifier votre mot de passe lors de votre première connexion.\n\n" +
                "Cordialement,\n" +
                "L'équipe %s",
                partnerName, companyName, toEmail, tempPassword, companyName
        );

        sendEmail(toEmail, subject, body);
    }

    public void sendManagerCredentials(String toEmail, String managerName, String tempPassword, String companyName) {
        String subject = "Vos identifiants Manager sur la plateforme CBE (" + companyName + ")";
        String body = String.format(
                "Bonjour %s,\n\n" +
                "Vous avez été ajouté en tant que collaborateur / Manager pour l'entreprise %s sur la plateforme CBE.\n\n" +
                "Vos identifiants de connexion :\n" +
                "- Identifiant / Email : %s\n" +
                "- Mot de passe temporaire : %s\n\n" +
                "Veuillez vous connecter à l'adresse suivante : http://localhost:5173/login\n" +
                "Il vous sera demandé de modifier votre mot de passe lors de votre première connexion.\n\n" +
                "Cordialement,\n" +
                "L'équipe %s",
                managerName, companyName, toEmail, tempPassword, companyName
        );

        sendEmail(toEmail, subject, body);
    }

    private void sendEmail(String toEmail, String subject, String body) {
        if (mailSender == null) {
            log.info("[MOCK MAIL] Simulation envoi email à {} : \n{}", toEmail, body);
            return;
        }

        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject(subject);
            message.setText(body);
            mailSender.send(message);
            log.info("Email d'identifiants envoyé avec succès à {}", toEmail);
        } catch (Exception e) {
            log.warn("Impossible d'envoyer l'email réel à {} (serveur SMTP non configuré ou indisponible). Message loggé localement. Erreur : {}", toEmail, e.getMessage());
        }
    }
}
