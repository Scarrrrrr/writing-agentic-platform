'use client';

import { useState } from 'react';
import { Eye, History, Loader2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import {
  useRestoreShortStoryVersion,
  useShortStoryVersions,
} from '@/hooks/use-short-story';
import type { ShortStoryVersion } from '@/types/short-story';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const SOURCE_LABELS: Record<string, string> = {
  ai_generation: 'AI 生成',
  ai_regeneration: 'AI 重新生成',
  human_edit: '人工修改',
  restored: '恢复版本',
  migration: '历史正文',
};

interface ShortStoryVersionHistoryProps {
  novelId: string;
  currentVersion: number;
}

export function ShortStoryVersionHistory({
  novelId,
  currentVersion,
}: ShortStoryVersionHistoryProps) {
  const { data: versions, isLoading, error } = useShortStoryVersions(novelId);
  const restoreVersion = useRestoreShortStoryVersion(novelId);
  const [selectedVersion, setSelectedVersion] = useState<ShortStoryVersion | null>(null);

  async function handleRestore(version: number) {
    try {
      const story = await restoreVersion.mutateAsync(version);
      toast.success(`已将 v${version} 恢复为新版本 v${story.current_version}`);
    } catch (restoreError) {
      toast.error('恢复失败：' + (restoreError as Error).message);
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />版本历史
            {currentVersion > 0 && <Badge variant="secondary">当前 v{currentVersion}</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />正在加载版本历史…
            </div>
          )}
          {error && <p className="py-4 text-sm text-destructive">加载失败：{error.message}</p>}
          {!isLoading && !error && versions?.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              生成或保存正文后，会自动在这里创建版本。
            </p>
          )}
          {!!versions?.length && (
            <div className="overflow-hidden rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>版本</TableHead>
                    <TableHead>来源</TableHead>
                    <TableHead>字数</TableHead>
                    <TableHead>保存时间</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {versions.map((version) => {
                    const isCurrent = version.version === currentVersion;
                    return (
                      <TableRow key={version.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge variant={isCurrent ? 'default' : 'outline'}>v{version.version}</Badge>
                            {isCurrent && <span className="text-xs text-muted-foreground">当前</span>}
                          </div>
                        </TableCell>
                        <TableCell>{SOURCE_LABELS[version.source] ?? version.source}</TableCell>
                        <TableCell>{version.word_count.toLocaleString()} 字</TableCell>
                        <TableCell>{new Date(version.created_at).toLocaleString('zh-CN')}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="ghost" onClick={() => setSelectedVersion(version)}>
                              <Eye className="mr-1 h-4 w-4" />查看
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isCurrent || restoreVersion.isPending}
                              onClick={() => handleRestore(version.version)}
                            >
                              {restoreVersion.isPending ? (
                                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                              ) : (
                                <RotateCcw className="mr-1 h-4 w-4" />
                              )}
                              恢复为新版本
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selectedVersion} onOpenChange={(open) => !open && setSelectedVersion(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>正文版本 v{selectedVersion?.version}</DialogTitle>
            <DialogDescription>
              {selectedVersion && `${SOURCE_LABELS[selectedVersion.source] ?? selectedVersion.source} · ${selectedVersion.word_count.toLocaleString()} 字`}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[65vh] rounded-md border bg-muted/20 p-4">
            <div className="whitespace-pre-wrap text-sm leading-7">{selectedVersion?.content}</div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
