package com.spring.backend.config;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleBadRequest(IllegalArgumentException exception) {
        return error(HttpStatus.BAD_REQUEST, exception);
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> handleConflict(IllegalStateException exception) {
        return error(HttpStatus.CONFLICT, exception);
    }

    @ExceptionHandler(SecurityException.class)
    public ResponseEntity<Map<String, String>> handleForbidden(SecurityException exception) {
        return error(HttpStatus.FORBIDDEN, exception);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> handleDataConflict(DataIntegrityViolationException exception) {
        String details = exception.getMostSpecificCause() == null ? "" : exception.getMostSpecificCause().getMessage();
        if (details != null && details.toLowerCase().contains("uq_workflow_active_volet")) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "message", "Un workflow actif existe déjà pour ce volet. Actualisez les données puis réessayez.",
                    "error", "Un workflow actif existe déjà pour ce volet. Actualisez les données puis réessayez."));
        }
        return error(HttpStatus.CONFLICT, new IllegalStateException("La base a refusé cette modification à cause d’une contrainte d’intégrité."));
    }

    private ResponseEntity<Map<String, String>> error(HttpStatus status, RuntimeException exception) {
        String message = exception.getMessage() == null || exception.getMessage().isBlank()
                ? "La requête ne peut pas être traitée."
                : exception.getMessage();
        return ResponseEntity.status(status).body(Map.of("message", message, "error", message));
    }
}
