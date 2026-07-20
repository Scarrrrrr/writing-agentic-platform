'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Search, BookOpen, FileUp } from 'lucide-react';
import { useNovels } from '@/hooks/use-novel';
import { NOVEL_STATUS_MAP, GENRES, GENRE_LABEL_MAP } from '@/types/novel';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageLoading, CardSkeleton } from '@/components/common/loading';
import { EmptyState } from '@/components/common/empty-state';

export default function ProjectsPage() {
  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState('');
  const [status, setStatus] = useState('');

  const { data, isLoading, error } = useNovels({
    search: search || undefined,
    genre: genre || undefined,
    status: status || undefined,
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">我的作品</h1>
        <div className="flex items-center gap-2">
          <Link href="/projects/import">
            <Button variant="outline">
              <FileUp className="h-4 w-4 mr-2" />
              导入全文
            </Button>
          </Link>
          <Link href="/projects/new">
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              新建项目
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索标题..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={genre} onValueChange={(v) => setGenre(v ?? '')}>
          <SelectTrigger className="w-32">
            <SelectValue placeholder="题材">
              {genre ? GENRE_LABEL_MAP[genre] ?? genre : undefined}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">全部</SelectItem>
            {GENRES.map((g) => (
              <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v ?? '')}>
          <SelectTrigger className="w-32">
            <SelectValue placeholder="状态">
              {status ? NOVEL_STATUS_MAP[status as keyof typeof NOVEL_STATUS_MAP] ?? status : undefined}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">全部</SelectItem>
            {Object.entries(NOVEL_STATUS_MAP).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading && <PageLoading />}
      {error && <p className="text-destructive">加载失败：{error.message}</p>}

      {data?.items?.length === 0 && (
        <EmptyState
          icon={<BookOpen className="h-16 w-16 text-muted-foreground/50" />}
          title="暂无作品"
          description="点击上方按钮创建你的第一部小说"
          action={{ label: '新建项目', onClick: () => window.location.href = '/projects/new' }}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading && Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}
        {data?.items?.map((novel) => (
          <Link key={novel.id} href={`/projects/${novel.id}`}>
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
