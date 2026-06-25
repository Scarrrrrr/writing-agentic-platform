'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { FileText, Users, Globe, Palette, BookOpen, Feather } from 'lucide-react';
import { useNovel } from '@/hooks/use-novel';
import { useChapters } from '@/hooks/use-generation';
import { NOVEL_STATUS_MAP, GENRE_LABEL_MAP, WORK_TYPE_LABEL_MAP } from '@/types/novel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageLoading } from '@/components/common/loading';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';

export default function ProjectOverviewPage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const { data: novel, isLoading } = useNovel(novelId);
  const { data: chapters } = useChapters(novelId);

  if (isLoading) return <PageLoading />;
  if (!novel) return <div className="p-6">项目未找到</div>;

  const isShort = novel.work_type === 'short';
  const recentChapters = chapters?.slice(0, 5) || [];

  const quickLinks = isShort
    ? [
        { href: `/projects/${novelId}/short-story`, icon: Feather, label: '短篇工作台', desc: '设计故事蓝图并一键成文' },
        { href: `/projects/${novelId}/style`, icon: Palette, label: '文风管理', desc: '上传样本和分析文风' },
      ]
    : [
        { href: `/projects/${novelId}/outline`, icon: FileText, label: '大纲编辑', desc: '管理故事结构和章节规划' },
        { href: `/projects/${novelId}/chapters`, icon: BookOpen, label: '章节管理', desc: '查看和编辑所有章节' },
        { href: `/projects/${novelId}/knowledge/characters`, icon: Users, label: '角色管理', desc: '管理角色设定和关系' },
        { href: `/projects/${novelId}/knowledge/world`, icon: Globe, label: '世界观', desc: '设定世界观和背景' },
        { href: `/projects/${novelId}/style`, icon: Palette, label: '文风管理', desc: '上传样本和分析文风' },
      ];

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[{ label: '我的作品', href: '/projects' }, { label: novel.title }]} />

      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">{novel.title}</h1>
        <Badge>{WORK_TYPE_LABEL_MAP[novel.work_type]}</Badge>
        <Badge variant="secondary">{NOVEL_STATUS_MAP[novel.status]}</Badge>
        {novel.genre && <Badge variant="outline">{GENRE_LABEL_MAP[novel.genre] ?? novel.genre}</Badge>}
      </div>

      {novel.description && <p className="text-muted-foreground">{novel.description}</p>}

      {isShort ? (
        <div className="grid grid-cols-2 gap-4">
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-3xl font-bold">{novel.total_word_count?.toLocaleString() ?? 0}</p>
              <p className="text-sm text-muted-foreground">字数</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-3xl font-bold">{NOVEL_STATUS_MAP[novel.status]}</p>
              <p className="text-sm text-muted-foreground">状态</p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-3xl font-bold">{novel.chapter_count}</p>
              <p className="text-sm text-muted-foreground">章节数</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-3xl font-bold">{novel.total_word_count?.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground">总字数</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-3xl font-bold">{chapters?.filter(c => c.status === 'approved' || c.status === 'published').length || 0}</p>
              <p className="text-sm text-muted-foreground">已完成</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-3xl font-bold">{chapters?.filter(c => c.status === 'generating').length || 0}</p>
              <p className="text-sm text-muted-foreground">写作中</p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {quickLinks.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <link.icon className="h-5 w-5" />
                  {link.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{link.desc}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {!isShort && recentChapters.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">最近更新的章节</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {recentChapters.map((ch) => (
                <Link
                  key={ch.id}
                  href={`/projects/${novelId}/chapters/${ch.id}`}
                  className="flex items-center justify-between p-2 rounded-md hover:bg-accent"
                >
                  <span className="text-sm">{ch.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {ch.word_count} 字 · v{ch.current_version}
                  </span>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
