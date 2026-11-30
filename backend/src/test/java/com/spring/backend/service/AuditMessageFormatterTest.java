package com.spring.backend.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AuditMessageFormatterTest {
    private final AuditMessageFormatter formatter = new AuditMessageFormatter();

    @Test void descriptionsRemainReadableForLegacyAndSystemActions() {
        String task = formatter.format("TACHE_STATUT", "Nadia", "A_FAIRE vers TERMINEE", "Site web");
        String system = formatter.format("REUNION_CLOTUREE_AUTO", null, null, "Site web");
        for (String description : new String[]{task, system}) {
            assertFalse(description.contains("{"));
            assertFalse(description.matches(".*\\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\\b.*"));
            assertFalse(description.contains("null"));
        }
        assertTrue(task.contains("À faire") && task.contains("Terminée"));
        assertTrue(system.startsWith("Système"));
    }

    @Test void jsonDetailsAreNotRenderedAsTechnicalText() {
        assertNull(formatter.readableDetail("{\"before\":\"A_FAIRE\"}"));
    }

    @Test void assignmentAuditUsesBusinessLanguageAndHidesIdentifierLists() {
        String description = formatter.format("PROJET_INTERVENANTS_MODIFIES", "Oumaima", "Managers=[5]; partenaires=[3]", "Projet mm");
        assertEquals("Oumaima a mis à jour les responsables et partenaires (projet « Projet mm »).", description);
        assertFalse(description.contains("Managers="));
        assertFalse(description.contains("[5]"));
    }
}
