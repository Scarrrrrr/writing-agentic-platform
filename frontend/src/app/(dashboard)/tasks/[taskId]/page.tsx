'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Trash2, Plus, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useImportTask, useImportNovel } from '@/hooks/use-novel';
import {
  GENRES,
  GENRE_LABEL_MAP,
  CHARACTER_ROLES,
  WORLD_SETTING_CATEGORIES,
} from '@/types/novel';
import type {
  NovelAnalysis,
  ImportedCharacter,
  ImportedWorldSetting,
  CharacterRole,
  WorldSettingCategory,
} from '@/types/novel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageLoading } from '@/components/common/loading';

const CHAPTER_SPLIT_THRESHOLD = 20000;

export default function ImportTaskDetailPage() {
  const router = useRouter();
  const params = useParams();
  const taskId = String(params.taskId);

  const { data: task, isLoading, error } = useImportTask(taskId);
  const importNovel = useImportNovel();
  const [analysis, setAnalysis] = useState<NovelAnalysis | null>(null);
  const [seededTaskId, setSeededTaskId] = useState<string | null>(null);

  // Seed the editable form from the task's analysis result the first time it
  // arrives — done during render (React's "adjust state during render" pattern)
  // rather than in an effect to avoid a cascading re-render.
  if (task?.status === 'completed' && task.result && seededTaskId !== task.id) {
    setSeededTaskId(task.id);
    setAnalysis(task.result);
  }

  const handleCreate = async () => {
    if (!analysis || !task) return;
    if (!analysis.title.trim()) {
      toast.error('请填写作品标题');
      return;
    }
    try {
      const novel = await importNovel.mutateAsync({
        title: analysis.title.trim(),
        genre: analysis.genre,
        description: analysis.description.trim() || undefined,
        global_instructions: analysis.global_instructions.trim() || undefined,
        characters: analysis.characters,
        world_settings: analysis.world_settings,
        task_id: task.id,
      });
      toast.success('项目创建成功！');
      router.push(`/projects/${novel.id}`);
    } catch (err) {
      toast.error('创建失败：' + (err as Error).message);
    }
  };

  // --- editing helpers ---
  const patch = (p: Partial<NovelAnalysis>) => setAnalysis((a) => (a ? { ...a, ...p } : a));
  const patchCharacter = (i: number, p: Partial<ImportedCharacter>) =>
    setAnalysis((a) =>
      a ? { ...a, characters: a.characters.map((c, idx) => (idx === i ? { ...c, ...p } : c)) } : a,
    );
  const removeCharacter = (i: number) =>
    setAnalysis((a) => (a ? { ...a, characters: a.characters.filter((_, idx) => idx !== i) } : a));
  const addCharacter = () =>
    setAnalysis((a) =>
      a ? { ...a, characters: [...a.characters, { name: '', role: 'supporting', description: '' }] } : a,
    );
  const patchWorld = (i: number, p: Partial<ImportedWorldSetting>) =>
    setAnalysis((a) =>
      a ? { ...a, world_settings: a.world_settings.map((w, idx) => (idx === i ? { ...w, ...p } : w)) } : a,
    );
  const removeWorld = (i: number) =>
    setAnalysis((a) => (a ? { ...a, world_settings: a.world_settings.filter((_, idx) => idx !== i) } : a));
  const addWorld = () =>
    setAnalysis((a) =>
      a ? { ...a, world_settings: [...a.world_settings, { category: 'other', title: '', content: '' }] } : a,
    );

  const backLink = (
    <Link href="/tasks" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" />
      返回后台任务
    </Link>
  );

  if (isLoading) {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-6">
        {backLink}
        <PageLoading />
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-6">
        {backLink}
        <p className="text-destructive">加载失败：{error?.message ?? '任务不存在'}</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      {backLink}

      {/* Already converted into a project */}
      {task.novel_id && (
        <Card>
          <CardContent className="p-6 flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">该任务已创建为项目</p>
              <p className="mt-1 text-sm text-muted-foreground">你可以直接进入项目继续创作。</p>
            </div>
            <Link href={`/projects/${task.novel_id}`}>
              <Button>进入项目</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Still analyzing */}
      {(task.status === 'running' || task.status === 'pending') && (
        <Card>
          <CardContent className="p-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="font-medium">AI 正在分析全文...</p>
            <p className="text-sm text-muted-foreground">
              分析较为耗时，你可以离开本页面，稍后回到「后台任务」查看结果。
            </p>
          </CardContent>
        </Card>
      )}

      {/* Failed */}
      {task.status === 'failed' && (
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-destructive">
              <XCircle className="h-5 w-5" />
              <p className="font-medium">分析失败</p>
            </div>
            {task.error_message && (
              <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{task.error_message}</p>
            )}
            <Link href="/projects/import">
              <Button variant="outline">重新导入</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Completed — review & create */}
      {task.status === 'completed' && !task.novel_id && analysis && (
        <Card>
          <CardHeader>
            <CardTitle>核对分析结果</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="title">作品标题 *</Label>
                <Input id="title" value={analysis.title} onChange={(e) => patch({ title: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>题材</Label>
                <Select value={analysis.genre} onValueChange={(v) => patch({ genre: v ?? 'other' })}>
                  <SelectTrigger>
                    <SelectValue>{GENRE_LABEL_MAP[analysis.genre] ?? analysis.genre}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {GENRES.map((g) => (
                      <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">简介</Label>
              <Textarea
                id="description"
                value={analysis.description}
                onChange={(e) => patch({ description: e.target.value })}
                rows={2}
              />
            </div>

            {(analysis.tone || analysis.themes.length > 0 || analysis.synopsis) && (
              <div className="space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
                {analysis.synopsis && (
                  <p><span className="text-muted-foreground">剧情概要：</span>{analysis.synopsis}</p>
                )}
                {analysis.tone && (
                  <p><span className="text-muted-foreground">情绪基调：</span>{analysis.tone}</p>
                )}
                {analysis.themes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">主题：</span>
                    {analysis.themes.map((t) => (
                      <Badge key={t} variant="secondary">{t}</Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="instructions">全局创作指令</Label>
              <Textarea
                id="instructions"
                value={analysis.global_instructions}
                onChange={(e) => patch({ global_instructions: e.target.value })}
                rows={3}
              />
            </div>

            {/* Characters */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>人物 ({analysis.characters.length})</Label>
                <Button type="button" variant="ghost" size="sm" onClick={addCharacter}>
                  <Plus className="h-4 w-4 mr-1" />添加
                </Button>
              </div>
              {analysis.characters.map((c, i) => (
                <div key={i} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="姓名"
                      value={c.name}
                      onChange={(e) => patchCharacter(i, { name: e.target.value })}
                      className="flex-1"
                    />
                    <Select
                      value={c.role}
                      onValueChange={(v) => patchCharacter(i, { role: (v ?? 'supporting') as CharacterRole })}
                    >
                      <SelectTrigger className="w-24">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CHARACTER_ROLES.map((r) => (
                          <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeCharacter(i)}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                  <Textarea
                    placeholder="人物定位/简介"
                    value={c.description}
                    onChange={(e) => patchCharacter(i, { description: e.target.value })}
                    rows={2}
                  />
                </div>
              ))}
            </div>

            {/* World settings */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>世界观设定 ({analysis.world_settings.length})</Label>
                <Button type="button" variant="ghost" size="sm" onClick={addWorld}>
                  <Plus className="h-4 w-4 mr-1" />添加
                </Button>
              </div>
              {analysis.world_settings.map((w, i) => (
                <div key={i} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="设定名称"
                      value={w.title}
                      onChange={(e) => patchWorld(i, { title: e.target.value })}
                      className="flex-1"
                    />
                    <Select
                      value={w.category}
                      onValueChange={(v) => patchWorld(i, { category: (v ?? 'other') as WorldSettingCategory })}
                    >
                      <SelectTrigger className="w-28">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WORLD_SETTING_CATEGORIES.map((cat) => (
                          <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeWorld(i)}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                  <Textarea
                    placeholder="设定说明"
                    value={w.content}
                    onChange={(e) => patchWorld(i, { content: e.target.value })}
                    rows={2}
                  />
                </div>
              ))}
            </div>

            {task.source_char_count >= CHAPTER_SPLIT_THRESHOLD ? (
              <p className="text-xs text-muted-foreground">📚 原文 ≥ 2 万字，创建时将按章节切分入库。</p>
            ) : (
              <p className="text-xs text-muted-foreground">📝 原文将作为项目资料随项目保存。</p>
            )}

            <Button
              type="button"
              className="w-full"
              onClick={handleCreate}
              disabled={importNovel.isPending}
            >
              {importNovel.isPending ? '创建中...' : '创建项目'}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
