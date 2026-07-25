'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, FileText } from 'lucide-react';
import { useNovel } from '@/hooks/use-novel';
import { useChapters } from '@/hooks/use-generation';
import { CHAPTER_STATUS_MAP } from '@/types/chapter';
import { GENRE_LABEL_MAP } from '@/types/novel';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PageLoading } from '@/components/common/loading';
import { EmptyState } from '@/components/common/empty-state';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';

export default function LongStoryReaderIndexPage() {
  const params = useParams();
  const novelId = params.novelId as string;

  const { data: novel, isLoading: novelLoading } = useNovel(novelId);
  const { data: chapters, isLoading: chaptersLoading } = useChapters(novelId);

  if (novelLoading || chaptersLoading) return <PageLoading />;
  if (!novel) return <div className="p-6">小说未找到</div>;

  const sortedChapters = [...(chapters ?? [])].sort((a, b) => a.chapter_number - b.chapter_number);

  return (
    <div className="mx-auto max-w-5xl p-6 space-y-6">
      <AppBreadcrumb
        items={[
          { label: '小说预览', href: '/preview/long' },
          { label: '长篇小说', href: '/preview/long' },
          { label: novel.title },
        ]}
      />

      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <BookOpen className="h-6 w-6" />
          <h1 className="text-3xl font-bold leading-tight">{novel.title}</h1>
          <Badge>长篇</Badge>
          {novel.genre && <Badge variant="outline">{GENRE_LABEL_MAP[novel.genre] ?? novel.genre}</Badge>}
        </div>
        {novel.description && <p className="text-muted-foreground leading-7">{novel.description}</p>}
        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
          <span>{novel.chapter_count} 章</span>
          <span>{novel.total_word_count?.toLocaleString() ?? 0} 字</span>
        </div>
      </header>

      {sortedChapters.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-16 w-16 text-muted-foreground/50" />}
          title="暂无章节"
          description="这部长篇小说还没有可阅读的章节"
        />
      ) : (
        <div className="space-y-2">
          {sortedChapters.map((chapter) => (
            <Link key={chapter.id} href={`/preview/long/${novelId}/chapters/${chapter.id}`}>
              <Card className="hover:shadow-sm transition-shadow">
                <CardContent className="flex items-center gap-4 p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-sm font-medium">
                    {chapter.chapter_number}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-medium">{chapter.title}</h2>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span>{chapter.word_count?.toLocaleString() ?? 0} 字</span>
                      <span>v{chapter.current_version}</span>
                    </div>
                  </div>
                  <Badge variant={chapter.status === 'approved' || chapter.status === 'published' ? 'default' : 'secondary'}>
                    {CHAPTER_STATUS_MAP[chapter.status]}
                  </Badge>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
