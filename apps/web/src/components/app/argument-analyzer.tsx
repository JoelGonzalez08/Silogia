'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/auth-context';
import { Lock, RefreshCw, Sparkles, AlertTriangle } from 'lucide-react';
import { TiptapEditor } from './tiptap-editor';
import type { Editor } from '@tiptap/react';
import {
  getConversation,
  updateConversation,
  createConversation,
  getConversationAnalyses,
  analyzeText,
  applySuggestion,
} from '@/lib/api-client';
import type {
  AnalysisResult,
  ArgumentSuggestion,
  Conversation,
  ConversationAnalysis,
} from '@/lib/types';
import {
  buildAnalysisResult,
  textToHtml,
  htmlToPlainText,
  hasTextChanged,
  applyHighlightsToEditor,
  removeHighlightsFromEditor,
  replaceTextFragmentInEditor,
} from '@/lib/analysis-utils';
import { ConversationBar } from './conversation-bar';
import { ComponentsPanel } from './components-panel';
import { SuggestionsPanel } from './suggestions-panel';
import { ParagraphEvaluation } from './paragraph-evaluation';
import { VersionHistorySheet } from './version-history-sheet';

export function ArgumentAnalyzer() {
  const searchParams = useSearchParams();
  const conversationId = searchParams?.get('conversation');

  // Conversation state
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [conversationAnalyses, setConversationAnalyses] = useState<ConversationAnalysis[]>([]);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);

  // Editor state
  const [text, setText] = useState<string>('');
  const [wordCount, setWordCount] = useState(0);
  const editorRef = useRef<Editor | null>(null);

  // Analysis state
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStage, setAnalysisStage] = useState<'nlp' | 'llm' | 'paragraphs'>('nlp');
  const [applyingSuggestionKey, setApplyingSuggestionKey] = useState<string | null>(null);
  const [lastAnalyzed, setLastAnalyzed] = useState<Date | null>(null);
  const [lastAnalyzedText, setLastAnalyzedText] = useState<string>('');

  // UI interaction state
  const [hoveredComponentId, setHoveredComponentId] = useState<string | null>(null);
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);
  const [showHighlights, setShowHighlights] = useState(false);

  const { toast } = useToast();
  const { user, token, isLoading } = useAuth();
  const router = useRouter();

  // Word count
  useEffect(() => {
    const plainText = text.replace(/<[^>]+>/g, ' ');
    const words = plainText.trim().split(/\s+/).filter(Boolean);
    setWordCount(words.length);
  }, [text]);

  // Load conversation on mount
  useEffect(() => {
    if (conversationId && token) {
      loadConversation(parseInt(conversationId));
    }
  }, [conversationId, token]);

  // Reload analyses when history sheet opens
  useEffect(() => {
    if (isHistoryOpen && conversation && token) {
      getConversationAnalyses(conversation.id, token)
        .then(setConversationAnalyses)
        .catch(() => {
          toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los análisis' });
        });
    }
  }, [isHistoryOpen, conversation, token]);

  // Staged progress label while analyzing
  useEffect(() => {
    if (!isAnalyzing) {
      setAnalysisStage('nlp');
      return;
    }
    setAnalysisStage('nlp');
    const t1 = setTimeout(() => setAnalysisStage('llm'), 1500);
    const t2 = setTimeout(() => setAnalysisStage('paragraphs'), 4200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isAnalyzing]);

  // Apply/remove highlights when toggle changes
  useEffect(() => {
    if (!editorRef.current || !analysisResult) return;

    if (showHighlights) {
      if (lastAnalyzedText && hasTextChanged(editorRef.current.getHTML(), lastAnalyzedText)) {
        toast({
          variant: 'destructive',
          title: 'Texto modificado',
          description: 'El texto en el editor ha cambiado desde el último análisis. Algunos componentes pueden no resaltarse correctamente. Analiza nuevamente para obtener resultados precisos.',
          duration: 6000,
        });
      }
      editorRef.current.setEditable(false);
      const { totalExpected, totalFound } = applyHighlightsToEditor(editorRef.current, analysisResult);
      if (totalFound < totalExpected) {
        toast({
          title: `${totalFound}/${totalExpected} componentes resaltados`,
          description: `No se pudieron resaltar ${totalExpected - totalFound} componente(s). Considera analizar nuevamente.`,
          duration: 5000,
        });
      }
    } else {
      editorRef.current.setEditable(true);
      removeHighlightsFromEditor(editorRef.current);
    }
  }, [showHighlights, analysisResult]);

  // ==================== HANDLERS ====================

  const loadConversation = async (id: number) => {
    if (!token) return;
    setIsLoadingConversation(true);
    try {
      const data = await getConversation(id, token);
      setConversation(data);
      setEditTitle(data.title);

      const analyses = await getConversationAnalyses(id, token);
      setConversationAnalyses(analyses);

      if (analyses.length > 0) {
        const lastAnalysis = analyses[0];
        const lastMessage = data.messages?.[data.messages.length - 1];
        const messageContent = lastMessage?.role === 'user' ? lastMessage.content : undefined;

        const { result, originalText } = buildAnalysisResult(lastAnalysis, messageContent);

        if (originalText) {
          const content = textToHtml(originalText);
          setText(content);
        }

        setAnalysisResult(result);
        setLastAnalyzed(new Date(lastAnalysis.analyzed_at || lastAnalysis.created_at));
        setLastAnalyzedText(originalText);
        setShowHighlights(false);
      }
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar la conversación' });
    } finally {
      setIsLoadingConversation(false);
    }
  };

  const handleSaveTitle = async () => {
    if (!token || !conversation || !editTitle.trim()) return;
    try {
      await updateConversation(conversation.id, { title: editTitle.trim() }, token);
      setConversation({ ...conversation, title: editTitle.trim() });
      setIsEditingTitle(false);
      toast({ title: 'Título actualizado', description: 'El título de la conversación se guardó correctamente' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo actualizar el título' });
    }
  };

  const handleSaveConversation = async () => {
    if (!token) return;
    setIsSaving(true);
    try {
      if (conversation) {
        toast({ title: 'Conversación activa', description: 'Los análisis se guardan automáticamente en esta conversación' });
      } else {
        const newConv = await createConversation({ title: 'Nueva Conversación' }, token);
        setConversation(newConv);
        setEditTitle(newConv.title);
        router.push(`/analyzer?conversation=${newConv.id}`);
        toast({ title: 'Conversación creada', description: 'Los análisis se guardarán en esta conversación' });
      }
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo crear la conversación' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSectionTypeChange = async (value: string) => {
    if (!conversation || !token) return;
    try {
      await updateConversation(conversation.id, { section_type: value }, token);
      setConversation({ ...conversation, section_type: value });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo actualizar la sección' });
    }
  };

  const handleAnalyze = async () => {
    if (!token) {
      toast({ variant: 'destructive', title: 'Autenticación requerida', description: 'Debes iniciar sesión para analizar textos' });
      router.push('/login');
      return;
    }

    let currentConversation = conversation;
    if (!currentConversation) {
      try {
        const newConv = await createConversation({ title: 'Nueva Conversación' }, token);
        setConversation(newConv);
        setEditTitle(newConv.title);
        currentConversation = newConv;
        router.push(`/analyzer?conversation=${newConv.id}`);
      } catch {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudo crear la conversación' });
        return;
      }
    }

    setIsAnalyzing(true);
    setAnalysisResult(null);

    try {
      const plainText = htmlToPlainText(text);
      const data = await analyzeText(plainText, currentConversation.id, token);

      setAnalysisResult(data);
      setLastAnalyzed(new Date());
      setLastAnalyzedText(plainText);

      if (showHighlights && editorRef.current) {
        applyHighlightsToEditor(editorRef.current, data);
      }

      toast({
        title: '✅ Análisis completado',
        description: `${data.total_premises} premisas y ${data.total_conclusions} conclusiones identificadas`,
      });

      const updatedConversation = await getConversation(currentConversation.id, token);
      setConversation(updatedConversation);
      const updatedAnalyses = await getConversationAnalyses(currentConversation.id, token);
      setConversationAnalyses(updatedAnalyses);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'No se pudo analizar el texto';
      if (message === 'SESSION_EXPIRED') {
        toast({ variant: 'destructive', title: 'Sesión expirada', description: 'Por favor inicia sesión nuevamente' });
        router.push('/login');
      } else {
        toast({ variant: 'destructive', title: 'Error de Análisis', description: message });
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleEditorComponentClick = (componentId: string) => {
    setHoveredComponentId(componentId);
    setOpenPopoverId(`popover-${componentId}`);
    const element = document.getElementById(componentId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleToggleSuggestionInEditor = async (
    suggestion: ArgumentSuggestion,
    suggestionKey: string,
    shouldApply: boolean
  ) => {
    if (!editorRef.current) return;
    const rewrite = suggestion.suggested_rewrite?.trim();
    if (!rewrite) return;

    const searchTarget = shouldApply ? suggestion.original_text : rewrite;
    const replacement = shouldApply ? rewrite : suggestion.original_text;

    if (showHighlights) {
      removeHighlightsFromEditor(editorRef.current);
      setShowHighlights(false);
      editorRef.current.setEditable(true);
    }

    const replaced = replaceTextFragmentInEditor(
      editorRef.current,
      searchTarget,
      replacement
    );

    if (!replaced) {
      toast({
        variant: 'destructive',
        title: 'Fragmento no encontrado en el editor',
        description:
          'El texto fue modificado manualmente. Puedes copiar la propuesta y pegarla manualmente.',
      });
      return;
    }

    setText(editorRef.current.getHTML());

    if (suggestion.id && token) {
      setApplyingSuggestionKey(suggestionKey);
      try {
        await applySuggestion(suggestion.id, shouldApply, token);
      } catch (err) {
        toast({
          variant: 'destructive',
          title: 'Error guardando estado',
          description:
            err instanceof Error ? err.message : 'No se pudo persistir el cambio en el servidor',
        });
      } finally {
        setApplyingSuggestionKey(null);
      }
    }

    setAnalysisResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        suggestions: prev.suggestions.map((item) => {
          const sameItem =
            suggestion.id !== undefined
              ? item.id === suggestion.id
              : item.original_text === suggestion.original_text &&
                item.suggested_rewrite === suggestion.suggested_rewrite;
          return sameItem ? { ...item, applied: shouldApply } : item;
        }),
      };
    });

    toast({
      title: shouldApply ? 'Mejora aplicada al editor' : 'Cambio revertido',
      description: shouldApply
        ? 'Pulsa Re-analizar cuando termines tus ediciones para validar la nueva versión.'
        : 'Se restauró el fragmento original en el editor.',
    });
  };

  const handleCopySuggestion = async (rewriteText: string) => {
    try {
      await navigator.clipboard.writeText(rewriteText);
      toast({ title: 'Propuesta copiada', description: 'Texto copiado al portapapeles.' });
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo copiar al portapapeles' });
    }
  };

  const handleClear = () => {
    setText('');
    setAnalysisResult(null);
    setLastAnalyzed(null);
    setLastAnalyzedText('');
    setShowHighlights(false);
    if (editorRef.current) {
      editorRef.current.chain().clearContent().unsetAllMarks().run();
    }
  };

  // ==================== RENDER ====================

  const isDisabled = isLoading || isAnalyzing || !token;
  const isTextModified = Boolean(
    analysisResult && lastAnalyzedText && hasTextChanged(text, lastAnalyzedText)
  );
  const stageLabel =
    analysisStage === 'nlp'
      ? '1/3 Extrayendo premisas y conclusiones (NLP)...'
      : analysisStage === 'llm'
        ? '2/3 Evaluando coherencia y propuestas de mejora (IA)...'
        : '3/3 Calculando densidad y fuerza argumentativa...';

  if (!isLoading && !user) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <Card className="max-w-md shadow-2xl border-2">
          <CardHeader className="text-center space-y-4">
            <div className="mx-auto w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
              <Lock className="h-8 w-8 text-primary" />
            </div>
            <CardTitle className="text-2xl">Autenticación Requerida</CardTitle>
            <CardDescription>
              Debes iniciar sesión para usar el analizador de argumentos
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground text-center">
              El analizador de argumentos requiere una cuenta para guardar tu historial y brindarte una experiencia personalizada.
            </p>
          </CardContent>
          <CardFooter className="flex flex-col gap-2">
            <Button onClick={() => router.push('/login')} className="w-full">
              Iniciar Sesión
            </Button>
            <Button onClick={() => router.push('/register')} variant="outline" className="w-full">
              Crear Cuenta
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4 md:p-6 space-y-4 overflow-y-auto h-[calc(100vh-60px)]">
      <div className="text-center">
        <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent">
          Analizador de Argumentos
        </h1>
      </div>

      <ConversationBar
        conversation={conversation}
        isEditingTitle={isEditingTitle}
        setIsEditingTitle={setIsEditingTitle}
        editTitle={editTitle}
        setEditTitle={setEditTitle}
        onSaveTitle={handleSaveTitle}
        onSaveConversation={handleSaveConversation}
        isSaving={isSaving}
        token={token}
        analysisResult={analysisResult}
        showHighlights={showHighlights}
        setShowHighlights={setShowHighlights}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onSectionTypeChange={handleSectionTypeChange}
      />

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Editor */}
        <Card className="shadow-lg flex flex-col border-2 h-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Editor de Texto
            </CardTitle>
            <CardDescription>
              Escribe o pega tu texto argumentativo aquí.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col min-h-0 gap-3">
            {isTextModified && !isAnalyzing && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  Texto modificado desde el último análisis.
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900"
                  onClick={handleAnalyze}
                  disabled={isDisabled || wordCount === 0}
                >
                  <RefreshCw className="h-3 w-3 mr-1" />
                  Re-analizar
                </Button>
              </div>
            )}
            {isAnalyzing && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-primary/30 bg-primary/5 text-xs text-primary font-medium">
                <Sparkles className="h-3.5 w-3.5 animate-pulse shrink-0" />
                <span>{stageLabel}</span>
              </div>
            )}
            <TiptapEditor
              content={text}
              onContentChange={setText}
              disabled={isDisabled || showHighlights}
              onEditorReady={(editor) => { editorRef.current = editor; }}
              onComponentClick={handleEditorComponentClick}
            />
          </CardContent>
          <CardFooter className="flex justify-between items-center border-t pt-4">
            <div className="text-sm text-muted-foreground">
              <strong>Palabras:</strong> {wordCount}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleClear} disabled={isDisabled || showHighlights || wordCount === 0}>
                Limpiar
              </Button>
              <Button onClick={handleAnalyze} disabled={isDisabled || showHighlights || wordCount === 0}>
                <Sparkles className="mr-2 h-4 w-4" />
                {isAnalyzing ? 'Analizando...' : 'Analizar'}
              </Button>
            </div>
          </CardFooter>
        </Card>

        {/* Components + Suggestions */}
        <div className="flex flex-col gap-6 h-full">
          <ComponentsPanel
            analysisResult={analysisResult}
            isAnalyzing={isAnalyzing}
            hoveredComponentId={hoveredComponentId}
            setHoveredComponentId={setHoveredComponentId}
            openPopoverId={openPopoverId}
            setOpenPopoverId={setOpenPopoverId}
          />
          <SuggestionsPanel
            analysisResult={analysisResult}
            isAnalyzing={isAnalyzing}
            lastAnalyzed={lastAnalyzed}
            hoveredComponentId={hoveredComponentId}
            setHoveredComponentId={setHoveredComponentId}
            openPopoverId={openPopoverId}
            setOpenPopoverId={setOpenPopoverId}
            applyingKey={applyingSuggestionKey}
            onApplySuggestion={(sug, key) => handleToggleSuggestionInEditor(sug, key, true)}
            onRevertSuggestion={(sug, key) => handleToggleSuggestionInEditor(sug, key, false)}
            onCopySuggestion={handleCopySuggestion}
          />
        </div>
      </div>

      {analysisResult && <ParagraphEvaluation analysisResult={analysisResult} />}

      <VersionHistorySheet
        isOpen={isHistoryOpen}
        setIsOpen={setIsHistoryOpen}
        conversation={conversation}
        conversationAnalyses={conversationAnalyses}
        setConversationAnalyses={setConversationAnalyses}
        token={token}
        editorRef={editorRef}
        setText={setText}
        setAnalysisResult={setAnalysisResult}
        setLastAnalyzed={setLastAnalyzed}
        setLastAnalyzedText={setLastAnalyzedText}
        setShowHighlights={setShowHighlights}
        toast={toast}
      />
    </div>
  );
}