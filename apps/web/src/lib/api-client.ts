/**
 * API client for calling the FastAPI backend from Next.js
 */

import type {
  Conversation,
  ConversationCreate,
  ConversationUpdate,
  ConversationAnalysis,
  AnalysisResult,
  ArgumentSuggestion,
  ArgumentComponent,
  FinalDocumentResponse,
} from './types';

export type { Conversation, ConversationCreate, ConversationUpdate, ConversationAnalysis };

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '';
export const COOKIE_SESSION_SENTINEL = 'cookie-session';

export function buildAuthHeaders(
  token?: string | null,
  extra: Record<string, string> = {}
): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (token && token !== COOKIE_SESSION_SENTINEL) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

// ==================== CONVERSATION ENDPOINTS ====================

export async function createConversation(
  data: ConversationCreate,
  token: string
): Promise<Conversation> {
  const payload: ConversationCreate = {
    ...data,
    section_type: data.section_type ?? 'introducción',
  };

  const response = await fetch(`${API_BASE_URL}/api/conversations`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Error creating conversation: ${response.statusText}`);
  }

  return response.json();
}

export async function listConversations(
  token: string,
  skip = 0,
  limit = 50
): Promise<Conversation[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/conversations?skip=${skip}&limit=${limit}`,
    {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
    }
  );

  if (!response.ok) {
    throw new Error(`Error listing conversations: ${response.statusText}`);
  }

  return response.json();
}

export async function getConversation(
  id: number,
  token: string
): Promise<Conversation> {
  const response = await fetch(`${API_BASE_URL}/api/conversations/${id}`, {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
  });

  if (!response.ok) {
    throw new Error(`Error getting conversation: ${response.statusText}`);
  }

  return response.json();
}

export async function updateConversation(
  id: number,
  data: ConversationUpdate,
  token: string
): Promise<Conversation> {
  const response = await fetch(`${API_BASE_URL}/api/conversations/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(`Error updating conversation: ${response.statusText}`);
  }

  return response.json();
}

export async function deleteConversation(
  id: number,
  token: string
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/conversations/${id}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(token),
  });

  if (!response.ok) {
    throw new Error(`Error deleting conversation: ${response.statusText}`);
  }
}

export async function getConversationAnalyses(
  conversationId: number,
  token: string
): Promise<ConversationAnalysis[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/conversations/${conversationId}/analyses`,
    {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
    }
  );

  if (!response.ok) {
    throw new Error(`Error getting conversation analyses: ${response.statusText}`);
  }

  return response.json();
}

export async function toggleAnalysisFinal(
  conversationId: number,
  analysisId: number,
  token: string
): Promise<{ id: number; is_final: boolean }> {
  const response = await fetch(
    `${API_BASE_URL}/api/conversations/${conversationId}/analyses/${analysisId}/final`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
    }
  );

  if (!response.ok) {
    throw new Error(`Error toggling analysis final: ${response.statusText}`);
  }

  return response.json();
}

export async function toggleConversationFinal(
  conversationId: number,
  token: string
): Promise<{ id: number; is_final: boolean }> {
  const response = await fetch(
    `${API_BASE_URL}/api/conversations/${conversationId}/final`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
    }
  );

  if (!response.ok) {
    throw new Error(`Error toggling conversation final: ${response.statusText}`);
  }

  return response.json();
}

export async function analyzeText(
  text: string,
  conversationId: number,
  token: string
): Promise<AnalysisResult> {
  const response = await fetch(`${API_BASE_URL}/api/arguments/complete-analysis`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ text, conversation_id: conversationId }),
  });

  if (response.status === 401) {
    throw new Error('SESSION_EXPIRED');
  }

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Error al analizar el texto');
  }

  const data = await response.json();

  if (data.suggestions?.length > 0) {
    data.suggestions = data.suggestions.map((sug: ArgumentSuggestion) => {
      let componentIndex = -1;
      if (sug.component_type === 'premise') {
        componentIndex = data.premises.findIndex(
          (p: ArgumentComponent) => p.text.trim() === sug.original_text.trim()
        );
      } else {
        const ci = data.conclusions.findIndex(
          (c: ArgumentComponent) => c.text.trim() === sug.original_text.trim()
        );
        if (ci >= 0) componentIndex = data.premises.length + ci;
      }
      return { ...sug, component_index: componentIndex >= 0 ? componentIndex : undefined };
    });
  }

  return data;
}

export async function applySuggestion(
  suggestionId: number,
  applied: boolean,
  token: string
): Promise<{ id: number; applied: boolean }> {
  const response = await fetch(
    `${API_BASE_URL}/api/arguments/suggestions/${suggestionId}/apply`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ applied }),
    }
  );

  if (response.status === 401) {
    throw new Error('SESSION_EXPIRED');
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || 'No se pudo actualizar el estado de la sugerencia');
  }

  return response.json();
}

export async function getFinalDocument(token: string): Promise<FinalDocumentResponse> {
  const response = await fetch(`${API_BASE_URL}/api/conversations/final-document`, {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(token),
  });

  if (response.status === 401) {
    throw new Error('SESSION_EXPIRED');
  }

  if (!response.ok) {
    throw new Error(`Error cargando documento final: ${response.statusText}`);
  }

  return response.json();
}

export async function exportFinalDocument(
  format: 'md' | 'docx' | 'pdf',
  token: string
): Promise<Blob> {
  const response = await fetch(
    `${API_BASE_URL}/api/conversations/final-document/export?format=${format}`,
    {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(token),
    }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || `Error exportando documento (${format})`);
  }

  return response.blob();
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string,
  token: string
): Promise<{ message: string; success: boolean }> {
  const response = await fetch(`${API_BASE_URL}/api/users/me/change-password`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });

  if (response.status === 401) {
    throw new Error('SESSION_EXPIRED');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'No se pudo actualizar la contraseña');
  }

  return response.json();
}
