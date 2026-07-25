'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { Edit, Feather } from 'lucide-react';
import { useNovel } from '@/hooks/use-novel';
import { useShortStory, useUpdateShortStoryContent } from '@/hooks/use-short-story';
import { GENRE_LABEL_MAP } from '@/types/novel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageLoading } from '@/components/common/loading';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { ReaderContent } from '@/components/reader/reader-content';
import { MarkdownEditor } from '@/components/reader/markdown-editor';
import { toast } from 'sonner';

export default function ShortStoryReaderPage() {
  const params = useParams();
  const novelId = params.novelId as string;

  const { data: novel, isLoading: novelLoading } = useNovel(novelId);
  const { data: story, isLoading: storyLoading, error } = useShortStory(novelId);
  const updateContent = useUpdateShortStoryContent(novelId);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const startEditing = () => {
    setDraft(story?.content ?? '');
    setIsEditing(true);
  };

  const handleSave = async () => {
    try {
      await updateContent.mutateAsync({ content: draft });
      toast.success('正文已保存');
      setIsEditing(false);
    } catch (err) {
      toast.error('保存失败：' + (err as Error).message);
    }
  };

  if (novelLoading || storyLoading) return <PageLoading />;
  if (!novel) return <div className="p-6">小说未找到</div>;

  return (
    <div className="mx-auto max-w-4xl p-6 space-y-6">
      <AppBreadcrumb
        items={[
          { label: '小说预览', href: '/preview/short' },
          { label: '短篇小说', href: '/preview/short' },
          { label: novel.title },
        ]}
      />

      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Feather className="h-6 w-6" />
          <h1 className="text-3xl font-bold leading-tight">{novel.title}</h1>
          <Badge>短篇</Badge>
          {novel.genre && <Badge variant="outline">{GENRE_LABEL_MAP[novel.genre] ?? novel.genre}</Badge>}
        </div>
        {novel.description && <p className="text-muted-foreground leading-7">{novel.description}</p>}
        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
          <span>{(story?.word_count ?? novel.total_word_count ?? 0).toLocaleString()} 字</span>
          {story?.tone && <span>基调：{story.tone}</span>}
          {story?.theme && <span>主题：{story.theme}</span>}
        </div>
      </header>

      {error && <p className="text-destructive">加载短篇正文失败：{error.message}</p>}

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
              isSaving={updateContent.isPending}
            />
          ) : (
            <ReaderContent content={story?.content} emptyText="这篇短篇还没有生成正文" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
