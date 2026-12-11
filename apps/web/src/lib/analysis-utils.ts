import type { Editor } from '@tiptap/react';
import type {
  AnalysisResult,
  ArgumentComponent,
  ArgumentSuggestion,
  ConversationAnalysis,
  ParagraphAnalysis,
} from './types';

// ==================== TEXT CONVERSION ====================

export function textToHtml(text: string): string {
  const paragraphs = text.split(/\n\n+/);
  return paragraphs
    .map(para => {
      const lines = para.split('\n').filter(line => line.trim());
      if (lines.length === 0) return '';
      if (lines.length === 1) return `<p>${lines[0]}</p>`;
      return `<p>${lines.join('<br>')}</p>`;
    })
    .filter(p => p)
    .join('');
}

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n\n+/g, '\n\n')
    .trim();
}

// ==================== ANALYSIS PARSING ====================

export function parseAnalysisSpec(spec: string | Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!spec) return null;
  try {
    return typeof spec === 'string' ? JSON.parse(spec) : spec;
  } catch {
    return null;
  }
}

export function buildAnalysisResult(
  analysis: ConversationAnalysis,
  messageContent?: string
): { result: AnalysisResult; originalText: string } {
  const specData = parseAnalysisSpec(analysis.spec);

  let originalText = '';
  let overallCoherence: string | undefined;
  let specSuggestions: Record<string, unknown>[] = [];
  let specParagraphAnalysis: Record<string, unknown>[] = [];

  if (specData) {
    originalText = (specData.original_text as string) || (specData.text as string) || '';
    overallCoherence = (specData.overall_coherence as string) || undefined;
    if (Array.isArray(specData.suggestions)) {
      specSuggestions = specData.suggestions;
    }
    if (Array.isArray(specData.paragraph_analysis)) {
      specParagraphAnalysis = specData.paragraph_analysis;
    }
  }

  if (!originalText && messageContent) {
    originalText = messageContent;
  }

  const premises: ArgumentComponent[] = (analysis.components || [])
    .filter(c => (c.component_type?.toUpperCase?.() || c.component_type) === 'PREMISE')
    .map(c => ({
      type: 'premise' as const,
      text: c.text,
      tokens: c.tokens || [],
      start_pos: c.start_pos,
      end_pos: c.end_pos,
    }));

  const conclusions: ArgumentComponent[] = (analysis.components || [])
    .filter(c => (c.component_type?.toUpperCase?.() || c.component_type) === 'CONCLUSION')
    .map(c => ({
      type: 'conclusion' as const,
      text: c.text,
      tokens: c.tokens || [],
      start_pos: c.start_pos,
      end_pos: c.end_pos,
    }));

  // Merge live DB state (id, applied, suggested_rewrite) when available
  const dbSuggestions = analysis.suggestions || [];
  const dbByKey = new Map(
    dbSuggestions.map((s) => [(s.original_text || '').trim(), s])
  );

  const rawSuggestions =
    dbSuggestions.length > 0
      ? dbSuggestions
      : specSuggestions;

  const suggestions = linkSuggestionsToComponents(
    rawSuggestions.map((s: any) => {
      const dbMatch = dbByKey.get(((s.original_text as string) || '').trim());
      const type = ((s.component_type as string) || dbMatch?.component_type)?.toLowerCase();
      return {
        id: (s.id as number | undefined) ?? dbMatch?.id,
        component_type: (type === 'premise' || type === 'conclusion' ? type : 'premise') as 'premise' | 'conclusion',
        original_text: (s.original_text as string) || '',
        suggestion: (s.suggestion as string) || (s.suggestion_text as string) || '',
        explanation: (s.explanation as string) || '',
        suggested_rewrite: (s.suggested_rewrite as string) || dbMatch?.suggested_rewrite || undefined,
        applied: Boolean(dbMatch ? dbMatch.applied : s.applied),
        llm_model: (s.llm_model as string) || dbMatch?.llm_model || undefined,
      };
    }),
    premises,
    conclusions
  );

  const dbParagraphs = analysis.paragraphs || [];
  const rawParagraphs = dbParagraphs.length > 0 ? dbParagraphs : specParagraphAnalysis;

  const paragraphAnalysis: ParagraphAnalysis[] | undefined =
    rawParagraphs.length > 0
      ? rawParagraphs.map((p: any, idx: number) => ({
          paragraph_index: idx,
          text: (p.text as string) || '',
          strength: ((p.strength as string) || 'débil') as ParagraphAnalysis['strength'],
          premises_count: (p.premises_count as number) || 0,
          conclusions_count: (p.conclusions_count as number) || 0,
          word_count: (p.word_count as number) || 0,
          density: (p.density as number) || 0,
          strength_score: (p.strength_score as number) || 0,
          recommendation: (p.recommendation as string) || undefined,
        }))
      : undefined;

  const result: AnalysisResult = {
    premises,
    conclusions,
    suggestions,
    overall_coherence: overallCoherence,
    total_premises: analysis.total_premises || premises.length,
    total_conclusions: analysis.total_conclusions || conclusions.length,
    analyzed_at: analysis.analyzed_at,
    paragraph_analysis: paragraphAnalysis,
  };

  return { result, originalText };
}

