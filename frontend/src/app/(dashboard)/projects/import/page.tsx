'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Sparkles, Upload, FileText } from 'lucide-react';
import { useCreateImportTask } from '@/hooks/use-novel';
import { MODELS, DEFAULT_MODEL } from '@/lib/constants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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

// Manuscripts at/above this length are split into chapters on the backend.
const CHAPTER_SPLIT_THRESHOLD = 20000;
const MIN_CHARS = 50;

export default function ImportProjectPage() {
  const router = useRouter();
  const createTask = useCreateImportTask();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [content, setContent] = useState('');
  const [model, setModel] = useState(DEFAULT_MODEL);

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

  const handleSubmit = async () => {
    if (charCount < MIN_CHARS) {
      toast.error(`请至少输入 ${MIN_CHARS} 个字的正文`);
      return;
    }
    try {
      await createTask.mutateAsync({ content, model });
      toast.success('已提交后台分析，可在「后台任务」中查看进度');
      router.push('/tasks');
    } catch (err) {
      toast.error('提交失败：' + (err as Error).message);
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <Link href="/projects" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        返回项目列表
      </Link>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            导入全文
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            粘贴或上传已有的小说正文，提交后 AI 将在<strong>后台</strong>分析题材、人物、世界观等上下文。
            分析较为耗时，提交后你可以离开本页面，稍后在「后台任务」中查看结果并创建项目。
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
              rows={14}
              className="font-mono text-sm"
            />
            {charCount >= CHAPTER_SPLIT_THRESHOLD ? (
              <p className="text-xs text-muted-foreground">
                📚 检测到中长篇（≥ 2 万字），创建项目时将按章节自动切分入库。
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
              onClick={handleSubmit}
              disabled={createTask.isPending || charCount < MIN_CHARS}
              className="mt-auto"
            >
              <Sparkles className="h-4 w-4 mr-2" />
              {createTask.isPending ? '提交中...' : '开始后台分析'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
