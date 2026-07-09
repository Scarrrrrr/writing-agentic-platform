'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, BookText, CheckCircle2, FlaskConical, Quote } from 'lucide-react';
import { api } from '@/lib/api-client';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { EmptyState } from '@/components/common/empty-state';
import { PageLoading } from '@/components/common/loading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress, ProgressLabel } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { useNovel } from '@/hooks/use-novel';
import type { StyleProfile } from '@/types/api';

const fingerprintLabels: Record<string, string> = {
  avg_sentence_length: '平均句长',
  avg_paragraph_length: '平均段长',
  vocabulary_richness: '词汇丰富度',
  dialogue_ratio: '对话占比',
  description_ratio: '描写占比',
  narrative_perspective: '叙事视角',
  tone: '情绪基调',
  rhetoric_preferences: '修辞偏好',
  top_keywords: '高频词',
  pacing: '节奏',
};

const statusLabels: Record<StyleProfile['analysis_status'], string> = {
  pending: '待分析',
  processing: '分析中',
  completed: '已完成',
  failed: '失败',
};

function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.join('、');
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2);
  if (typeof value === 'object' && value) return Object.entries(value).map(([key, item]) => `${key}: ${String(item)}`).join('；');
  return String(value ?? '-');
}

export default function StyleAnalysisPage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const { data: novel } = useNovel(novelId);

  const { data: profile, isLoading, error } = useQuery({
    queryKey: ['style-profile', novelId],
    queryFn: () => api.styles.profile(novelId),
    enabled: !!novelId,
  });

  if (isLoading) return <PageLoading />;

  const fingerprint = profile?.style_fingerprint ?? {};
  const fingerprintEntries = Object.entries(fingerprint);
  const sampleProgress = Math.min(((profile?.sample_count ?? 0) / 3) * 100, 100);

  return (
    <div className="space-y-6 p-6">
      <AppBreadcrumb items={[
        { label: '我的作品', href: '/projects' },
        { label: novel?.title || '', href: `/projects/${novelId}` },
        { label: '文风管理', href: `/projects/${novelId}/style` },
        { label: '分析结果' },
      ]} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">文风分析</h1>
          <p className="text-sm text-muted-foreground">风格指纹、样本覆盖和 few-shot 示例</p>
        </div>
        <Link href={`/projects/${novelId}/style`}>
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
            返回文风管理
          </Button>
        </Link>
      </div>

      {error && (
        <EmptyState
          icon={<AlertCircle className="h-12 w-12 text-muted-foreground/60" />}
          title="暂无文风分析"
          description="上传至少 3 份文风样本并触发分析后，这里会展示风格指纹。"
          action={{ label: '去上传样本', onClick: () => window.location.href = `/projects/${novelId}/style` }}
        />
      )}

      {profile && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FlaskConical className="h-4 w-4" />
                  分析状态
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Badge variant={profile.analysis_status === 'completed' ? 'default' : 'secondary'}>
                  {statusLabels[profile.analysis_status]}
                </Badge>
                {profile.error_message && <p className="mt-3 text-sm text-destructive">{profile.error_message}</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookText className="h-4 w-4" />
                  样本覆盖
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Progress value={sampleProgress}>
                  <ProgressLabel>{profile.sample_count} / 3 份样本</ProgressLabel>
                  <span className="ml-auto text-sm text-muted-foreground tabular-nums">{Math.round(sampleProgress)}%</span>
                </Progress>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CheckCircle2 className="h-4 w-4" />
                  更新时间
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm">{new Date(profile.updated_at).toLocaleString()}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">风格指纹</CardTitle>
            </CardHeader>
            <CardContent>
              {fingerprintEntries.length === 0 ? (
                <p className="text-sm text-muted-foreground">分析完成后将展示句长、叙事视角、节奏、修辞偏好等指标。</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {fingerprintEntries.map(([key, value]) => (
                    <div key={key} className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">{fingerprintLabels[key] ?? key}</p>
                      <p className="mt-1 text-sm font-medium">{formatValue(value)}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Quote className="h-4 w-4" />
                Few-shot 示例
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {profile.few_shot_examples.length === 0 && <p className="text-sm text-muted-foreground">暂无示例。</p>}
              {profile.few_shot_examples.map((example, index) => (
                <div key={index} className="space-y-3">
                  {index > 0 && <Separator />}
                  <div className="space-y-2">
                    <Badge variant="secondary">示例 {index + 1}</Badge>
                    <p className="text-sm leading-7 text-muted-foreground">{formatValue(example)}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
