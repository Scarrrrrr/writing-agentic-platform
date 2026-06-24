'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Save, FileText } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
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
  const { isGenerating, currentTask, setInterrupt, updateNodeStatus, setCurrentTask, setIsGenerating } = useAgentStore();

  useEffect(() => {
    if (chapter) setContent(chapter.content || '');
  }, [chapter]);

  const handleSSEEvent = useCallback((event: SSEEvent) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = event.data as any;
    switch (event.type) {
      case 'token':
        // Token would be appended to editor in real-time
        break;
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
        break;
      }
      case 'error':
        toast.error('生成错误：' + (data?.message ?? '未知错误'));
        setIsGenerating(false);
        break;
    }
  }, [updateNodeStatus, setInterrupt, setCurrentTask, setIsGenerating]);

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
      </div>
    </div>
  );
}
