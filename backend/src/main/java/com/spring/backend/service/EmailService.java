package com.spring.backend.service;

import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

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

    public void sendMeetingReminder(String toEmail, String participantName, String meetingTitle,
                                    String projectName, LocalDateTime start, String meetingType,
                                    String videoLink, String venue, String timeZone, String meetingUrl) {
        String formattedStart = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM yyyy 'à' HH:mm", java.util.Locale.FRENCH));
        String access = "PRESENTIEL".equalsIgnoreCase(meetingType)
                ? "<p><strong>Lieu :</strong> " + html(venue) + "</p>"
                : "<p><strong>Visioconférence :</strong> <a href=\"" + html(videoLink) + "\">Rejoindre la réunion</a></p>";
        String body = "<p>Bonjour " + html(participantName) + ",</p>"
                + "<p>Rappel : la réunion <strong>" + html(meetingTitle) + "</strong> du projet <strong>" + html(projectName)
                + "</strong> commence le " + html(formattedStart) + ".</p>"
                + "<p>Fuseau horaire : " + html(timeZone) + "</p>"
                + "<p>Format : " + ("PRESENTIEL".equalsIgnoreCase(meetingType) ? "Présentiel" : "En ligne") + "</p>"
                + access + "<p><a href=\"" + html(meetingUrl)
                + "\" style=\"display:inline-block;padding:10px 16px;background:#0284c7;color:#fff;text-decoration:none;border-radius:6px\">Ouvrir dans CBE</a></p>";
        sendHtmlEmail(toEmail, "Rappel de réunion : " + meetingTitle, body);
    }

    private String html(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&#39;");
    }

    private void sendHtmlEmail(String toEmail, String subject, String body) {
        if (!StringUtils.hasText(smtpUsername)) {
            throw new IllegalStateException("SMTP non configuré.");
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(smtpUsername);
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(body, true);
            mailSender.send(message);
            log.info("Email rappel réunion envoyé à {}", toEmail);
        } catch (Exception e) {
            log.error("Échec d'envoi du rappel email à {} : {}", toEmail, e.getMessage());
            throw new IllegalStateException("Échec d'envoi du rappel email", e);
        }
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
