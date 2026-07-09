'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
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
import { useNovel } from '@/hooks/use-novel';
import type { StyleSample } from '@/types/api';

export default function StylePage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const queryClient = useQueryClient();
  const { data: novel } = useNovel(novelId);

  const { data: samples, isLoading } = useQuery({
    queryKey: ['style-samples', novelId],
    queryFn: () => api.styles.samples(novelId),
    enabled: !!novelId,
  });

  const { data: profile } = useQuery({
    queryKey: ['style-profile', novelId],
    queryFn: () => api.styles.profile(novelId),
    enabled: !!novelId,
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [sampleContent, setSampleContent] = useState('');
  const [sampleTitle, setSampleTitle] = useState('');

  const uploadMutation = useMutation({
    mutationFn: () => api.styles.uploadSample(novelId, { content: sampleContent, title: sampleTitle || undefined }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['style-samples', novelId] }); toast.success('样本已上传'); setDialogOpen(false); setSampleContent(''); setSampleTitle(''); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.styles.deleteSample(novelId, id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['style-samples', novelId] }); toast.success('已删除'); setDeleteId(null); },
  });

  const analyzeMutation = useMutation({
    mutationFn: () => api.styles.analyze(novelId),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['style-profile', novelId] }); toast.success('分析已启动'); },
  });

  if (isLoading) return <PageLoading />;

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[
        { label: '我的作品', href: '/projects' },
        { label: novel?.title || '', href: `/projects/${novelId}` },
        { label: '文风管理' },
      ]} />

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">文风管理</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => analyzeMutation.mutate()} disabled={!samples?.length || analyzeMutation.isPending}>
            <FlaskConical className="h-4 w-4 mr-2" />
            {analyzeMutation.isPending ? '分析中...' : '分析文风'}
          </Button>
          <Link href={`/projects/${novelId}/style/analysis`}>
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
              <Badge variant={profile.analysis_status === 'completed' ? 'default' : 'secondary'} className="ml-2">
                {profile.analysis_status === 'completed' ? '已完成' : profile.analysis_status === 'processing' ? '分析中' : '待分析'}
              </Badge>
            </CardTitle>
          </CardHeader>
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
