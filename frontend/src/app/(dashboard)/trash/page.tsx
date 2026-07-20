'use client';

import { useState } from 'react';
import Link from 'next/link';
import { RotateCcw, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePermanentlyDeleteNovel, useRestoreNovel, useTrashedNovels } from '@/hooks/use-novel';
import { GENRE_LABEL_MAP, NOVEL_STATUS_MAP } from '@/types/novel';
import type { Novel } from '@/types/novel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { CardSkeleton, PageLoading } from '@/components/common/loading';

function formatDeletedAt(value?: string | null) {
  if (!value) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function getRemainingDays(value?: string | null) {
  if (!value) return 0;
  const deletedAt = new Date(value).getTime();
  const expiresAt = deletedAt + 30 * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / (24 * 60 * 60 * 1000)));
}

export default function TrashPage() {
  const [search, setSearch] = useState('');
  const [permanentDeleteNovel, setPermanentDeleteNovel] = useState<Novel | null>(null);
  const { data, isLoading, error } = useTrashedNovels({ search: search || undefined });
  const restoreNovel = useRestoreNovel();
  const permanentlyDeleteNovelMutation = usePermanentlyDeleteNovel();

  async function handleRestore(id: string) {
    try {
      await restoreNovel.mutateAsync(id);
      toast.success('作品已恢复');
    } catch (err) {
      toast.error('恢复失败：' + (err as Error).message);
    }
  }

  async function handlePermanentDelete() {
    if (!permanentDeleteNovel) return;
    try {
      await permanentlyDeleteNovelMutation.mutateAsync(permanentDeleteNovel.id);
      toast.success('作品已永久删除');
      setPermanentDeleteNovel(null);
    } catch (err) {
      toast.error('永久删除失败：' + (err as Error).message);
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">回收站</h1>
          <p className="mt-1 text-sm text-muted-foreground">这里保留 30 天内删除的作品，过期后自动清理。</p>
        </div>
        <Link href="/projects">
          <Button variant="outline">返回作品</Button>
        </Link>
      </div>

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="搜索回收站..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {isLoading && <PageLoading />}
      {error && <p className="text-destructive">加载失败：{error.message}</p>}

      {data?.items?.length === 0 && (
        <EmptyState
          icon={<Trash2 className="h-16 w-16 text-muted-foreground/50" />}
          title="回收站为空"
          description="删除的作品会在这里暂存 30 天"
        />
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {isLoading && Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}
        {data?.items?.map((novel) => (
          <Card key={novel.id}>
            <CardContent className="p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-semibold">{novel.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    删除于 {formatDeletedAt(novel.deleted_at)}
                  </p>
                </div>
                <Badge variant="secondary">剩余 {getRemainingDays(novel.deleted_at)} 天</Badge>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {novel.genre && <span>{GENRE_LABEL_MAP[novel.genre] ?? novel.genre}</span>}
                <span>{NOVEL_STATUS_MAP[novel.status]}</span>
                <span>{novel.chapter_count} 章</span>
                <span>{novel.total_word_count?.toLocaleString()} 字</span>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleRestore(novel.id)}
                  disabled={restoreNovel.isPending || permanentlyDeleteNovelMutation.isPending}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  恢复
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setPermanentDeleteNovel(novel)}
                  disabled={restoreNovel.isPending || permanentlyDeleteNovelMutation.isPending}
                >
                  <X className="mr-2 h-4 w-4" />
                  永久删除
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <AlertDialog
        open={!!permanentDeleteNovel}
        onOpenChange={(open) => !open && setPermanentDeleteNovel(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>永久删除作品</AlertDialogTitle>
            <AlertDialogDescription>
              “{permanentDeleteNovel?.title}”及其章节、设定、角色等数据会被永久删除，此操作不可恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={permanentlyDeleteNovelMutation.isPending}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handlePermanentDelete}
              disabled={permanentlyDeleteNovelMutation.isPending}
            >
              {permanentlyDeleteNovelMutation.isPending ? '删除中...' : '永久删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
