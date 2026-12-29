package com.noqs.hireflow.resume;

import com.noqs.hireflow.common.exception.ApiException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Locale;
import java.util.UUID;
import org.apache.tika.Tika;
import org.apache.tika.io.TikaInputStream;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** Private resume storage. Files get random names and are only served through authorised endpoints. */
@Component
public class ResumeStorage {

    private static final long MAX_BYTES = 5L * 1024 * 1024;
    private static final String PDF = "application/pdf";
    private static final String DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    public record StoredResume(String storageKey, String fileName, String mimeType, int sizeBytes, byte[] content) {
    }

    private final Tika tika = new Tika();

    /** Validates size, extension and actual content before writing anything. */
    public StoredResume store(MultipartFile file) {
        if (file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "Resume file is empty");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new ApiException(HttpStatus.CONTENT_TOO_LARGE, "FILE_TOO_LARGE", "Resume must be 5 MB or smaller");
        }
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String name = original.substring(Math.max(original.lastIndexOf('/'), original.lastIndexOf('\\')) + 1);
        String lower = name.toLowerCase(Locale.ROOT);
        String expected = lower.endsWith(".pdf") ? PDF : lower.endsWith(".docx") ? DOCX : null;
        try {
            byte[] bytes = file.getBytes();
            if (expected == null || !expected.equals(tika.detect(TikaInputStream.get(bytes), name))) {
                throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_TYPE",
                        "Resume must be a PDF or DOCX file");
            }
            String key = UUID.randomUUID() + (expected.equals(PDF) ? ".pdf" : ".docx");
            return new StoredResume(key, name, expected, bytes.length, bytes);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not store resume", e);
        }
    }
}
