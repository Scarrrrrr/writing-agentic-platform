'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import { Sparkles, Save, Wand2, Loader2, Feather } from 'lucide-react';
import { toast } from 'sonner';
import { useNovel } from '@/hooks/use-novel';
import {
  useShortStory,
  useAiDesign,
  useSaveDesign,
  useGenerateShortStory,
} from '@/hooks/use-short-story';
import { useSSE } from '@/hooks/use-sse';
import type { SSEEvent } from '@/types/api';
import type { StoryBeat, SaveDesignDTO } from '@/types/short-story';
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

const NODE_LABELS: Record<string, string> = {
  write_story: '撰写正文',
  critique_story: '质量审校',
  revise_story: '修订润色',
  save_version: '保存成稿',
};

export default function ShortStoryWorkspacePage() {
  const params = useParams();
  const novelId = params.novelId as string;

  const { data: novel, isLoading: novelLoading } = useNovel(novelId);
  const { data: design, isLoading: designLoading, refetch } = useShortStory(novelId);
  const aiDesign = useAiDesign(novelId);
  const saveDesign = useSaveDesign(novelId);
  const generate = useGenerateShortStory(novelId);

  const [premise, setPremise] = useState('');
  const [form, setForm] = useState<BlueprintForm>(EMPTY_FORM);

  // Generation params
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [temperature, setTemperature] = useState(DEFAULT_TEMPERATURE);

  // Generation streaming state
  const [taskId, setTaskId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [body, setBody] = useState('');
  const [activeNode, setActiveNode] = useState<string | null>(null);
  const [doneNodes, setDoneNodes] = useState<string[]>([]);
  const bodyRef = useRef<HTMLDivElement>(null);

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
    if (design.content && !streaming) setBody(design.content);
  }

  useEffect(() => {
    if (streaming && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [body, streaming]);

  const handleSSE = (event: SSEEvent) => {
    const data = event.data as Record<string, unknown>;
    switch (event.type) {
      case 'token':
        setBody((prev) => prev + String(data.text ?? ''));
        break;
      case 'node_start':
        setActiveNode(String(data.node ?? ''));
        break;
      case 'node_complete':
        setDoneNodes((prev) => {
          const n = String(data.node ?? '');
          return prev.includes(n) ? prev : [...prev, n];
        });
        break;
      case 'complete':
        setStreaming(false);
        setActiveNode(null);
        setTaskId(null);
        toast.success('短篇生成完成！');
        refetch();
        break;
      case 'error':
        setStreaming(false);
        setActiveNode(null);
        setTaskId(null);
        toast.error('生成失败：' + String(data.message ?? '未知错误'));
        break;
    }
  };

  useSSE({
    url: taskId ? `/generation/tasks/${taskId}/stream` : '',
    onEvent: handleSSE,
    enabled: !!taskId,
  });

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
    setBody('');
    setDoneNodes([]);
    setActiveNode(null);
    setStreaming(true);
    try {
      const task = await generate.mutateAsync({ auto_revise: true, model, temperature });
      setTaskId(task.id);
    } catch (err) {
      setStreaming(false);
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
            <Button onClick={handleGenerate} disabled={streaming || !form.logline}>
              {streaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span className="ml-1">{streaming ? '生成中…' : '一键成文'}</span>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* 生成参数 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">模型</Label>
                <Select value={model} onValueChange={(v) => setModel(v ?? DEFAULT_MODEL)} disabled={streaming}>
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
                  disabled={streaming}
                  className="w-full"
                />
              </div>
            </div>

            {/* 节点进度 */}
            {(streaming || doneNodes.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {['write_story', 'critique_story', 'revise_story', 'save_version'].map((node) => {
                  const done = doneNodes.includes(node);
                  const active = activeNode === node;
                  return (
                    <Badge
                      key={node}
                      variant={done ? 'default' : active ? 'secondary' : 'outline'}
                      className={active ? 'animate-pulse' : ''}
                    >
                      {active && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                      {NODE_LABELS[node] ?? node}
                    </Badge>
                  );
                })}
              </div>
            )}

            {/* 评分 */}
            {critique && !streaming && (
              <div className="grid grid-cols-5 gap-2 text-center">
                <Score label="综合" value={critique.overall_score} />
                <Score label="立意" value={critique.theme_score} />
                <Score label="结构" value={critique.structure_score} />
                <Score label="文笔" value={critique.prose_score} />
                <Score label="冲击" value={critique.impact_score} />
              </div>
            )}

            <div
              ref={bodyRef}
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
