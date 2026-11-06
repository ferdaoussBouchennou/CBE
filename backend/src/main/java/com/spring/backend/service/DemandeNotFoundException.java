package com.spring.backend.service;

public class DemandeNotFoundException extends RuntimeException {
    public DemandeNotFoundException(String message) {
        super(message);
    }
}
