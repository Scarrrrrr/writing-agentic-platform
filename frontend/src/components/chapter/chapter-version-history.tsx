'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, History, Loader2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api-client';
import type { ChapterVersion } from '@/types/chapter';
import { ReaderContent } from '@/components/reader/reader-content';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

const SOURCE_LABELS: Record<string, string> = {
  agent_initial: 'AI 首次生成',
  agent_regenerate: 'AI 重新生成',
  agent_revise: 'AI 修订',
  agent_rewrite: 'AI 改写',
  agent_continue: 'AI 续写',
  human_edit: '人工修改',
  restored: '恢复版本',
};

interface ChapterVersionHistoryProps {
  novelId: string;
  chapterId: string;
  currentVersion: number;
}

export function ChapterVersionHistory({
  novelId,
  chapterId,
  currentVersion,
}: ChapterVersionHistoryProps) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<ChapterVersion | null>(null);
  const { data: versions, isLoading, error } = useQuery({
    queryKey: ['chapter-versions', novelId, chapterId],
    queryFn: () => api.chapters.versions(novelId, chapterId),
    enabled: isOpen,
  });
  const restoreVersion = useMutation({
    mutationFn: (version: number) => api.chapters.restoreVersion(novelId, chapterId, version),
    onSuccess: (chapter) => {
      queryClient.setQueryData(['chapters', novelId, chapterId], chapter);
      queryClient.invalidateQueries({ queryKey: ['chapters', novelId] });
      queryClient.invalidateQueries({ queryKey: ['chapter-versions', novelId, chapterId] });
      queryClient.invalidateQueries({ queryKey: ['novels', novelId] });
    },
  });

  async function handleRestore(version: number) {
    try {
      const chapter = await restoreVersion.mutateAsync(version);
      toast.success(`已将 v${version} 恢复为新版本 v${chapter.current_version}`);
    } catch (restoreError) {
      toast.error('恢复失败：' + (restoreError as Error).message);
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setIsOpen(true)}>
        <History className="mr-1 h-4 w-4" />
        版本历史
        {currentVersion > 0 && <Badge variant="secondary" className="ml-2">v{currentVersion}</Badge>}
      </Button>

      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent className="sm:max-w-xl">
          <SheetHeader className="border-b">
            <SheetTitle className="flex items-center gap-2">
              <History className="h-4 w-4" />章节版本历史
            </SheetTitle>
            <SheetDescription>
              每次生成、重新生成、人工保存和恢复都会保留独立版本。
            </SheetDescription>
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
            {isLoading && (
              <div className="flex items-center gap-2 py-8 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />正在加载版本…
              </div>
            )}
            {error && <p className="py-6 text-destructive">加载失败：{error.message}</p>}
            {!isLoading && !error && versions?.length === 0 && (
              <p className="py-8 text-center text-muted-foreground">
                生成或保存章节正文后，会自动创建版本。
              </p>
            )}
            <div className="space-y-3 py-4">
              {versions?.map((version) => {
                const isCurrent = version.version === currentVersion;
                const isRestoring =
                  restoreVersion.isPending && restoreVersion.variables === version.version;
                return (
                  <div key={version.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant={isCurrent ? 'default' : 'outline'}>v{version.version}</Badge>
                          <span className="font-medium">
                            {SOURCE_LABELS[version.generation_source ?? ''] ?? '版本快照'}
                          </span>
                          {isCurrent && <span className="text-xs text-muted-foreground">当前</span>}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                          <span>{version.word_count.toLocaleString()} 字</span>
                          <span>{new Date(version.created_at).toLocaleString('zh-CN')}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedVersion(version)}>
                          <Eye className="mr-1 h-4 w-4" />查看
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isCurrent || restoreVersion.isPending}
                          onClick={() => handleRestore(version.version)}
                        >
                          {isRestoring ? (
                            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                          ) : (
                            <RotateCcw className="mr-1 h-4 w-4" />
                          )}
                          恢复
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>

      <Dialog open={!!selectedVersion} onOpenChange={(open) => !open && setSelectedVersion(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>章节版本 v{selectedVersion?.version}</DialogTitle>
            <DialogDescription>
              {selectedVersion && `${SOURCE_LABELS[selectedVersion.generation_source ?? ''] ?? '版本快照'} · ${selectedVersion.word_count.toLocaleString()} 字`}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[65vh] rounded-md border p-5">
            <ReaderContent content={selectedVersion?.content} />
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
