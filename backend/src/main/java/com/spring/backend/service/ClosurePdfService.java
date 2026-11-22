package com.spring.backend.service;

import org.springframework.stereotype.Service;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.Charset;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;

/** Builds a small, dependency-free, multi-page PDF in Windows-1252 (French accents included). */
@Service
public class ClosurePdfService {
    private static final Charset PDF_CHARSET = Charset.forName("windows-1252");
    private static final int MAX_LINE = 92;
    private static final float TOP = 790;
    private static final float BOTTOM = 52;
    private static final float LINE_HEIGHT = 15;

    public byte[] generate(Map<String, Object> dossier) {
        List<Line> lines = new ArrayList<>();
        lines.add(new Line("DOSSIER DE CLÔTURE DU PROJET", true, 20));
        lines.add(new Line(value(dossier, "projectName", "Projet"), true, 15));
        lines.add(new Line("Référence : " + value(dossier, "projectCode", "—") + "    |    Statut : Clôturé", false, 10));
        lines.add(new Line("Document partagé avec les parties autorisées du projet.", false, 10));
        lines.add(new Line("Clôturé le : " + formatDate(value(dossier, "closedAt", value(dossier, "createdAt", "—")))
                + "    |    Par : " + value(dossier, "closedBy", "—"), false, 10));
        lines.add(Line.spacer());

        section(lines, "1. Fiche projet");
        lines.add(new Line("Entreprise : " + value(dossier, "companyName", "—"), false, 10));
        lines.add(new Line("Client : " + value(dossier, "clientName", "—"), false, 10));
        lines.add(new Line("Managers : " + value(dossier, "managerNames", "—"), false, 10));
        lines.add(new Line("Partenaire(s) : " + value(dossier, "partnerNames", "Aucun"), false, 10));
        lines.add(new Line("Période : " + value(dossier, "dateDebut", "—") + " au " + value(dossier, "dateFin", "—"), false, 10));
        addWrapped(lines, "Description : " + value(dossier, "description", "Aucune description renseignée."), false, 10);

        Map<?, ?> checklist = map(dossier.get("checklist"));
        section(lines, "2. Bilan de clôture");
        lines.add(new Line("Livrables acceptés : " + value(checklist, "acceptedDeliverables", "0") + "/" + value(checklist, "totalDeliverables", "0"), false, 10));
        lines.add(new Line("Tâches terminées : " + value(checklist, "completedTasks", "0") + "/" + value(checklist, "totalTasks", "0"), false, 10));
        lines.add(new Line("Décisions en attente : " + value(checklist, "pendingDecisions", "0"), false, 10));
        lines.add(new Line("Documents transmis : " + value(checklist, "transmittedDocuments", "0"), false, 10));

        section(lines, "3. Livrables et réceptions");
        List<?> deliverables = list(dossier.get("deliverables"));
        if (deliverables.isEmpty()) lines.add(new Line("Aucun livrable formel n'a été enregistré.", false, 10));
        for (Object entry : deliverables) {
            Map<?, ?> item = map(entry);
            lines.add(new Line("• " + value(item, "titre", "Livrable") + " — " + labelStatus(value(item, "statut", ""))
                    + " (" + volet(item) + ")", true, 10));
            addWrapped(lines, "  Description : " + value(item, "description", "—"), false, 9);
            for (Object versionEntry : list(item.get("versions"))) {
                Map<?, ?> version = map(versionEntry);
                lines.add(new Line("  Version " + value(version, "numero", "?") + " — " + value(version, "nomFichier", "Fichier")
                        + " — " + labelStatus(value(version, "statut", "")) + " — déposée par "
                        + value(version, "soumisPar", "—") + " le " + formatDate(value(version, "createdAt", "—")), false, 9));
                addWrapped(lines, "  Commentaire de remise : " + value(version, "commentaireSoumission", "—"), false, 9);
                addWrapped(lines, "  Réponse : " + value(version, "commentaireReponse", "—")
                        + (version.get("reponduPar") == null ? "" : " — " + version.get("reponduPar")), false, 9);
            }
        }

        section(lines, "4. Tâches");
        List<?> tasks = list(dossier.get("tasks"));
        if (tasks.isEmpty()) lines.add(new Line("Aucune tâche enregistrée.", false, 10));
        for (Object entry : tasks) {
            Map<?, ?> task = map(entry);
            lines.add(new Line("• " + value(task, "titre", "Tâche") + " — " + labelStatus(value(task, "statut", ""))
                    + " (" + volet(task) + ") — échéance : " + value(task, "dateEcheance", "—"), false, 10));
            addWrapped(lines, "  Responsable : " + value(task, "responsable", "—")
                    + (task.get("description") == null ? "" : " — " + task.get("description")), false, 9);
        }

        section(lines, "5. Décisions de workflow");
        List<?> decisions = list(dossier.get("decisions"));
        if (decisions.isEmpty()) lines.add(new Line("Aucune décision de workflow enregistrée.", false, 10));
        for (Object entry : decisions) {
            Map<?, ?> decision = map(entry);
            lines.add(new Line("• " + value(decision, "etape", "Étape") + " — "
                    + labelStatus(value(decision, "statut", "")) + " — " + value(decision, "action", "—")
                    + " (" + volet(decision) + ")", false, 10));
            addWrapped(lines, "  Décidé par " + value(decision, "decidePar", "—") + " le "
                    + formatDate(value(decision, "date", "—")) + " — " + value(decision, "commentaire", "—"), false, 9);
        }

        section(lines, "6. Documents transmis");
        List<?> documents = list(dossier.get("documents"));
        if (documents.isEmpty()) lines.add(new Line("Aucun document projet supplémentaire enregistré.", false, 10));
        for (Object entry : documents) {
            Map<?, ?> document = map(entry);
            lines.add(new Line("• " + value(document, "name", "Document") + " — "
                    + formatDate(value(document, "uploadedAt", "—")) + " (" + volet(document) + ")", false, 9));
        }
        lines.add(Line.spacer());
        addWrapped(lines, "Ce document récapitule l'état du projet au moment de sa clôture. Les fichiers référencés restent accessibles dans l'espace Documents du projet, selon les permissions de chaque partie.", false, 9);
        return renderPdf(paginate(lines));
    }

