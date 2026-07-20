'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Sparkles, Upload, Trash2, Plus, FileText } from 'lucide-react';
import { useAnalyzeManuscript, useImportNovel } from '@/hooks/use-novel';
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
import { MODELS, DEFAULT_MODEL } from '@/lib/constants';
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
import { toast } from 'sonner';

// Manuscripts at/above this length are split into chapters on the backend.
const CHAPTER_SPLIT_THRESHOLD = 20000;
const MIN_CHARS = 50;

export default function ImportProjectPage() {
  const router = useRouter();
  const analyze = useAnalyzeManuscript();
  const importNovel = useImportNovel();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [content, setContent] = useState('');
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [analysis, setAnalysis] = useState<NovelAnalysis | null>(null);

  const charCount = content.length;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setContent(String(reader.result ?? ''));
    reader.onerror = () => toast.error('文件读取失败');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAnalyze = async () => {
    if (charCount < MIN_CHARS) {
      toast.error(`请至少输入 ${MIN_CHARS} 个字的正文`);
      return;
    }
    try {
      const result = await analyze.mutateAsync({ content, model });
      setAnalysis(result);
      toast.success('分析完成，请核对下方信息');
    } catch (err) {
      toast.error('分析失败：' + (err as Error).message);
    }
  };

  const handleImport = async () => {
    if (!analysis) return;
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
        source_content: content,
      });
      toast.success('项目导入成功！');
      router.push(`/projects/${novel.id}`);
    } catch (err) {
      toast.error('导入失败：' + (err as Error).message);
    }
  };

  // --- editing helpers for the preview form ---
  const patch = (p: Partial<NovelAnalysis>) =>
    setAnalysis((a) => (a ? { ...a, ...p } : a));

  const patchCharacter = (i: number, p: Partial<ImportedCharacter>) =>
    setAnalysis((a) =>
      a ? { ...a, characters: a.characters.map((c, idx) => (idx === i ? { ...c, ...p } : c)) } : a,
    );
  const removeCharacter = (i: number) =>
    setAnalysis((a) => (a ? { ...a, characters: a.characters.filter((_, idx) => idx !== i) } : a));
  const addCharacter = () =>
    setAnalysis((a) =>
      a
        ? { ...a, characters: [...a.characters, { name: '', role: 'supporting', description: '' }] }
        : a,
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

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <Link href="/projects" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        返回项目列表
      </Link>

      {/* Step 1: manuscript input */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            导入全文
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            粘贴或上传已有的小说正文，AI 将自动分析题材、人物、世界观等上下文，帮你快速建立创作项目。
          </p>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="manuscript">小说正文</Label>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">{charCount.toLocaleString()} 字</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,text/plain"
                  className="hidden"
                  onChange={handleFile}
                />
                <Button type="button" variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-1" />
                  上传 .txt
                </Button>
              </div>
            </div>
            <Textarea
              id="manuscript"
              placeholder="在此粘贴小说全文..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={12}
              className="font-mono text-sm"
            />
            {charCount >= CHAPTER_SPLIT_THRESHOLD ? (
              <p className="text-xs text-muted-foreground">
                📚 检测到中长篇（≥ 2 万字），导入时将按章节自动切分入库。
              </p>
            ) : charCount > 0 ? (
              <p className="text-xs text-muted-foreground">
                📝 短篇篇幅（&lt; 2 万字），原文将作为项目资料随项目保存。
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">分析模型</Label>
              <Select value={model} onValueChange={(v) => setModel(v ?? DEFAULT_MODEL)}>
                <SelectTrigger className="w-48 h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODELS.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              onClick={handleAnalyze}
              disabled={analyze.isPending || charCount < MIN_CHARS}
              className="mt-auto"
            >
              <Sparkles className="h-4 w-4 mr-2" />
              {analyze.isPending ? 'AI 分析中...' : analysis ? '重新分析' : 'AI 分析'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Step 2: review & edit the analysis */}
      {analysis && (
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

            <Button
              type="button"
              className="w-full"
              onClick={handleImport}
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
