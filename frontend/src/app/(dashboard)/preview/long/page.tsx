'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, BookOpen } from 'lucide-react';
import { useNovels } from '@/hooks/use-novel';
import { NOVEL_STATUS_MAP, GENRE_LABEL_MAP } from '@/types/novel';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PageLoading, CardSkeleton } from '@/components/common/loading';
import { EmptyState } from '@/components/common/empty-state';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';

export default function LongStoryPreviewPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading, error } = useNovels({ search: search || undefined });
  const items = data?.items?.filter((n) => n.work_type === 'long') ?? [];

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[{ label: '小说预览' }, { label: '长篇小说' }]} />

      <h1 className="text-2xl font-bold">长篇小说预览</h1>

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="搜索标题..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {isLoading && <PageLoading />}
      {error && <p className="text-destructive">加载失败：{error.message}</p>}

      {!isLoading && items.length === 0 && (
        <EmptyState
          icon={<BookOpen className="h-16 w-16 text-muted-foreground/50" />}
          title="暂无长篇小说"
          description="创建一个长篇作品后即可在此预览"
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading && Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)}
        {items.map((novel) => (
          <Link key={novel.id} href={`/projects/${novel.id}/chapters`}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <h3 className="font-semibold text-lg line-clamp-1">{novel.title}</h3>
                  <Badge variant={novel.status === 'completed' ? 'default' : 'secondary'}>
                    {NOVEL_STATUS_MAP[novel.status]}
                  </Badge>
                </div>
                {novel.description && (
                  <p className="text-sm text-muted-foreground line-clamp-2">{novel.description}</p>
                )}
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  {novel.genre && <span>📚 {GENRE_LABEL_MAP[novel.genre] ?? novel.genre}</span>}
                  <span>📝 {novel.chapter_count} 章</span>
                  <span>✍️ {novel.total_word_count?.toLocaleString()} 字</span>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
