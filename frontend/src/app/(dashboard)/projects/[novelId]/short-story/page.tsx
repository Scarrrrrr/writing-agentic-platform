'use client';

import { useCallback, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { Sparkles, Save, Wand2, Loader2, Feather, ListChecks } from 'lucide-react';
import { toast } from 'sonner';
import { useNovel } from '@/hooks/use-novel';
import { useSSE } from '@/hooks/use-sse';
import type { SSEEvent } from '@/types/api';
import {
  useShortStory,
  useAiDesign,
  useSaveDesign,
  useGenerateShortStory,
} from '@/hooks/use-short-story';
import { useGenerationTasks } from '@/hooks/use-generation';
import type { StoryBeat, SaveDesignDTO } from '@/types/short-story';
import { SHORT_STORY_NODE_MAP } from '@/types/generation';
import { GENRE_LABEL_MAP } from '@/types/novel';
import { MODELS, DEFAULT_MODEL, DEFAULT_TEMPERATURE } from '@/lib/constants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageLoading } from '@/components/common/loading';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { ShortStoryVersionHistory } from '@/components/short-story/short-story-version-history';

type BlueprintForm = {
  logline: string;
  theme: string;
  tone: string;
  central_conflict: string;
  protagonist: string;
  setting: string;
  ending: string;
  target_word_count: string;
  structure: StoryBeat[];
};

const EMPTY_FORM: BlueprintForm = {
  logline: '',
  theme: '',
  tone: '',
  central_conflict: '',
  protagonist: '',
  setting: '',
  ending: '',
  target_word_count: '',
  structure: [],
};

export default function ShortStoryWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const novelId = params.novelId as string;

  const queryClient = useQueryClient();
  const { data: novel, isLoading: novelLoading } = useNovel(novelId);
  const { data: design, isLoading: designLoading } = useShortStory(novelId);
  // SSE is the progress channel; polling only resumes if that connection breaks.
  const [streamBroken, setStreamBroken] = useState(false);
  const { data: generationTasks } = useGenerationTasks(
    { task_type: 'short_story', novel_id: novelId },
    { poll: streamBroken },
  );
  const aiDesign = useAiDesign(novelId);
  const saveDesign = useSaveDesign(novelId);
  const generate = useGenerateShortStory(novelId);

  const [premise, setPremise] = useState('');
  const [form, setForm] = useState<BlueprintForm>(EMPTY_FORM);

  // Generation params
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [temperature, setTemperature] = useState(DEFAULT_TEMPERATURE);

  const [body, setBody] = useState('');
  const activeTask = generationTasks?.find((task) =>
    task.status === 'pending' || task.status === 'running' || task.status === 'interrupted'
  );

  // The backend publishes node-level progress only — the finished body is read
  // back from the database, never replayed token by token over this stream.
  const [stage, setStage] = useState<string | null>(null);
  const handleStreamEvent = useCallback(
    (event: SSEEvent) => {
      const data = event.data as { node?: string; message?: string } | undefined;
      switch (event.type) {
        case 'node_start':
          setStage(data?.node ?? null);
          break;
        case 'complete':
          setStage(null);
          setStreamBroken(false);
          queryClient.invalidateQueries({ queryKey: ['generation-tasks'] });
          queryClient.invalidateQueries({ queryKey: ['short-story', novelId] });
          queryClient.invalidateQueries({ queryKey: ['short-story-versions', novelId] });
          toast.success('正文已生成');
          break;
        case 'error':
          setStage(null);
          queryClient.invalidateQueries({ queryKey: ['generation-tasks'] });
          toast.error(data?.message ?? '生成失败');
          break;
      }
    },
    [novelId, queryClient],
  );

  useSSE({
    url: `/generation/tasks/${activeTask?.id}/stream`,
    onEvent: handleStreamEvent,
    onError: () => setStreamBroken(true),
    enabled: !!activeTask?.id,
    autoReconnect: true,
  });

  // Re-hydrate the blueprint form from the server design during render whenever
  // it changes (keyed on updated_at — covers initial load, AI design, and save).
  // This is React's "adjusting state on prop change" pattern; doing it in an
  // effect would trigger cascading renders.
  const [hydratedFrom, setHydratedFrom] = useState<string | null>(null);
  if (design && design.updated_at !== hydratedFrom) {
    setHydratedFrom(design.updated_at);
    setForm({
      logline: design.logline ?? '',
      theme: design.theme ?? '',
      tone: design.tone ?? '',
      central_conflict: design.central_conflict ?? '',
      protagonist: design.protagonist ?? '',
      setting: design.setting ?? '',
      ending: design.ending ?? '',
      target_word_count: design.target_word_count ? String(design.target_word_count) : '',
      structure: Array.isArray(design.structure) ? design.structure : [],
    });
    if (design.content) setBody(design.content);
  }

  const buildPayload = (): SaveDesignDTO => ({
    logline: form.logline || null,
    theme: form.theme || null,
    tone: form.tone || null,
    central_conflict: form.central_conflict || null,
    protagonist: form.protagonist || null,
    setting: form.setting || null,
    ending: form.ending || null,
    target_word_count: form.target_word_count ? Number(form.target_word_count) : null,
    structure: form.structure,
  });

  const handleAiDesign = async () => {
    if (!premise.trim()) {
      toast.error('请先输入故事创意');
      return;
    }
    try {
      await aiDesign.mutateAsync({
        premise: premise.trim(),
        genre: novel?.genre,
        tone: form.tone || null,
        target_word_count: form.target_word_count ? Number(form.target_word_count) : null,
        model,
      });
      toast.success('已生成故事蓝图');
    } catch (err) {
      toast.error('生成蓝图失败：' + (err as Error).message);
    }
  };

  const handleSave = async () => {
    try {
      await saveDesign.mutateAsync(buildPayload());
      toast.success('设计已保存');
    } catch (err) {
      toast.error('保存失败：' + (err as Error).message);
    }
  };

  const handleGenerate = async () => {
    // Persist the latest blueprint first so the agent writes from what's on screen.
    try {
      await saveDesign.mutateAsync(buildPayload());
    } catch (err) {
      toast.error('保存设计失败：' + (err as Error).message);
      return;
    }
    try {
      setStreamBroken(false); // give SSE a fresh chance on the new task
      await generate.mutateAsync({ auto_revise: true, model, temperature });
      toast.success('已提交后台生成，你可以继续处理其他内容');
      router.push('/tasks');
    } catch (err) {
      toast.error('启动生成失败：' + (err as Error).message);
    }
  };

  if (novelLoading || designLoading) return <PageLoading />;
  if (!novel) return <div className="p-6">项目未找到</div>;

  const critique = design?.critique;
  const updateBeat = (idx: number, value: string) => {
    setForm((f) => ({
      ...f,
      structure: f.structure.map((b, i) => (i === idx ? { ...b, summary: value } : b)),
    }));
  };

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb
        items={[{ label: '我的作品', href: '/projects' }, { label: novel.title, href: `/projects/${novelId}` }, { label: '短篇工作台' }]}
      />

      <div className="flex items-center gap-3">
        <Feather className="h-6 w-6" />
        <h1 className="text-2xl font-bold">{novel.title}</h1>
        <Badge>短篇</Badge>
        {novel.genre && <Badge variant="outline">{GENRE_LABEL_MAP[novel.genre] ?? novel.genre}</Badge>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* === 故事设计 === */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wand2 className="h-4 w-4" /> 故事设计
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="premise">创意点子</Label>
              <div className="flex gap-2">
                <Input
                  id="premise"
                  placeholder="用一句话描述你的故事创意..."
                  value={premise}
                  onChange={(e) => setPremise(e.target.value)}
                />
                <Button onClick={handleAiDesign} disabled={aiDesign.isPending} className="shrink-0">
                  {aiDesign.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  <span className="ml-1">AI 生成蓝图</span>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">短篇贵在单一立意与紧凑结构，AI 会据此设计 logline、冲突、人物与起承转合。</p>
            </div>

            <Separator />

            <Field label="一句话故事 (logline)" value={form.logline} onChange={(v) => setForm({ ...form, logline: v })} />
            <Field label="立意 / 主题" value={form.theme} onChange={(v) => setForm({ ...form, theme: v })} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="情绪基调" value={form.tone} onChange={(v) => setForm({ ...form, tone: v })} single />
              <div className="space-y-2">
                <Label>目标字数</Label>
                <Input
                  type="number"
                  placeholder="如 4000"
                  value={form.target_word_count}
                  onChange={(e) => setForm({ ...form, target_word_count: e.target.value })}
                />
              </div>
            </div>
            <Field label="核心冲突" value={form.central_conflict} onChange={(v) => setForm({ ...form, central_conflict: v })} />
            <Field label="主角小传" value={form.protagonist} onChange={(v) => setForm({ ...form, protagonist: v })} />
            <Field label="背景设定" value={form.setting} onChange={(v) => setForm({ ...form, setting: v })} />

            {form.structure.length > 0 && (
              <div className="space-y-2">
                <Label>场景节拍（起承转合）</Label>
                <div className="space-y-2">
                  {form.structure.map((beat, idx) => (
                    <div key={idx} className="rounded-md border p-2">
                      <div className="text-xs font-medium text-muted-foreground mb-1">{beat.beat || `节拍 ${idx + 1}`}</div>
                      <Textarea
                        rows={2}
                        value={beat.summary ?? ''}
                        onChange={(e) => updateBeat(idx, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Field label="结局与反转" value={form.ending} onChange={(v) => setForm({ ...form, ending: v })} />

            <div className="flex justify-end">
              <Button variant="outline" onClick={handleSave} disabled={saveDesign.isPending}>
                <Save className="h-4 w-4 mr-1" /> 保存设计
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* === 成文 === */}
        <Card className="h-fit">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Feather className="h-4 w-4" /> 正文成稿
            </CardTitle>
            <Button onClick={handleGenerate} disabled={!!activeTask || generate.isPending || !form.logline}>
              {activeTask || generate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span className="ml-1">{activeTask ? '后台生成中…' : generate.isPending ? '提交中…' : '一键成文'}</span>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* 生成参数 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">模型</Label>
                <Select value={model} onValueChange={(v) => setModel(v ?? DEFAULT_MODEL)} disabled={!!activeTask}>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MODELS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">温度：{temperature.toFixed(1)}</Label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  disabled={!!activeTask}
                  className="w-full"
                />
              </div>
            </div>

            {activeTask && (
              <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/30 p-3 text-sm">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>
                    {stage ? `${SHORT_STORY_NODE_MAP[stage] ?? stage}…` : '正文正在后台生成'}
                    ，离开本页面不会中断。
                  </span>
                </div>
                <Link href="/tasks">
                  <Button size="sm" variant="outline">
                    <ListChecks className="mr-1 h-4 w-4" />查看任务
                  </Button>
                </Link>
              </div>
            )}

            {/* 评分 */}
            {critique && !activeTask && (
              <div className="grid grid-cols-5 gap-2 text-center">
                <Score label="综合" value={critique.overall_score} />
                <Score label="立意" value={critique.theme_score} />
                <Score label="结构" value={critique.structure_score} />
                <Score label="文笔" value={critique.prose_score} />
                <Score label="冲击" value={critique.impact_score} />
              </div>
            )}

            <div
              className="max-h-[60vh] overflow-auto rounded-md border bg-muted/30 p-4 whitespace-pre-wrap text-sm leading-relaxed"
            >
              {body || <span className="text-muted-foreground">点击「一键成文」，AI 将根据设计蓝图一次性写出完整短篇。</span>}
            </div>
            {body && (
              <p className="text-right text-xs text-muted-foreground">{body.length} 字</p>
            )}
          </CardContent>
        </Card>
      </div>

      <ShortStoryVersionHistory
        novelId={novelId}
        currentVersion={design?.current_version ?? 0}
      />
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  single,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  single?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {single ? (
        <Input value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

function Score({ label, value }: { label: string; value?: number }) {
  const pct = value != null ? Math.round(value * 100) : null;
  return (
    <div className="rounded-md border p-2">
      <p className="text-lg font-bold">{pct != null ? pct : '—'}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
