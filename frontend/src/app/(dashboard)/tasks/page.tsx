'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { ListChecks, Loader2, CheckCircle2, XCircle, ArrowRight, Trash2, Plus, Feather, Square } from 'lucide-react';
import { toast } from 'sonner';
import { useImportTasks, useDeleteImportTask } from '@/hooks/use-novel';
import { useCancelGenerationTask, useGenerationTasks } from '@/hooks/use-generation';
import { IMPORT_TASK_STATUS_MAP } from '@/types/novel';
import type { ImportTask } from '@/types/novel';
import { SHORT_STORY_NODE_MAP, TASK_STATUS_MAP, type GenerationTask, type TaskStatus } from '@/types/generation';
import { useSSE } from '@/hooks/use-sse';
import type { SSEEvent } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageLoading } from '@/components/common/loading';

function formatTime(value?: string | null) {
  if (!value) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function StatusBadge({ status, label }: { status: ImportTask['status'] | TaskStatus; label: string }) {
  if (status === 'completed') {
    return (
      <Badge className="gap-1">
        <CheckCircle2 className="h-3 w-3" />
        {label}
      </Badge>
    );
  }
  if (status === 'failed') {
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="h-3 w-3" />
        {label}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="gap-1">
      <Loader2 className="h-3 w-3 animate-spin" />
      {label}
    </Badge>
  );
}

export default function TasksPage() {
  const { data: importTasks, isLoading: importsLoading, error: importsError } = useImportTasks();
  // Each running card watches its own SSE stream; polling is only the fallback
  // for when one of those connections fails.
  const [streamBroken, setStreamBroken] = useState(false);
  const { data: generationTasks, isLoading: generationsLoading, error: generationsError } =
    useGenerationTasks({ task_type: 'short_story' }, { poll: streamBroken });
  const deleteTask = useDeleteImportTask();
  const [taskToDelete, setTaskToDelete] = useState<ImportTask | null>(null);

  async function handleDelete() {
    if (!taskToDelete) return;
    try {
      await deleteTask.mutateAsync(taskToDelete.id);
      toast.success('任务已删除');
      setTaskToDelete(null);
    } catch (err) {
      toast.error('删除失败：' + (err as Error).message);
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">后台任务</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            耗时的 AI 分析与一键成文会在后台运行，离开工作页面也不会中断。
          </p>
        </div>
        <Link href="/projects/import">
          <Button variant="outline">
            <Plus className="h-4 w-4 mr-2" />
            新的导入分析
          </Button>
        </Link>
      </div>

      {(importsLoading || generationsLoading) && <PageLoading />}
      {(importsError || generationsError) && (
        <p className="text-destructive">加载失败：{(importsError || generationsError)?.message}</p>
      )}

      {importTasks?.length === 0 && generationTasks?.length === 0 && (
        <EmptyState
          icon={<ListChecks className="h-16 w-16 text-muted-foreground/50" />}
          title="暂无后台任务"
          description="提交全文分析或一键成文后，任务会显示在这里"
          action={{ label: '导入全文', onClick: () => (window.location.href = '/projects/import') }}
        />
      )}

      {!!generationTasks?.length && (
        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">短篇成文</h2>
            <p className="text-xs text-muted-foreground">完成后正文会自动保存到对应短篇项目。</p>
          </div>
          {generationTasks.map((task) => (
            <GenerationTaskCard
              key={task.id}
              task={task}
              onStreamBroken={() => setStreamBroken(true)}
            />
          ))}
        </section>
      )}

      {!!importTasks?.length && <h2 className="font-semibold">全文导入分析</h2>}
      <div className="space-y-3">
        {importTasks?.map((task) => {
          const done = task.status === 'completed';
          const converted = !!task.novel_id;
          return (
            <Card key={task.id}>
              <CardContent className="p-4 flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3">
                    <StatusBadge status={task.status} label={IMPORT_TASK_STATUS_MAP[task.status]} />
                    <h3 className="truncate font-medium">
                      {task.title || (done ? '未命名作品' : '分析任务')}
                    </h3>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>{task.source_char_count.toLocaleString()} 字</span>
                    <span>提交于 {formatTime(task.created_at)}</span>
                    {task.completed_at && <span>完成于 {formatTime(task.completed_at)}</span>}
                    {converted && <span className="text-primary">已创建项目</span>}
                  </div>
                  {task.status === 'failed' && task.error_message && (
                    <p className="mt-1 line-clamp-2 text-xs text-destructive">{task.error_message}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {converted ? (
                    <Link href={`/projects/${task.novel_id}`}>
                      <Button size="sm" variant="outline">进入项目</Button>
                    </Link>
                  ) : done ? (
                    <Link href={`/tasks/${task.id}`}>
                      <Button size="sm">
                        确认并创建
                        <ArrowRight className="ml-1 h-4 w-4" />
                      </Button>
                    </Link>
                  ) : (
                    <Link href={`/tasks/${task.id}`}>
                      <Button size="sm" variant="outline">查看</Button>
                    </Link>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setTaskToDelete(task)}
                    disabled={deleteTask.isPending}
                    aria-label="删除任务"
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <AlertDialog open={!!taskToDelete} onOpenChange={(open) => !open && setTaskToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除后台任务</AlertDialogTitle>
            <AlertDialogDescription>
              将删除该分析任务及其保存的原文与分析结果，此操作不可恢复。已创建的项目不受影响。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTask.isPending}>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleteTask.isPending}>
              {deleteTask.isPending ? '删除中...' : '删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function GenerationTaskCard({
  task,
  onStreamBroken,
}: {
  task: GenerationTask;
  onStreamBroken: () => void;
}) {
  const isCompleted = task.status === 'completed';
  const isActive = task.status === 'pending' || task.status === 'running';
  const wordCount = task.result_data?.word_count;
  const cancelTask = useCancelGenerationTask();
  const queryClient = useQueryClient();
  const [confirmingStop, setConfirmingStop] = useState(false);
  const [stage, setStage] = useState<string | null>(null);

  // Live progress for this one task. The stream carries node events only, so
  // finishing means refetching the row rather than reading a payload off it.
  const handleStreamEvent = useCallback(
    (event: SSEEvent) => {
      const data = event.data as { node?: string } | undefined;
      if (event.type === 'node_start') {
        setStage(data?.node ?? null);
      } else if (event.type === 'complete' || event.type === 'error') {
        setStage(null);
        queryClient.invalidateQueries({ queryKey: ['generation-tasks'] });
        queryClient.invalidateQueries({ queryKey: ['short-story', task.novel_id] });
      }
    },
    [queryClient, task.novel_id],
  );

  useSSE({
    url: `/generation/tasks/${task.id}/stream`,
    onEvent: handleStreamEvent,
    onError: onStreamBroken,
    enabled: isActive,
    autoReconnect: true,
  });

  async function handleStop() {
    try {
      await cancelTask.mutateAsync(task.id);
      toast.success('任务已停止');
      setConfirmingStop(false);
    } catch (err) {
      toast.error('停止失败：' + (err as Error).message);
    }
  }

  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Feather className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <StatusBadge status={task.status} label={TASK_STATUS_MAP[task.status]} />
            <h3 className="truncate font-medium">{task.novel_title || '短篇作品'} · 一键成文</h3>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>提交于 {formatTime(task.created_at)}</span>
            {task.completed_at && <span>完成于 {formatTime(task.completed_at)}</span>}
            {wordCount != null && <span>{wordCount.toLocaleString()} 字</span>}
            {isActive && (
              <span>
                {stage ? SHORT_STORY_NODE_MAP[stage] ?? stage : '可放心离开，任务会继续运行'}
              </span>
            )}
          </div>
          {task.status === 'failed' && task.error_message && (
            <p className="mt-1 line-clamp-2 text-xs text-destructive">{task.error_message}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isActive && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmingStop(true)}
              disabled={cancelTask.isPending}
            >
              <Square className="mr-1 h-3.5 w-3.5" />
              停止
            </Button>
          )}
          <Link href={`/projects/${task.novel_id}/short-story`}>
            <Button size="sm" variant={isCompleted ? 'default' : 'outline'}>
              {isCompleted ? '查看成稿' : '进入工作台'}
              {isCompleted && <ArrowRight className="ml-1 h-4 w-4" />}
            </Button>
          </Link>
        </div>

        <AlertDialog open={confirmingStop} onOpenChange={setConfirmingStop}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>停止后台任务</AlertDialogTitle>
              <AlertDialogDescription>
                将中断这次一键成文，已生成的内容不会保存。设计蓝图与历史版本不受影响，随时可以重新生成。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction onClick={handleStop} disabled={cancelTask.isPending}>
                停止任务
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