    private void section(List<Line> lines, String text) { lines.add(Line.spacer()); lines.add(new Line(text, true, 13)); }
    private void addWrapped(List<Line> lines, String text, boolean bold, int size) {
        if (text == null || text.isBlank()) return;
        StringBuilder current = new StringBuilder();
        for (String word : text.replace('\n', ' ').split("\\s+")) {
            if (!current.isEmpty() && current.length() + word.length() + 1 > MAX_LINE) {
                lines.add(new Line(current.toString(), bold, size)); current.setLength(0);
            }
            if (!current.isEmpty()) current.append(' ');
            current.append(word);
        }
        if (!current.isEmpty()) lines.add(new Line(current.toString(), bold, size));
    }
    private List<List<Line>> paginate(List<Line> lines) {
        List<List<Line>> pages = new ArrayList<>(); List<Line> page = new ArrayList<>(); float y = TOP;
        for (Line line : lines) {
            float height = line.gap ? 10 : Math.max(LINE_HEIGHT, line.size + 5);
            if (y - height < BOTTOM) { pages.add(page); page = new ArrayList<>(); y = TOP; }
            page.add(line); y -= height;
        }
        if (!page.isEmpty() || pages.isEmpty()) pages.add(page);
        return pages;
    }
    private byte[] renderPdf(List<List<Line>> pages) {
        try {
            List<byte[]> objects = new ArrayList<>();
            objects.add(ascii("<< /Type /Catalog /Pages 2 0 R >>"));
            int pageCount = pages.size(); StringBuilder kids = new StringBuilder();
            for (int i = 0; i < pageCount; i++) kids.append(5 + i * 2).append(" 0 R ");
            objects.add(ascii("<< /Type /Pages /Kids [" + kids + "] /Count " + pageCount + " >>"));
            objects.add(ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
            objects.add(ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
            for (int i = 0; i < pageCount; i++) {
                StringBuilder stream = new StringBuilder(); float y = TOP;
                for (Line line : pages.get(i)) {
                    float height = line.gap ? 10 : Math.max(LINE_HEIGHT, line.size + 5);
                    if (!line.gap) {
                        stream.append("BT /").append(line.bold ? "F2" : "F1").append(' ').append(line.size)
                                .append(" Tf 50 ").append(y).append(" Td (").append(escape(line.text)).append(") Tj ET\n");
                    }
                    y -= height;
                }
                stream.append("BT /F1 8 Tf 50 28 Td (Dossier de clôture — page ").append(i + 1).append(" / ").append(pageCount).append(") Tj ET\n");
                byte[] content = stream.toString().getBytes(PDF_CHARSET);
                int pageId = 5 + i * 2; int streamId = pageId + 1;
                objects.add(ascii("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + streamId + " 0 R >>"));
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                body.write(ascii("<< /Length " + content.length + " >>\nstream\n")); body.write(content); body.write(ascii("endstream"));
                objects.add(body.toByteArray());
            }
            ByteArrayOutputStream pdf = new ByteArrayOutputStream(); pdf.write(ascii("%PDF-1.4\n"));
            List<Integer> offsets = new ArrayList<>();
            for (int i = 0; i < objects.size(); i++) {
                offsets.add(pdf.size()); pdf.write(ascii((i + 1) + " 0 obj\n")); pdf.write(objects.get(i)); pdf.write(ascii("\nendobj\n"));
            }
            int xref = pdf.size(); pdf.write(ascii("xref\n0 " + (objects.size() + 1) + "\n0000000000 65535 f \n"));
            for (Integer offset : offsets) pdf.write(ascii(String.format(Locale.ROOT, "%010d 00000 n \n", offset)));
            pdf.write(ascii("trailer\n<< /Size " + (objects.size() + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF"));
            return pdf.toByteArray();
        } catch (IOException e) { throw new IllegalStateException("Impossible de créer le PDF de clôture.", e); }
    }
    private byte[] ascii(String value) { return value.getBytes(PDF_CHARSET); }
    private String escape(String value) { return value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)").replace("\r", " ").replace("\n", " "); }
    private String value(Map<?, ?> map, String key, Object fallback) { Object value = map == null ? null : map.get(key); return value == null || String.valueOf(value).isBlank() ? String.valueOf(fallback) : String.valueOf(value); }
    private Map<?, ?> map(Object value) { return value instanceof Map<?, ?> result ? result : Collections.emptyMap(); }
    private List<?> list(Object value) { return value instanceof List<?> result ? result : List.of(); }
    private String volet(Map<?, ?> item) { return value(item, "voletLabel", value(item, "voletType", "Projet")); }
    private String labelStatus(String value) { return switch (value.toUpperCase(Locale.ROOT)) { case "ACCEPTE", "ACCEPTEE", "VALIDEE", "TERMINEE" -> "Accepté / terminé"; case "CORRECTION_REQUISE" -> "Correction demandée"; case "EN_ATTENTE" -> "En attente"; case "ANNULEE" -> "Annulée"; case "ARCHIVE" -> "Clôturé"; default -> value.isBlank() ? "—" : value.replace('_', ' ').toLowerCase(Locale.FRENCH); }; }
    private String formatDate(String value) {
        if (value == null || value.isBlank() || "—".equals(value)) return "—";
        try { return LocalDateTime.parse(value.replace(' ', 'T')).format(DateTimeFormatter.ofPattern("dd/MM/yyyy 'à' HH:mm", Locale.FRENCH)); }
        catch (DateTimeParseException ignored) {
            try { return LocalDate.parse(value).format(DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.FRENCH)); }
            catch (DateTimeParseException alsoIgnored) { return value.replace('T', ' '); }
        }
    }
    private record Line(String text, boolean bold, int size, boolean gap) {
        private Line(String text, boolean bold, int size) { this(text, bold, size, false); }
        private static Line spacer() { return new Line("", false, 0, true); }
    }
}