export function linkSuggestionsToComponents(
  suggestions: ArgumentSuggestion[],
  premises: ArgumentComponent[],
  conclusions: ArgumentComponent[]
): ArgumentSuggestion[] {
  return suggestions.map(sug => {
    let componentIndex = -1;
    if (sug.component_type === 'premise') {
      componentIndex = premises.findIndex(p => p.text.trim() === sug.original_text.trim());
    } else {
      const ci = conclusions.findIndex(c => c.text.trim() === sug.original_text.trim());
      if (ci >= 0) componentIndex = premises.length + ci;
    }
    return { ...sug, component_index: componentIndex >= 0 ? componentIndex : undefined };
  });
}

// ==================== HIGHLIGHTS ====================

function normalizeForSearch(str: string): string {
  return str.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bde\s+el\b/g, 'del')
    .replace(/\ba\s+el\b/g, 'al')
    .replace(/\bde\s+la\b/g, 'dela')
    .replace(/\ba\s+la\b/g, 'ala')
    .replace(/\s*([.,;:!?¿¡\-()"""''])\s*/g, '$1')
    .replace(/\s+/g, '')
    .replace(/[.,;:!?¿¡\-()"""'']/g, '')
    .trim();
}

function normalizeForComparison(str: string): string {
  return str.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasTextChanged(currentHtml: string, lastAnalyzedText: string): boolean {
  const currentPlainText = currentHtml
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n\n+/g, '\n\n')
    .trim();
  return normalizeForComparison(currentPlainText) !== normalizeForComparison(lastAnalyzedText);
}

interface TextSegmentMapping {
  text: string;
  pmPositions: number[];
}

function buildEditorTextMapping(editor: Editor): TextSegmentMapping {
  const chars: string[] = [];
  const pmPositions: number[] = [];
  let blockIndex = 0;

  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text) {
      for (let i = 0; i < node.text.length; i++) {
        chars.push(node.text[i]);
        pmPositions.push(pos + i);
      }
      return false;
    }
    if (node.isBlock && node.isTextblock) {
      if (blockIndex > 0 && chars.length > 0) {
        chars.push('\n');
        pmPositions.push(pos);
      }
      blockIndex++;
    }
    return true;
  });

  return { text: chars.join(''), pmPositions };
}

function findNormalizedRangeInText(
  plainText: string,
  searchText: string
): { startIndex: number; endIndex: number } | null {
  const searchNormalized = normalizeForSearch(searchText);
  if (!searchNormalized) return null;

  const editorNormalized = normalizeForSearch(plainText);
  const normalizedIndex = editorNormalized.indexOf(searchNormalized);
  if (normalizedIndex === -1) return null;

  let startIndex = 0;
  for (let i = 0; i < plainText.length; i++) {
    const normalized = normalizeForSearch(plainText.substring(0, i + 1));
    if (normalized.length > normalizedIndex) {
      startIndex = Math.max(0, i - (normalized.length - normalizedIndex - 1));
      break;
    }
  }

  let endIndex = startIndex;
  let currentNormalizedLength = 0;
  while (currentNormalizedLength < searchNormalized.length && endIndex < plainText.length) {
    endIndex++;
    const segment = plainText.substring(startIndex, endIndex);
    currentNormalizedLength = normalizeForSearch(segment).length;
  }

  return { startIndex, endIndex };
}

function findEditorPmRange(
  mapping: TextSegmentMapping,
  searchText: string
): { from: number; to: number } | null {
  const range = findNormalizedRangeInText(mapping.text, searchText);
  if (!range || range.endIndex <= range.startIndex) return null;

  const from = mapping.pmPositions[range.startIndex];
  const lastCharPos = mapping.pmPositions[Math.min(range.endIndex - 1, mapping.pmPositions.length - 1)];
  if (from === undefined || lastCharPos === undefined) return null;

  return { from, to: lastCharPos + 1 };
}

export function replaceTextFragmentInEditor(
  editor: Editor,
  originalText: string,
  replacementText: string
): boolean {
  const mapping = buildEditorTextMapping(editor);
  const pmRange = findEditorPmRange(mapping, originalText);
  if (!pmRange) return false;

  editor
    .chain()
    .focus()
    .insertContentAt({ from: pmRange.from, to: pmRange.to }, replacementText)
    .run();

  return true;
}

