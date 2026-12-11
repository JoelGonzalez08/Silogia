'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { 
  BookOpen,
  FileText, 
  MoreVertical, 
  PlusCircle, 
  Pencil, 
  Loader2,
  Check,
  X,
  Star,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from '../ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../ui/accordion';

import { useAuth } from '@/contexts/auth-context';
import { useToast } from '@/hooks/use-toast';
import { 
  listConversations, 
  updateConversation, 
  createConversation,
  deleteConversation,
  toggleConversationFinal,
  type Conversation 
} from '@/lib/api-client';

const SECTION_DISPLAY_ORDER = [
  'introducción',
  'planteamiento del problema',
  'justificación',
  'objetivos',
  'antecedentes',
  'marco teórico',
  'metodología',
  'desarrollo',
  'conclusiones',
  'sin-seccion',
] as const;

export function HistoryList() {
  const HIDDEN_SECTION_TYPES = new Set(['oculto', 'eliminado']);
  const DEFAULT_SECTION_KEY = 'sin-seccion';

  const getNormalizedSectionType = (sectionType?: string | null) =>
    (sectionType || '').trim().toLowerCase();

  const getSectionGroupKey = (sectionType?: string | null) => {
    const normalizedSectionType = getNormalizedSectionType(sectionType);

    if (
      !normalizedSectionType ||
      normalizedSectionType === 'sin sección' ||
      normalizedSectionType === 'sin seccion' ||
      normalizedSectionType === 'sin-seccion'
    ) {
      return DEFAULT_SECTION_KEY;
    }

    return normalizedSectionType;
  };

  const getSectionLabel = (sectionType?: string | null) => {
    const value = (sectionType || '').trim();
    return value || 'Sin sección';
  };

  const getSectionSortOrder = (normalizedSectionType: string) => {
    const key = normalizedSectionType || DEFAULT_SECTION_KEY;
    const idx = SECTION_DISPLAY_ORDER.indexOf(key as (typeof SECTION_DISPLAY_ORDER)[number]);
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
  };

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const { token } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [conversationIdToDelete, setConversationIdToDelete] = useState<number | null>(null);
  const [conversationTitleToDelete, setConversationTitleToDelete] = useState('');

  useEffect(() => {
    loadConversations();
  }, [token]);

  const loadConversations = async () => {
    if (!token) return;
    
    setIsLoading(true);
    try {
      const data = await listConversations(token);
      const visibleConversations = data.filter(
        (conversation) => !HIDDEN_SECTION_TYPES.has(getNormalizedSectionType(conversation.section_type))
      );
      setConversations(visibleConversations);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudieron cargar las conversaciones',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateNew = async () => {
    if (!token) return;
    
    try {
      const newConv = await createConversation({ title: 'Nueva Conversación' }, token);
      router.push(`/analyzer?conversation=${newConv.id}`);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudo crear la conversación',
      });
    }
  };

  const handleRename = async (id: number) => {
    if (!token || !editTitle.trim()) return;
    
    try {
      await updateConversation(id, { title: editTitle.trim() }, token);
      setConversations(conversations.map(c => 
        c.id === id ? { ...c, title: editTitle.trim() } : c
      ));
      setEditingId(null);
      toast({
        title: 'Conversación renombrada',
        description: 'El título se actualizó correctamente',
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudo renombrar la conversación',
      });
    }
  };

  const handleToggleFinal = async (convoId: number) => {
    if (!token) return;
    try {
      const targetConversation = conversations.find(c => c.id === convoId);
      const targetSectionType = getNormalizedSectionType(targetConversation?.section_type);
      const targetSectionLabel = getSectionLabel(targetConversation?.section_type);
      const result = await toggleConversationFinal(convoId, token);
      setConversations(prev =>
        prev.map(c => ({
          ...c,
          is_final:
            c.id === result.id
              ? result.is_final
              : result.is_final && getNormalizedSectionType(c.section_type) === targetSectionType
                ? false
                : c.is_final,
        }))
      );
      toast({
        title: result.is_final ? 'Versión final actualizada' : 'Versión final removida',
        description: result.is_final
          ? `Se definió la versión final de ${targetSectionLabel}.`
          : `Se quitó la versión final de ${targetSectionLabel}.`,
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudo actualizar la versión final',
      });
    }
  };

  const handleSoftDelete = async (convoId: number) => {
    if (!token) return;

    try {
      await deleteConversation(convoId, token);
      setConversations(prev => prev.filter(c => c.id !== convoId));
      toast({
        title: 'Conversación eliminada',
        description: 'La conversación se eliminó del historial.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudo eliminar la conversación',
      });
    }
  };

  const confirmDelete = async () => {
    if (conversationIdToDelete !== null) {
      await handleSoftDelete(conversationIdToDelete);
      setIsDeleteDialogOpen(false);
      setConversationIdToDelete(null);
      setConversationTitleToDelete('');
    }
  };

  const openDeleteDialog = (id: number, title: string) => {
    setConversationIdToDelete(id);
    setConversationTitleToDelete(title);
    setIsDeleteDialogOpen(true);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    
    // Validar que la fecha sea válida
    if (isNaN(date.getTime())) return 'Fecha inválida';
    
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    
    // Si la diferencia es negativa o muy pequeña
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
    if (days < 30) return `Hace ${Math.floor(days / 7)} semana${Math.floor(days / 7) !== 1 ? 's' : ''}`;
    
    return date.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const groupedConversations = useMemo(() => {
    const groupsMap = new Map<string, { label: string; items: Conversation[] }>();

    conversations.forEach((conversation) => {
      const key = getSectionGroupKey(conversation.section_type);
      const label = getSectionLabel(conversation.section_type);
      const existingGroup = groupsMap.get(key);

      if (!existingGroup) {
        groupsMap.set(key, { label, items: [conversation] });
        return;
      }

      existingGroup.items.push(conversation);
    });

    return Array.from(groupsMap.entries())
      .map(([key, group]) => {
        const items = [...group.items].sort(
          (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );

        return {
          key,
          label: group.label,
          items,
          finalCount: items.filter(item => item.is_final).length,
          sortOrder: getSectionSortOrder(key),
        };
      })
      .sort((a, b) => {
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return a.label.localeCompare(b.label, 'es', { sensitivity: 'base' });
      });
  }, [conversations]);

  const defaultOpenGroups = useMemo(() => {
    const groupsWithFinal = groupedConversations
      .filter(group => group.finalCount > 0)
      .map(group => group.key);

    if (groupsWithFinal.length > 0) return groupsWithFinal;
    if (groupedConversations.length > 0) return [groupedConversations[0].key];
    return [];
  }, [groupedConversations]);

  return (
    <div className="flex-1 flex flex-col bg-gray-50 dark:bg-gray-900/50 p-4 md:p-6 space-y-6 overflow-y-auto h-[calc(100vh-60px)]">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Historial de Análisis</h1>
          <p className="text-muted-foreground">Aquí puedes encontrar tus conversaciones y análisis anteriores.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link href="/document">
              <BookOpen className="mr-2 h-4 w-4" />
              Ver Documento Final
            </Link>
          </Button>
          <Button onClick={handleCreateNew}>
            <PlusCircle className="mr-2 h-4 w-4" />
            Nuevo Análisis
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : conversations.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 space-y-4">
          <FileText className="h-16 w-16 text-muted-foreground" />
          <div className="text-center">
            <h3 className="text-lg font-semibold">No hay conversaciones</h3>
            <p className="text-muted-foreground">Crea tu primera conversación para comenzar</p>
          </div>
          <Button onClick={handleCreateNew}>
            <PlusCircle className="mr-2 h-4 w-4" />
            Crear Primera Conversación
          </Button>
        </div>
      ) : (
        <div>
          <h2 className="text-lg font-semibold mb-4">Recientes ({conversations.length})</h2>
          <Accordion type="multiple" defaultValue={defaultOpenGroups} className="space-y-4">
            {groupedConversations.map((group) => (
              <AccordionItem key={group.key} value={group.key} className="rounded-lg border bg-card px-4">
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-2 text-left flex-wrap">
                    <span className="font-semibold">{group.label}</span>
                    <Badge variant="outline">
                      {group.items.length} {group.items.length === 1 ? 'conversación' : 'conversaciones'}
                    </Badge>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                    {group.items.map((convo) => (
              <Card key={convo.id} className={`hover:border-primary transition-colors h-full flex flex-col group ${convo.is_final ? 'border-yellow-400 dark:border-yellow-500/50 shadow-md' : ''}`}>
                <CardHeader className="flex-row items-start justify-between pb-2">
                  <Link href={`/analyzer?conversation=${convo.id}`} className="block p-2 bg-muted rounded-md flex-shrink-0">
                    <FileText className="h-6 w-6 text-primary" />
                  </Link>
                  <div className="flex items-center gap-0.5 -mr-2 -mt-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`h-8 w-8 ${convo.is_final ? 'text-yellow-500' : 'text-muted-foreground opacity-0 group-hover:opacity-100'} transition-opacity`}
                      onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleToggleFinal(convo.id); }}
                      title={convo.is_final ? 'Quitar como versión final' : 'Marcar como versión final'}
                    >
                      <Star className={`h-4 w-4 ${convo.is_final ? 'fill-yellow-500' : ''}`} />
                    </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 -mr-2 -mt-2" 
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenuItem onClick={() => {
                        setEditingId(convo.id);
                        setEditTitle(convo.title);
                      }}>
                        <Pencil className="mr-2 h-4 w-4" />
                        <span>Renombrar</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-red-600 focus:text-red-600"
                        onClick={() => {
                          openDeleteDialog(convo.id, convo.title);
                        }}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        <span>Eliminar</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  </div>
                </CardHeader>
                
                {editingId === convo.id ? (
                  <CardContent className="flex-1 flex flex-col gap-2">
                    <Input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRename(convo.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      autoFocus
                      className="text-sm"
                    />
                    <div className="flex gap-2">
                      <Button 
                        size="sm" 
                        variant="default"
                        onClick={() => handleRename(convo.id)}
                        className="flex-1"
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => setEditingId(null)}
                        className="flex-1"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                ) : (
                  <Link href={`/analyzer?conversation=${convo.id}`} className="flex-1 flex flex-col">
                    <CardContent className="flex-1">
                      <p className="font-semibold text-card-foreground group-hover:text-primary transition-colors line-clamp-2">
                        {convo.title}
                      </p>
                      {convo.section_type && (
                        <Badge variant="secondary" className="mt-2 text-xs">
                          {convo.section_type}
                        </Badge>
                      )}
                      {convo.is_final && (
                        <Badge variant="secondary" className="mt-2 text-xs bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800">
                          Versión Final 
                        </Badge>
                      )}
                    </CardContent>
                    <CardFooter>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(convo.updated_at)}
                      </p>
                    </CardFooter>
                  </Link>
                )}
              </Card>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      )}

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la conversación?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
