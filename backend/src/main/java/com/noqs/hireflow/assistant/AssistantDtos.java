package com.noqs.hireflow.assistant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class AssistantDtos {

    private AssistantDtos() {
    }

    public record ChatMessage(
            String role,
            String content) {
    }

    public record ChatRequest(
            @NotBlank(message = "Message must not be empty")
            @Size(max = 1000, message = "Message must be at most 1000 characters")
            String message,
            List<ChatMessage> history) {
    }

    public record ChatResponse(
            String reply,
            String role,
            String source,
            boolean guarded,
            List<String> suggestions) {
    }
}
