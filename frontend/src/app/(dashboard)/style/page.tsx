'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Upload, FlaskConical, ChartNoAxesCombined } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { PageLoading } from '@/components/common/loading';
import { EmptyState } from '@/components/common/empty-state';
import { toast } from 'sonner';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import type { StyleProfile, StyleSample } from '@/types/api';

// Mirrors MIN_SAMPLES_FOR_ANALYSIS in the backend style service.
const MIN_SAMPLES = 3;

const STATUS_LABELS: Record<StyleProfile['analysis_status'], string> = {
  pending: '待分析',
  processing: '分析中',
  completed: '已完成',
  failed: '失败',
};

export default function StylePage() {
  const queryClient = useQueryClient();

  const { data: samples, isLoading } = useQuery({
    queryKey: ['style-samples'],
    queryFn: () => api.styles.samples(),
  });

  const { data: profile } = useQuery({
    queryKey: ['style-profile'],
    queryFn: () => api.styles.profile(),
    // Analysis runs in the background; poll until it lands.
    refetchInterval: (query) =>
      query.state.data?.analysis_status === 'processing' ? 3000 : false,
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [sampleContent, setSampleContent] = useState('');
  const [sampleTitle, setSampleTitle] = useState('');

  const uploadMutation = useMutation({
    mutationFn: () => api.styles.uploadSample({ content: sampleContent, title: sampleTitle || undefined }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['style-samples'] }); toast.success('样本已上传'); setDialogOpen(false); setSampleContent(''); setSampleTitle(''); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.styles.deleteSample(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['style-samples'] }); toast.success('已删除'); setDeleteId(null); },
  });

  const analyzeMutation = useMutation({
    mutationFn: () => api.styles.analyze(),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['style-profile'] }); toast.success('文风分析已开始，完成后会自动更新'); },
  });

  const isAnalyzing = analyzeMutation.isPending || profile?.analysis_status === 'processing';

  if (isLoading) return <PageLoading />;

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[
        { label: '文风管理' },
      ]} />

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">文风管理</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => analyzeMutation.mutate()}
            disabled={(samples?.length ?? 0) < MIN_SAMPLES || isAnalyzing}
            title={(samples?.length ?? 0) < MIN_SAMPLES ? `至少需要 ${MIN_SAMPLES} 份样本才能分析` : undefined}
          >
            <FlaskConical className="h-4 w-4 mr-2" />
            {isAnalyzing ? '分析中...' : '分析文风'}
          </Button>
          <Link href="/style/analysis">
            <Button variant="outline">
              <ChartNoAxesCombined className="h-4 w-4 mr-2" />
              分析结果
            </Button>
          </Link>
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />上传样本
          </Button>
        </div>
      </div>

      {profile && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              风格分析状态
              <Badge
                variant={
                  profile.analysis_status === 'completed'
                    ? 'default'
                    : profile.analysis_status === 'failed'
                      ? 'destructive'
                      : 'secondary'
                }
                className="ml-2"
              >
                {STATUS_LABELS[profile.analysis_status]}
              </Badge>
            </CardTitle>
          </CardHeader>
          {profile.analysis_status === 'processing' && (
            <CardContent>
              <p className="text-sm text-muted-foreground">
                AI 正在分析你的写作样本，这通常需要几十秒，完成后本页会自动更新。
              </p>
            </CardContent>
          )}
          {profile.analysis_status === 'failed' && (
            <CardContent>
              <p className="text-sm text-destructive">{profile.error_message || '分析失败，请重试。'}</p>
            </CardContent>
          )}
          {profile.analysis_status === 'completed' && (
            <CardContent>
              <pre className="text-xs bg-muted p-3 rounded-md overflow-auto max-h-48">
                {JSON.stringify(profile.style_fingerprint, null, 2)}
              </pre>
            </CardContent>
          )}
        </Card>
      )}

      {samples?.length === 0 && (
        <EmptyState title="暂无文风样本" description="上传文风样本帮助 AI 学习你的写作风格" action={{ label: '上传样本', onClick: () => setDialogOpen(true) }} />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {samples?.map((sample: StyleSample) => (
          <Card key={sample.id}>
            <CardContent className="p-4 space-y-2">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">{sample.title || '手动输入'}</p>
                  <p className="text-xs text-muted-foreground">{new Date(sample.created_at).toLocaleDateString()}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDeleteId(sample.id)}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
              <p className="text-sm line-clamp-4">{sample.content}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>上传文风样本</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>标题（可选）</Label>
              <Input value={sampleTitle} onChange={(e) => setSampleTitle(e.target.value)} placeholder="如：某位作家的作品片段" />
            </div>
            <div className="space-y-2">
              <Label>样本内容 *</Label>
              <Textarea value={sampleContent} onChange={(e) => setSampleContent(e.target.value)} rows={10} placeholder="粘贴文风样本文本..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={() => uploadMutation.mutate()} disabled={!sampleContent || uploadMutation.isPending}>
              <Upload className="h-4 w-4 mr-2" />
              {uploadMutation.isPending ? '上传中...' : '上传'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除这个文风样本吗？</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)}>删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
