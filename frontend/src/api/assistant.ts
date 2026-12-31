import { api } from './client';

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantResponse {
  reply: string;
  role: string;
  source: 'GEMINI' | 'FALLBACK' | 'GUARDRAIL';
  guarded: boolean;
  suggestions: string[];
}

export function askAssistant(
  message: string,
  history: AssistantMessage[],
  token: string,
): Promise<AssistantResponse> {
  return api<AssistantResponse>(
    '/assistant/chat',
    {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    },
    token,
  );
}

export function getAssistantSuggestions(token: string): Promise<string[]> {
  return api<string[]>('/assistant/suggestions', {}, token);
}
