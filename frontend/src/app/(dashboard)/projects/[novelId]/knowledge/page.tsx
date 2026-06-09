'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Users, Globe, Search } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { useNovel } from '@/hooks/use-novel';

export default function KnowledgePage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const { data: novel } = useNovel(novelId);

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
