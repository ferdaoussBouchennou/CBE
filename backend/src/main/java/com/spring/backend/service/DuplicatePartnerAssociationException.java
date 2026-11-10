package com.spring.backend.service;

public class DuplicatePartnerAssociationException extends IllegalArgumentException {
    public DuplicatePartnerAssociationException(String message) { super(message); }
}
