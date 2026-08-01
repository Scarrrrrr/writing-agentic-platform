'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Save, FileText } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useSaveChapter } from '@/hooks/use-editor';
import { useAgentStore } from '@/stores/agent-store';
import { useEditorStore } from '@/stores/editor-store';
import { useNovel } from '@/hooks/use-novel';
import { useSSE } from '@/hooks/use-sse';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { GenerationPanel } from '@/components/agent/generation-panel';
import { PageLoading } from '@/components/common/loading';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { ChapterVersionHistory } from '@/components/chapter/chapter-version-history';
import { toast } from 'sonner';
import type { SSEEvent } from '@/types/api';

const TiptapEditor = dynamic(
  () => import('@/components/editor/tiptap-editor').then(mod => ({ default: mod.TiptapEditor })),
  { ssr: false, loading: () => <PageLoading /> }
);

export default function ChapterWorkspacePage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const chapterId = params.chapterId as string;
  const { data: novel } = useNovel(novelId);

  const { data: chapter, isLoading } = useQuery({
    queryKey: ['chapters', novelId, chapterId],
    queryFn: () => api.chapters.get(novelId, chapterId),
    enabled: !!novelId && !!chapterId,
  });

  const [content, setContent] = useState('');
  const saveChapter = useSaveChapter(novelId, chapterId);
  const queryClient = useQueryClient();
  const { isGenerating, currentTask, setInterrupt, updateNodeStatus, setCurrentTask, setIsGenerating } = useAgentStore();

  // Buffered streaming text accumulated from SSE `token` events for write_draft.
  // We flush on a microtask via state so the editor re-renders smoothly.
  const streamBufferRef = useRef('');
  const streamingRef = useRef(false);

  useEffect(() => {
    if (chapter && !streamingRef.current) setContent(chapter.content || '');
  }, [chapter]);

  const handleSSEEvent = useCallback((event: SSEEvent) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = event.data as any;
    switch (event.type) {
      case 'token': {
        if (data?.node && data.node !== 'write_draft') break;
        if (typeof data?.text !== 'string') break;
        if (!streamingRef.current) {
          streamingRef.current = true;
          streamBufferRef.current = '';
          setContent('');
        }
        streamBufferRef.current += data.text;
        // Wrap accumulated plain text as a single paragraph so Tiptap renders it.
        const html = `<p>${streamBufferRef.current.replace(/\n+/g, '</p><p>')}</p>`;
        setContent(html);
        break;
      }
      case 'node_start':
        if (data?.node) updateNodeStatus(data.node, 'running');
        break;
      case 'node_complete':
        if (data?.node) updateNodeStatus(data.node, 'completed', data.duration_ms);
        break;
      case 'interrupt':
        setInterrupt(data ?? null);
        break;
      case 'complete': {
        toast.success('生成完成！');
        streamingRef.current = false;
        streamBufferRef.current = '';
        const task = useAgentStore.getState().currentTask;
        if (task) {
          setCurrentTask({
            ...task,
            status: 'completed',
            current_node: undefined,
            result_data: { ...task.result_data, word_count: data?.word_count },
          });
        }
        setIsGenerating(false);
        // Refetch the chapter so the editor shows the persisted final content
        // and version bumps reflect the just-saved version.
        queryClient.invalidateQueries({ queryKey: ['chapters', novelId, chapterId] });
        queryClient.invalidateQueries({ queryKey: ['chapter-versions', novelId, chapterId] });
        break;
      }
      case 'error':
        toast.error('生成错误：' + (data?.message ?? '未知错误'));
        streamingRef.current = false;
        setIsGenerating(false);
        break;
    }
  }, [updateNodeStatus, setInterrupt, setCurrentTask, setIsGenerating, queryClient, novelId, chapterId]);

  useSSE({
    url: `/generation/tasks/${currentTask?.id}/stream`,
    onEvent: handleSSEEvent,
    enabled: isGenerating && !!currentTask?.id,
    autoReconnect: true,
  });

  const handleSave = async () => {
    try {
      await saveChapter.mutateAsync({ content });
      toast.success('已保存');
    } catch (err) {
      toast.error('保存失败：' + (err as Error).message);
    }
  };

  if (isLoading) return <PageLoading />;
  if (!chapter) return <div className="p-6">章节未找到</div>;

  return (
    <div className="flex flex-col h-screen">
      {/* Top Bar */}
      <div className="h-12 border-b flex items-center px-4 gap-3 bg-background sticky top-0 z-10">
        <AppBreadcrumb items={[
          { label: novel?.title || '', href: `/projects/${novelId}` },
          { label: '章节', href: `/projects/${novelId}/chapters` },
          { label: chapter.title },
        ]} />
        <div className="flex-1" />
        <ChapterVersionHistory
          novelId={novelId}
          chapterId={chapterId}
          currentVersion={chapter.current_version}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={handleSave}
          disabled={saveChapter.isPending}
        >
          <Save className="h-4 w-4 mr-1" />
          {saveChapter.isPending ? '保存中...' : '保存'}
        </Button>
      </div>

      {/* Main Content Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Editor Area */}
        <div className="flex-1 overflow-auto p-6">
          <TiptapEditor
            content={content}
            onChange={setContent}
            readOnly={isGenerating}
          />
        </div>

        {/* Agent Panel */}
        <div className="w-80 border-l bg-background">
          <ScrollArea className="h-full">
            <div className="p-4 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                <h2 className="font-semibold text-sm">Agent 控制面板</h2>
              </div>
              <Separator />
              <GenerationPanel novelId={novelId} chapterId={chapterId} />
            </div>
          </ScrollArea>
        </div>
      </div>

      {/* Status Bar */}
      <div className="h-8 border-t flex items-center px-4 gap-4 text-xs text-muted-foreground bg-muted/30">
        <span>字数: {content.replace(/<[^>]*>/g, '').length}</span>
        <Separator orientation="vertical" className="h-3" />
        <span>版本: v{chapter.current_version}</span>
        <Separator orientation="vertical" className="h-3" />
        <span>
          Token: {currentTask?.result_data?.token_usage?.total_tokens?.toLocaleString() ?? '—'}
        </span>
        {currentTask?.model_used && (
          <>
            <Separator orientation="vertical" className="h-3" />
            <span>模型: {currentTask.model_used}</span>
          </>
        )}
      </div>
    </div>
  );
}
