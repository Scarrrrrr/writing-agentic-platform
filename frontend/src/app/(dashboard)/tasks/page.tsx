'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ListChecks, Loader2, CheckCircle2, XCircle, ArrowRight, Trash2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useImportTasks, useDeleteImportTask } from '@/hooks/use-novel';
import { IMPORT_TASK_STATUS_MAP } from '@/types/novel';
import type { ImportTask } from '@/types/novel';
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

function StatusBadge({ status }: { status: ImportTask['status'] }) {
  const label = IMPORT_TASK_STATUS_MAP[status];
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
  const { data: tasks, isLoading, error } = useImportTasks();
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
            全文导入的 AI 分析在后台运行，完成后可进入任务确认信息并创建项目。
          </p>
        </div>
        <Link href="/projects/import">
          <Button variant="outline">
            <Plus className="h-4 w-4 mr-2" />
            新的导入分析
          </Button>
        </Link>
      </div>

      {isLoading && <PageLoading />}
      {error && <p className="text-destructive">加载失败：{error.message}</p>}

      {tasks?.length === 0 && (
        <EmptyState
          icon={<ListChecks className="h-16 w-16 text-muted-foreground/50" />}
          title="暂无后台任务"
          description="在「导入全文」中提交分析后，任务会显示在这里"
          action={{ label: '导入全文', onClick: () => (window.location.href = '/projects/import') }}
        />
      )}

      <div className="space-y-3">
        {tasks?.map((task) => {
          const done = task.status === 'completed';
          const converted = !!task.novel_id;
          return (
            <Card key={task.id}>
              <CardContent className="p-4 flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3">
                    <StatusBadge status={task.status} />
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
