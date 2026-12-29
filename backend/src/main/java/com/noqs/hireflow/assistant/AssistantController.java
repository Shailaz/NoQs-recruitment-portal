package com.noqs.hireflow.assistant;

import com.noqs.hireflow.assistant.AssistantDtos.ChatRequest;
import com.noqs.hireflow.assistant.AssistantDtos.ChatResponse;
import com.noqs.hireflow.common.security.CurrentUser;
import com.noqs.hireflow.common.security.CurrentUserResolver;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Role-isolated AI chatbot endpoint. Identity and role are ALWAYS derived from the verified
 * JWT — never from client input.
 */
@RestController
@RequestMapping("/api/assistant")
public class AssistantController {

    private final CurrentUserResolver currentUserResolver;
    private final AssistantContextService contextService;
    private final GeminiAssistantClient assistantClient;

    public AssistantController(
            CurrentUserResolver currentUserResolver,
            AssistantContextService contextService,
            GeminiAssistantClient assistantClient) {
        this.currentUserResolver = currentUserResolver;
        this.contextService = contextService;
        this.assistantClient = assistantClient;
    }

    @GetMapping("/suggestions")
    public List<String> suggestions(Authentication authentication) {
        CurrentUser caller = currentUserResolver.resolve(authentication);
        return assistantClient.suggestionsFor(caller.role());
    }

    @PostMapping("/chat")
    public ChatResponse chat(Authentication authentication, @Valid @RequestBody ChatRequest request) {
        CurrentUser caller = currentUserResolver.resolve(authentication);
        Map<String, Object> scopedContext = contextService.buildScopedContext(caller);
        return assistantClient.reply(caller.role(), request.message(), request.history(), scopedContext);
    }
}
