package com.spring.backend.service;

public class TaskFilesLockedException extends IllegalStateException {
    public TaskFilesLockedException(String message) { super(message); }
}
