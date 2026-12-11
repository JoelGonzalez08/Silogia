// ==================== USER ====================

export interface User {
  id: number;
  email: string;
  username: string;
  full_name?: string;
  is_superadmin?: boolean;
  avatar_url?: string;
  bio?: string;
  country?: string;
  profession?: string;
  universidad?: string;
  curso?: string;
  edad?: string;
  carrera?: string;
  semestre?: string;
  experiencia_previa?: string;
  is_active: boolean;
  email_verified: boolean;
  created_at: string;
  updated_at: string;
}

// ==================== CONVERSATIONS ====================

export interface Conversation {
  id: number;
  user_id: number;
  title: string;
  section_type?: string | null;
  is_final?: boolean;
  created_at: string;
  updated_at: string;
  messages?: ConversationMessage[];
}

export interface ConversationMessage {
  id: number;
  conversation_id: number;
  role: string;
  content: string;
  created_at: string;
  analyses?: Array<{
    id: number;
    message_id: number;
    total_premises: number;
    total_conclusions: number;
    analyzed_at: string;
    created_at: string;
  }>;
}

export interface ConversationCreate {
  title?: string;
  section_type?: string;
}

export interface ConversationUpdate {
  title?: string;
  section_type?: string;
}

// ==================== ANALYSIS (API) ====================

export interface ConversationAnalysis {
  id: number;
  message_id: number;
  total_premises: number;
  total_conclusions: number;
  analyzed_at: string;
  created_at: string;
  is_final?: boolean;
  spec?: string | Record<string, unknown>;
  components?: AnalysisComponent[];
  paragraphs?: ParagraphAnalysis[];
  suggestions?: AnalysisSuggestion[];
}

export interface AnalysisComponent {
  id: number;
  analysis_id: number;
  component_type: 'PREMISE' | 'CONCLUSION' | 'OTHER';
  text: string;
  tokens: string[];
  start_pos: number;
  end_pos: number;
  sequence_order: number;
}

export interface AnalysisSuggestion {
  id: number;
  analysis_id: number;
  component_id?: number;
  component_type?: string;
  suggestion_text: string;
  explanation: string;
  suggested_rewrite?: string;
  original_text?: string;
  applied: boolean;
  llm_model?: string;
}

// ==================== ANALYSIS (FRONTEND) ====================

export interface ArgumentComponent {
  type: 'premise' | 'conclusion';
  text: string;
  tokens: string[];
  start_pos: number;
  end_pos: number;
}

export interface ArgumentSuggestion {
  id?: number;
  component_type: 'premise' | 'conclusion';
  original_text: string;
  suggestion: string;
  explanation: string;
  suggested_rewrite?: string;
  applied: boolean;
  component_index?: number;
  llm_model?: string;
}

export interface ParagraphAnalysis {
  paragraph_index: number;
  text: string;
  word_count: number;
  premises_count: number;
  conclusions_count: number;
  density: number;
  strength: 'débil' | 'moderada' | 'fuerte' | 'muy fuerte';
  strength_score: number;
  recommendation?: string;
}

export interface AnalysisResult {
  premises: ArgumentComponent[];
  conclusions: ArgumentComponent[];
  suggestions: ArgumentSuggestion[];
  overall_coherence?: string;
  total_premises: number;
  total_conclusions: number;
  analyzed_at: string;
  paragraph_analysis?: ParagraphAnalysis[];
}

// ==================== FINAL DOCUMENT ====================

export interface FinalDocumentSection {
  conversation_id: number;
  title: string;
  section_type?: string | null;
  section_label: string;
  analysis_id?: number | null;
  is_final_analysis: boolean;
  text: string;
  word_count: number;
  total_premises: number;
  total_conclusions: number;
  avg_strength_score?: number | null;
  updated_at?: string | null;
}

export interface FinalDocumentSummary {
  total_sections: number;
  expected_sections: number;
  total_words: number;
  total_premises: number;
  total_conclusions: number;
  avg_strength_score?: number | null;
}

export interface FinalDocumentResponse {
  sections: FinalDocumentSection[];
  missing_sections: string[];
  summary: FinalDocumentSummary;
}
