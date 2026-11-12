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

    @Value("${spring.mail.password:}")
    private String smtpPassword;

    @Value("${spring.mail.host:}")
    private String smtpHost;

    @Value("${spring.mail.port:0}")
    private int smtpPort;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    public void sendAccountActionLink(String toEmail, String personName, String companyName, String inviterName,
                                      String roleLabel, String link, long expiryHours, boolean invitation) {
        long days = Math.max(1, (long) Math.ceil(expiryHours / 24.0));
        String subject = invitation ? companyName + " vous invite à rejoindre CBE" : "Réinitialisez votre mot de passe CBE";
        String title = invitation ? "Vous êtes invité à rejoindre CBE" : "Réinitialisation de votre mot de passe";
        String intro = invitation
                ? "<p>" + html(inviterName) + " vous invite à rejoindre l’espace de <strong>" + html(companyName)
                    + "</strong> en tant que " + html(roleLabel) + ".</p>"
                : "<p>Une demande de réinitialisation du mot de passe de votre compte CBE a été reçue.</p>";
        String expiry = invitation ? "Ce lien est valable " + days + " jour(s)."
                : "Ce lien est valable " + expiryHours + " heure(s).";
        String body = "<div style=\"font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#0f172a\">"
                + "<h2>" + title + "</h2><p>Bonjour " + html(personName) + ",</p>" + intro
                + "<p><a href=\"" + html(link) + "\" style=\"display:inline-block;padding:14px 22px;background:#0284c7;color:#fff;text-decoration:none;border-radius:7px;font-weight:bold\">"
                + (invitation ? "Accepter l’invitation" : "Choisir un nouveau mot de passe") + "</a></p>"
                + "<p>" + expiry + "</p><p>Si vous pensez avoir reçu cet email par erreur, vous pouvez l’ignorer.</p>"
                + "<p>Cordialement,<br/>L’équipe " + html(companyName) + "</p></div>";
        sendHtmlEmail(toEmail, subject, body);
    }

    public void sendMeetingReminder(String toEmail, String participantName, String meetingTitle,
                                    String projectName, LocalDateTime start, String meetingType,
                                    String videoLink, String venue, String timeZone, String meetingUrl, String mapUrl) {
        String formattedStart = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM yyyy 'à' HH:mm", java.util.Locale.FRENCH));
        String access = "PRESENTIEL".equalsIgnoreCase(meetingType)
                ? "<p><strong>Lieu :</strong> " + html(venue) + "</p>" + mapLink(mapUrl, "Voir sur la carte / Itinéraire")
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

    public void sendMeetingInvitation(String toEmail, String participantName, String meetingTitle,
                                      String projectName, LocalDateTime start, String meetingType,
                                      String videoLink, String venue, String timeZone, String meetingUrl,
                                      String mapUrl) {
        String formattedStart = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM yyyy 'à' HH:mm", java.util.Locale.FRENCH));
        boolean inPerson = "PRESENTIEL".equalsIgnoreCase(meetingType);
        String access = inPerson
                ? "<p><strong>Lieu :</strong> " + html(venue) + "</p>" + mapLink(mapUrl, "Voir sur la carte / Itinéraire")
                : "<p><strong>Visioconférence :</strong> <a href=\"" + html(videoLink) + "\">Rejoindre la réunion</a></p>";
        String body = "<div style=\"font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#0f172a\">"
                + "<h2>Invitation à une réunion</h2><p>Bonjour " + html(participantName) + ",</p>"
                + "<p>Vous êtes invité(e) à la réunion <strong>" + html(meetingTitle) + "</strong> du projet <strong>"
                + html(projectName) + "</strong>.</p><p><strong>Date :</strong> " + html(formattedStart)
                + " (" + html(timeZone) + ")</p><p><strong>Format :</strong> " + (inPerson ? "Présentiel" : "En ligne")
                + "</p>" + access + "<p><a href=\"" + html(meetingUrl)
                + "\">Ouvrir la réunion dans CBE</a></p></div>";
        sendHtmlEmail(toEmail, "Invitation à la réunion : " + meetingTitle, body);
    }

    public void sendMeetingLocationUpdate(String toEmail, String participantName, String meetingTitle,
                                          String projectName, LocalDateTime start, String venue,
                                          String timeZone, String meetingUrl, String mapUrl) {
        String formattedStart = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM yyyy 'à' HH:mm", java.util.Locale.FRENCH));
        String body = "<div style=\"font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#0f172a\">"
                + "<h2>Lieu de réunion mis à jour</h2><p>Bonjour " + html(participantName) + ",</p>"
                + "<p>Le lieu de la réunion <strong>" + html(meetingTitle) + "</strong> du projet <strong>"
                + html(projectName) + "</strong> a été modifié.</p><p><strong>Date :</strong> " + html(formattedStart)
                + " (" + html(timeZone) + ")</p><p><strong>Nouveau lieu :</strong> " + html(venue) + "</p>"
                + mapLink(mapUrl, "Voir sur la carte / Itinéraire") + "<p><a href=\"" + html(meetingUrl)
                + "\">Ouvrir la réunion dans CBE</a></p></div>";
        sendHtmlEmail(toEmail, "Nouveau lieu : " + meetingTitle, body);
    }

    private String mapLink(String mapUrl, String label) {
        return mapUrl == null || mapUrl.isBlank() ? "" : "<p><a href=\"" + html(mapUrl) + "\">" + html(label) + "</a></p>";
    }

    private String html(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&#39;");
    }

    private void sendHtmlEmail(String toEmail, String subject, String body) {
        if (!StringUtils.hasText(smtpUsername) || !StringUtils.hasText(smtpPassword)) {
            log.error("Envoi email impossible : configuration SMTP incomplète (identifiants absents).");
            throw new IllegalStateException("Configuration SMTP incomplète.");
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(smtpUsername);
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(body, true);
            mailSender.send(message);
            log.info("Email envoyé avec succès à {}.", toEmail);
        } catch (Exception e) {
            log.error("Échec d'envoi SMTP via {}:{} (type d'erreur : {}).", smtpHost, smtpPort,
                    e.getClass().getSimpleName(), e);
            throw new IllegalStateException("Échec d'envoi de l'email", e);
        }
    }

}
