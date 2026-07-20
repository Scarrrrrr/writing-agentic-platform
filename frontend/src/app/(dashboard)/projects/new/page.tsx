'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useCreateNovel } from '@/hooks/use-novel';
import { GENRES, GENRE_LABEL_MAP, WORK_TYPES } from '@/types/novel';
import type { CreateNovelDTO, WorkType } from '@/types/novel';
import { cn } from '@/lib/utils';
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
import { toast } from 'sonner';

export default function NewProjectPage() {
  const router = useRouter();
  const createNovel = useCreateNovel();
  const [form, setForm] = useState({
    title: '',
    work_type: 'long' as WorkType,
    description: '',
    genre: '',
    global_instructions: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('请输入小说标题');
      return;
    }
    try {
      const payload: CreateNovelDTO = {
        title: form.title.trim(),
        work_type: form.work_type,
        description: form.description.trim() || undefined,
        genre: form.genre || undefined,
        global_instructions: form.global_instructions.trim() || undefined,
      };
      const novel = await createNovel.mutateAsync(payload);
      toast.success('项目创建成功！');
      // Short stories go straight to the one-shot workspace.
      router.push(form.work_type === 'short' ? `/projects/${novel.id}/short-story` : `/projects/${novel.id}`);
    } catch (err) {
      toast.error('创建失败：' + (err as Error).message);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <Link href="/projects" className="flex items-center gap-2 text-sm text-muted-foreground mb-6 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        返回项目列表
      </Link>

      <Card>
        <CardHeader>
          <CardTitle>创建新小说项目</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label>作品类型 *</Label>
              <div className="grid grid-cols-2 gap-3">
                {WORK_TYPES.map((wt) => (
                  <button
                    key={wt.value}
                    type="button"
                    onClick={() => setForm({ ...form, work_type: wt.value })}
                    className={cn(
                      'rounded-lg border p-4 text-left transition-colors',
                      form.work_type === wt.value
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'hover:bg-accent'
                    )}
                  >
                    <div className="font-medium">{wt.label}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{wt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="title">{form.work_type === 'short' ? '短篇标题 *' : '小说标题 *'}</Label>
              <Input
                id="title"
                placeholder="请输入小说标题"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">简介</Label>
              <Textarea
                id="description"
                placeholder="一句话描述你的小说..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label>题材</Label>
              <Select value={form.genre} onValueChange={(v) => setForm({ ...form, genre: v ?? '' })}>
                <SelectTrigger>
                  <SelectValue placeholder="选择题材（可选）">
                    {form.genre ? GENRE_LABEL_MAP[form.genre] ?? form.genre : undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {GENRES.map((g) => (
                    <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="instructions">全局创作指令</Label>
              <Textarea
                id="instructions"
                placeholder="为 AI 设定全局创作规则，如叙事风格、禁忌内容等..."
                value={form.global_instructions}
                onChange={(e) => setForm({ ...form, global_instructions: e.target.value })}
                rows={4}
              />
            </div>

            <Button type="submit" className="w-full" disabled={createNovel.isPending}>
              {createNovel.isPending ? '创建中...' : '创建项目'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