export function applyHighlightsToEditor(
  editor: Editor,
  data: AnalysisResult
): { totalExpected: number; totalFound: number } {
  const mapping = buildEditorTextMapping(editor);
  const marksToApply: Array<{ from: number; to: number; color: string; componentId: string }> = [];

  data.premises.forEach((premise, index) => {
    const position = findEditorPmRange(mapping, premise.text);
    if (position) {
      const color = index % 2 === 0 ? '#60a5fa' : '#3b82f6';
      marksToApply.push({ ...position, color, componentId: `premise-${index}` });
    }
  });

  data.conclusions.forEach((conclusion, index) => {
    const position = findEditorPmRange(mapping, conclusion.text);
    if (position) {
      const color = index % 2 === 0 ? '#fb923c' : '#f97316';
      marksToApply.push({ ...position, color, componentId: `conclusion-${index}` });
    }
  });

  marksToApply.sort((a, b) => a.from - b.from);

  const { tr } = editor.state;
  const highlightMarkType = editor.schema.marks.highlight;

  marksToApply.forEach((mark, idx) => {
    try {
      let adjustedFrom = mark.from;
      if (idx > 0) {
        const prevMark = marksToApply[idx - 1];
        if (mark.from - prevMark.to < 2 && mark.from <= prevMark.to) {
          adjustedFrom = prevMark.to;
        }
      }
      if (highlightMarkType && adjustedFrom < mark.to) {
        const highlightMark = highlightMarkType.create({
          color: mark.color,
          componentId: mark.componentId,
        });
        tr.addMark(adjustedFrom, mark.to, highlightMark);
      }
    } catch {
      // Skip marks that fail to apply
    }
  });

  tr.setMeta('addToHistory', false);
  editor.view.dispatch(tr);

  editor.commands.setTextSelection(0);
  editor.commands.blur();

  return {
    totalExpected: data.premises.length + data.conclusions.length,
    totalFound: marksToApply.length,
  };
}

export function removeHighlightsFromEditor(editor: Editor): void {
  const { tr } = editor.state;
  const highlightMarkType = editor.schema.marks.highlight;
  if (highlightMarkType) {
    tr.removeMark(0, editor.state.doc.content.size, highlightMarkType);
    tr.setMeta('addToHistory', false);
    editor.view.dispatch(tr);
  }
}

// ==================== TIME FORMATTING ====================

export function getTimeSinceAnalysis(lastAnalyzed: Date | null): string {
  if (!lastAnalyzed) return '';

  const now = new Date();
  if (isNaN(lastAnalyzed.getTime())) return '';

  const diffMs = now.getTime() - lastAnalyzed.getTime();
  if (diffMs < 1000) return 'justo ahora';

  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return `Hace ${seconds} segundo${seconds !== 1 ? 's' : ''}`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Hace ${minutes} minuto${minutes !== 1 ? 's' : ''}`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} hora${hours !== 1 ? 's' : ''}`;

  const days = Math.floor(hours / 24);
  if (days === 1) return 'Ayer';
  if (days < 7) return `Hace ${days} días`;

  return lastAnalyzed.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: lastAnalyzed.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

// ==================== WORD DIFF (VERSION COMPARISON) ====================

export interface DiffToken {
  type: 'equal' | 'added' | 'removed';
  text: string;
}

export function computeWordDiff(prevText: string, nextText: string): DiffToken[] {
  const prevWords = prevText.trim().split(/\s+/).filter(Boolean);
  const nextWords = nextText.trim().split(/\s+/).filter(Boolean);

  if (prevWords.length === 0 && nextWords.length === 0) return [];
  if (prevWords.length === 0) return [{ type: 'added', text: nextWords.join(' ') }];
  if (nextWords.length === 0) return [{ type: 'removed', text: prevWords.join(' ') }];

  // Guard against quadratic memory on huge documents (>700 words per side)
  if (prevWords.length * nextWords.length > 490000) {
    return [
      { type: 'removed', text: prevText },
      { type: 'added', text: nextText },
    ];
  }

  const m = prevWords.length;
  const n = nextWords.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (prevWords[i] === nextWords[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (prevWords[i] === nextWords[j]) {
      raw.push({ type: 'equal', text: prevWords[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: 'removed', text: prevWords[i] });
      i++;
    } else {
      raw.push({ type: 'added', text: nextWords[j] });
      j++;
    }
  }
  while (i < m) raw.push({ type: 'removed', text: prevWords[i++] });
  while (j < n) raw.push({ type: 'added', text: nextWords[j++] });

  const merged: DiffToken[] = [];
  for (const tok of raw) {
    const last = merged[merged.length - 1];
    if (last && last.type === tok.type) {
      last.text = `${last.text} ${tok.text}`;
    } else {
      merged.push({ ...tok });
    }
  }
  return merged;
}
