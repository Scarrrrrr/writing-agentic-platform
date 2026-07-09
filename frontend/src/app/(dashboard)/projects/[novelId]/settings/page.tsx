'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useNovel, useUpdateNovel } from '@/hooks/use-novel';
import { GENRES, NOVEL_STATUS_MAP } from '@/types/novel';
import type { Novel } from '@/types/novel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { PageLoading } from '@/components/common/loading';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';

export default function ProjectSettingsPage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const { data: novel, isLoading } = useNovel(novelId);
  const updateNovel = useUpdateNovel(novelId);

  if (isLoading) return <PageLoading />;
  if (!novel) return null;

  return (
    <ProjectSettingsForm
      key={`${novel.id}-${novel.updated_at}`}
      novel={novel}
      novelId={novelId}
      isPending={updateNovel.isPending}
      onSave={(data) => updateNovel.mutateAsync(data)}
    />
  );
}

interface ProjectSettingsFormProps {
  novel: Novel;
  novelId: string;
  isPending: boolean;
  onSave: (data: Partial<Novel>) => Promise<Novel>;
}

function ProjectSettingsForm({ novel, novelId, isPending, onSave }: ProjectSettingsFormProps) {
  const [form, setForm] = useState({
    title: novel.title,
    description: novel.description || '',
    genre: novel.genre || '',
    status: novel.status as string,
    global_instructions: novel.global_instructions || '',
  });

  const handleSave = async () => {
    try {
      await onSave({
        title: form.title,
        description: form.description || undefined,
        genre: form.genre || undefined,
        status: form.status as Novel['status'],
        global_instructions: form.global_instructions || undefined,
      });
      toast.success('设置已保存');
    } catch (err) {
      toast.error('保存失败：' + (err as Error).message);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <AppBreadcrumb items={[
        { label: '我的作品', href: '/projects' },
        { label: novel?.title || '', href: `/projects/${novelId}` },
        { label: '项目设置' },
      ]} />

      <h1 className="text-2xl font-bold">项目设置</h1>

      <Card>
        <CardHeader>
          <CardTitle>基本信息</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>小说标题</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>简介</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>题材</Label>
              <Select value={form.genre} onValueChange={(v) => setForm({ ...form, genre: v ?? '' })}>
                <SelectTrigger><SelectValue placeholder="选择题材" /></SelectTrigger>
                <SelectContent>
                  {GENRES.map((g) => <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>状态</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v ?? '' })}>
                <SelectTrigger><SelectValue placeholder="选择状态" /></SelectTrigger>
                <SelectContent>
                  {Object.entries(NOVEL_STATUS_MAP).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>全局创作指令</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label>AI 创作规则</Label>
          <Textarea
            value={form.global_instructions}
            onChange={(e) => setForm({ ...form, global_instructions: e.target.value })}
            placeholder="设定全局创作规则，如叙事风格、禁忌内容、角色一致性要求等..."
            rows={6}
          />
        </CardContent>
      </Card>

      <Separator />

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={isPending}>
          {isPending ? '保存中...' : '保存设置'}
        </Button>
      </div>
    </div>
  );
}
