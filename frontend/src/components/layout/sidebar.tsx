'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, FileText, Users, Globe, Palette, BarChart3, Settings, Home, Feather, FlaskConical, Eye, ChevronDown, ChevronRight, Trash2, ListChecks } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/stores/ui-store';
import { useNovel } from '@/hooks/use-novel';
import { ScrollArea } from '@/components/ui/scroll-area';

interface SidebarProps {
  novelId?: string;
}

const mainNav = [
  { href: '/projects', label: '我的作品', icon: Home },
  { href: '/tasks', label: '后台任务', icon: ListChecks },
  { href: '/trash', label: '回收站', icon: Trash2 },
  { href: '/usage', label: '用量统计', icon: BarChart3 },
];

const previewNav = [
  { href: '/preview/short', label: '短篇小说', icon: Feather },
  { href: '/preview/long', label: '长篇小说', icon: BookOpen },
];

function getNovelNav(novelId: string, workType?: string) {
  if (workType === 'short') {
    return [
      { href: `/projects/${novelId}`, label: '项目概览', icon: BookOpen },
      { href: `/projects/${novelId}/short-story`, label: '短篇工作台', icon: Feather },
      { href: `/projects/${novelId}/style`, label: '文风管理', icon: Palette },
      { href: `/projects/${novelId}/style/analysis`, label: '文风分析', icon: FlaskConical },
      { href: `/projects/${novelId}/settings`, label: '项目设置', icon: Settings },
    ];
  }
  return [
    { href: `/projects/${novelId}`, label: '项目概览', icon: BookOpen },
    { href: `/projects/${novelId}/outline`, label: '大纲编辑', icon: FileText },
    { href: `/projects/${novelId}/chapters`, label: '章节管理', icon: FileText },
    { href: `/projects/${novelId}/knowledge`, label: '知识库', icon: Users },
    { href: `/projects/${novelId}/knowledge/characters`, label: '角色管理', icon: Users },
    { href: `/projects/${novelId}/knowledge/world`, label: '世界观', icon: Globe },
    { href: `/projects/${novelId}/style`, label: '文风管理', icon: Palette },
    { href: `/projects/${novelId}/style/analysis`, label: '文风分析', icon: FlaskConical },
    { href: `/projects/${novelId}/settings`, label: '项目设置', icon: Settings },
  ];
}

export function Sidebar({ novelId }: SidebarProps) {
  const pathname = usePathname();
  const { sidebarCollapsed } = useUIStore();
  const { data: novel } = useNovel(novelId ?? '');
  const novelNav = novelId ? getNovelNav(novelId, novel?.work_type) : [];
  const [previewOpen, setPreviewOpen] = useState(pathname.startsWith('/preview'));

  if (sidebarCollapsed) return null;

  return (
    <aside className="w-64 border-r bg-sidebar text-sidebar-foreground flex flex-col h-screen sticky top-0">
      <div className="p-4 border-b">
        <Link href="/projects" className="flex items-center gap-2">
          <BookOpen className="h-6 w-6" />
          <span className="font-bold text-lg">AI 小说创作</span>
        </Link>
      </div>
      <ScrollArea className="flex-1">
        <nav className="p-2 space-y-1">
          {mainNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                pathname === item.href
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                  : 'hover:bg-sidebar-accent/50'
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}

          <button
            type="button"
            onClick={() => setPreviewOpen((v) => !v)}
            className={cn(
              'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
              pathname.startsWith('/preview')
                ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                : 'hover:bg-sidebar-accent/50'
            )}
          >
            <Eye className="h-4 w-4" />
            <span className="flex-1 text-left">小说预览</span>
            {previewOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
          {previewOpen && (
            <div className="ml-4 space-y-1 border-l border-sidebar-border pl-2">
              {previewNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                    pathname === item.href
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                      : 'hover:bg-sidebar-accent/50'
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              ))}
            </div>
          )}

          {novelNav.length > 0 && (
            <>
              <div className="h-px bg-sidebar-border my-2" />
              <p className="px-3 py-1 text-xs text-muted-foreground uppercase tracking-wider">项目导航</p>
              {novelNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                    pathname === item.href
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                      : 'hover:bg-sidebar-accent/50'
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              ))}
            </>
          )}
        </nav>
      </ScrollArea>
    </aside>
  );
}
