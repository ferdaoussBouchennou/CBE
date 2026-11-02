package com.spring.backend.service;

import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
@Slf4j
public class EmailService {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username:}")
    private String smtpUsername;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    public void sendClientCredentials(String toEmail, String clientName, String tempPassword, String companyName) {
        sendAccountCredentials(toEmail, clientName, tempPassword, companyName, "client");
    }

    public void sendPartnerCredentials(String toEmail, String partnerName, String tempPassword, String companyName) {
        sendAccountCredentials(toEmail, partnerName, tempPassword, companyName, "partenaire");
    }

    public void sendManagerCredentials(String toEmail, String managerName, String tempPassword, String companyName) {
        sendAccountCredentials(toEmail, managerName, tempPassword, companyName, "manager");
    }

    private void sendAccountCredentials(String toEmail, String personName, String tempPassword, String companyName, String roleLabel) {
        String subject = "Vos identifiants " + roleLabel + " sur la plateforme CBE (" + companyName + ")";
        String body = String.format(
                "Bonjour %s,\n\n" +
                "L'entreprise %s vous a créé un compte %s sur la plateforme CBE.\n\n" +
                "Vos identifiants de connexion :\n" +
                "- Identifiant / Email : %s\n" +
                "- Mot de passe temporaire : %s\n\n" +
                "Veuillez vous connecter à l'adresse suivante : http://localhost:5173/login\n" +
                "Il vous sera demandé de modifier votre mot de passe lors de votre première connexion.\n\n" +
                "Cordialement,\n" +
                "L'équipe %s",
                personName, companyName, roleLabel, toEmail, tempPassword, companyName
        );
        sendEmail(toEmail, subject, body);
    }

    private void sendEmail(String toEmail, String subject, String body) {
        if (!StringUtils.hasText(smtpUsername)) {
            throw new IllegalStateException(
                    "SMTP non configuré. Définissez MAIL_USERNAME et MAIL_PASSWORD (mot de passe d'application Gmail) avant d'envoyer un e-mail."
            );
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(smtpUsername);
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(body, false);
            mailSender.send(message);
            log.info("Email SMTP envoyé à {}", toEmail);
        } catch (Exception e) {
            log.error("Échec d'envoi SMTP vers {} : {}", toEmail, e.getMessage());
            throw new IllegalStateException("Impossible d'envoyer l'e-mail via SMTP : " + e.getMessage(), e);
        }
    }
}
