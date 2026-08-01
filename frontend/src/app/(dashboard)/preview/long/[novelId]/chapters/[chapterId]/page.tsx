'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Edit } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useNovel } from '@/hooks/use-novel';
import { CHAPTER_STATUS_MAP } from '@/types/chapter';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageLoading } from '@/components/common/loading';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { ReaderContent } from '@/components/reader/reader-content';
import { MarkdownEditor } from '@/components/reader/markdown-editor';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export default function LongStoryChapterReaderPage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const chapterId = params.chapterId as string;
  const queryClient = useQueryClient();

  const { data: novel, isLoading: novelLoading } = useNovel(novelId);
  const { data: chapter, isLoading: chapterLoading } = useQuery({
    queryKey: ['chapters', novelId, chapterId],
    queryFn: () => api.chapters.get(novelId, chapterId),
    enabled: !!novelId && !!chapterId,
  });
  const saveChapter = useMutation({
    mutationFn: (content: string) => api.chapters.update(novelId, chapterId, { content }),
    onSuccess: (updatedChapter) => {
      queryClient.setQueryData(['chapters', novelId, chapterId], updatedChapter);
      queryClient.invalidateQueries({ queryKey: ['chapters', novelId] });
      queryClient.invalidateQueries({ queryKey: ['novels', novelId] });
      queryClient.invalidateQueries({ queryKey: ['chapter-versions', novelId, chapterId] });
    },
  });
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const startEditing = () => {
    setDraft(chapter?.content ?? '');
    setIsEditing(true);
  };

  const handleSave = async () => {
    try {
      await saveChapter.mutateAsync(draft);
      toast.success('章节正文已保存');
      setIsEditing(false);
    } catch (err) {
      toast.error('保存失败：' + (err as Error).message);
    }
  };

  if (novelLoading || chapterLoading) return <PageLoading />;
  if (!novel || !chapter) return <div className="p-6">章节未找到</div>;

  return (
    <div className="mx-auto max-w-4xl p-6 space-y-6">
      <AppBreadcrumb
        items={[
          { label: '小说预览', href: '/preview/long' },
          { label: novel.title, href: `/preview/long/${novelId}` },
          { label: chapter.title },
        ]}
      />

      <Link
        href={`/preview/long/${novelId}`}
        className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'w-fit')}
      >
        <ChevronLeft className="mr-1 h-4 w-4" />
        返回章节目录
      </Link>

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold leading-tight">{chapter.title}</h1>
          <Badge variant={chapter.status === 'approved' || chapter.status === 'published' ? 'default' : 'secondary'}>
            {CHAPTER_STATUS_MAP[chapter.status]}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
          <span>第 {chapter.chapter_number} 章</span>
          <span>{chapter.word_count?.toLocaleString() ?? 0} 字</span>
          <span>v{chapter.current_version}</span>
        </div>
      </header>

      <div className="flex justify-end">
        {!isEditing && (
          <Button onClick={startEditing}>
            <Edit className="h-4 w-4 mr-1" />
            编辑
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-6 md:p-8">
          {isEditing ? (
            <MarkdownEditor
              value={draft}
              onChange={setDraft}
              onSave={handleSave}
              onCancel={() => setIsEditing(false)}
              isSaving={saveChapter.isPending}
            />
          ) : (
            <ReaderContent content={chapter.content} emptyText="这一章还没有正文内容" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
