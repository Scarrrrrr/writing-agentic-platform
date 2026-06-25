'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { Users, Globe, Search, Loader2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { EmptyState } from '@/components/common/empty-state';
import { useNovel } from '@/hooks/use-novel';
import type { KnowledgeSearchResult, KnowledgeSourceType } from '@/types/api';

const SOURCE_TYPE_LABEL: Record<KnowledgeSourceType, string> = {
  character: '角色',
  world_setting: '世界观',
  chapter_summary: '章节摘要',
  style_sample: '文风样本',
};

export default function KnowledgePage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const { data: novel } = useNovel(novelId);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<KnowledgeSearchResult[] | null>(null);

  const search = useMutation({
    mutationFn: () => api.knowledge.search(novelId, query.trim()),
    onSuccess: (data) => setResults(data.results),
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    search.mutate();
  };

  const sections = [
    {
      href: `/projects/${novelId}/knowledge/characters`,
      icon: Users,
      title: '角色管理',
      desc: '创建和管理角色设定、性格、背景故事和角色关系',
    },
    {
      href: `/projects/${novelId}/knowledge/world`,
      icon: Globe,
      title: '世界观管理',
      desc: '设定世界观背景、地理环境、势力分布、力量体系等',
    },
  ];

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[
        { label: '我的作品', href: '/projects' },
        { label: novel?.title || '', href: `/projects/${novelId}` },
        { label: '知识库' },
      ]} />

      <h1 className="text-2xl font-bold">知识库</h1>
      <p className="text-muted-foreground">
        知识库为 AI 创作提供上下文信息，确保角色一致性、世界观连贯性。
      </p>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="h-4 w-4" />
            知识检索
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="flex gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索角色、世界观设定…"
              className="flex-1"
            />
            <Button type="submit" disabled={!query.trim() || search.isPending}>
              {search.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Search className="h-4 w-4 mr-2" />
              )}
              搜索
            </Button>
          </form>

          {results !== null && (
            <div className="mt-4 space-y-2">
              {results.length === 0 ? (
                <EmptyState title="未找到匹配的知识条目" description="尝试更换关键词，或先创建角色 / 世界观设定。" />
              ) : (
                results.map((r) => (
                  <div key={r.id} className="rounded-md border p-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <Badge variant="outline">{SOURCE_TYPE_LABEL[r.source_type]}</Badge>
                      <span className="text-muted-foreground">相关度 {(r.score * 100).toFixed(0)}%</span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap line-clamp-4">{r.chunk_text}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sections.map((s) => (
          <Link key={s.href} href={s.href}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <s.icon className="h-5 w-5" />
                  {s.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{s.desc}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
