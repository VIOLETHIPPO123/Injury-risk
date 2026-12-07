package com.sidelined.backend.exception;

public class InvalidThresholdException extends RuntimeException {
    public InvalidThresholdException(int days) {
        super("days must be at least 1, not " + days);
    }
}
