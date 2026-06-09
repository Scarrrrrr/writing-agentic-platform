'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageLoading } from '@/components/common/loading';
import { EmptyState } from '@/components/common/empty-state';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { useNovel } from '@/hooks/use-novel';
import type { ChapterVersion } from '@/types/chapter';

export default function VersionsPage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const chapterId = params.chapterId as string;
  const { data: novel } = useNovel(novelId);

  const { data: versions, isLoading } = useQuery({
    queryKey: ['versions', novelId, chapterId],
    queryFn: () => api.chapters.versions(novelId, chapterId),
    enabled: !!novelId && !!chapterId,
  });

  if (isLoading) return <PageLoading />;

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[
        { label: novel?.title || '', href: `/projects/${novelId}` },
        { label: '章节', href: `/projects/${novelId}/chapters` },
        { label: '版本历史' },
      ]} />

      <h1 className="text-2xl font-bold">版本历史</h1>

      {(!versions || versions.length === 0) && (
        <EmptyState title="暂无版本记录" description="章节内容保存后会自动创建版本" />
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>版本</TableHead>
            <TableHead>变更说明</TableHead>
            <TableHead>创建时间</TableHead>
            <TableHead className="text-right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {versions?.map((v: ChapterVersion) => (
            <TableRow key={v.version}>
              <TableCell>
                <Badge variant="outline">v{v.version}</Badge>
              </TableCell>
              <TableCell>{v.change_summary || '-'}</TableCell>
              <TableCell>{new Date(v.created_at).toLocaleString()}</TableCell>
              <TableCell className="text-right">
                {/* Version comparison would go here */}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
