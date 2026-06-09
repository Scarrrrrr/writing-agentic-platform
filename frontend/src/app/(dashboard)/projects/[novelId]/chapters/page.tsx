'use client';

import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, GripVertical } from 'lucide-react';
import { useChapters, useGenerate } from '@/hooks/use-generation';
import { useCreateChapter, useDeleteChapter } from '@/hooks/use-editor';
import { useNovel } from '@/hooks/use-novel';
import { CHAPTER_STATUS_MAP } from '@/types/chapter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageLoading } from '@/components/common/loading';
import { EmptyState } from '@/components/common/empty-state';
import { toast } from 'sonner';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { useState } from 'react';

export default function ChaptersListPage() {
  const params = useParams();
  const router = useRouter();
  const novelId = params.novelId as string;
  const { data: novel } = useNovel(novelId);
  const { data: chapters, isLoading } = useChapters(novelId);
  const createChapter = useCreateChapter(novelId);
  const deleteChapter = useDeleteChapter(novelId);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!newTitle.trim()) { toast.error('请输入章节标题'); return; }
    try {
      const ch = await createChapter.mutateAsync({ title: newTitle });
      toast.success('章节已创建');
      setCreateOpen(false);
      setNewTitle('');
      router.push(`/projects/${novelId}/chapters/${ch.id}`);
    } catch (err) {
      toast.error('创建失败：' + (err as Error).message);
    }
  };

  if (isLoading) return <PageLoading />;

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[
        { label: '我的作品', href: '/projects' },
        { label: novel?.title || '', href: `/projects/${novelId}` },
        { label: '章节管理' },
      ]} />

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">章节管理</h1>
        <Button onClick={() => { setNewTitle(''); setCreateOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />新建章节
        </Button>
      </div>

      {chapters?.length === 0 && (
        <EmptyState title="暂无章节" description="创建第一个章节开始你的创作之旅" action={{ label: '新建章节', onClick: () => setCreateOpen(true) }} />
      )}

      <div className="space-y-2">
        {chapters?.map((ch, index) => (
          <Card key={ch.id} className="hover:shadow-sm transition-shadow">
            <CardContent className="p-4 flex items-center gap-4">
              <GripVertical className="h-4 w-4 text-muted-foreground/50 cursor-grab" />
              <div className="flex-1 min-w-0">
                <Link
                  href={`/projects/${novelId}/chapters/${ch.id}`}
                  className="font-medium hover:underline block truncate"
                >
                  {ch.title}
                </Link>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-xs text-muted-foreground">{ch.word_count} 字</span>
                  <span className="text-xs text-muted-foreground">v{ch.version}</span>
                  {ch.token_used && <span className="text-xs text-muted-foreground">{ch.token_used} tokens</span>}
                </div>
              </div>
              <Badge variant={ch.status === 'completed' ? 'default' : 'secondary'}>
                {CHAPTER_STATUS_MAP[ch.status]}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteId(ch.id)}
              >
                删除
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新建章节</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>章节标题</Label>
            <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="如：第一章 地球危机" onKeyDown={(e) => e.key === 'Enter' && handleCreate()} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>取消</Button>
            <Button onClick={handleCreate} disabled={createChapter.isPending}>
              {createChapter.isPending ? '创建中...' : '创建'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除这个章节吗？此操作不可恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteChapter.mutateAsync(deleteId)}>删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
