'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageLoading } from '@/components/common/loading';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';

export default function UsagePage() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ['usage-stats'],
    queryFn: () => api.usage.stats(),
  });

  if (isLoading) return <PageLoading />;

  const today = new Date().toISOString().slice(0, 10);
  const todayUsage = stats?.daily_breakdown?.find((d) => d.date === today);
  const todayTokens = todayUsage ? todayUsage.prompt_tokens + todayUsage.completion_tokens : 0;

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[{ label: '用量统计' }]} />

      <h1 className="text-2xl font-bold">用量统计</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold">{stats?.summary.total_tokens?.toLocaleString() || 0}</p>
            <p className="text-sm text-muted-foreground">总 Token 消耗</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold">${stats?.summary.total_cost_usd?.toFixed(4) || '0.00'}</p>
            <p className="text-sm text-muted-foreground">总花费 (USD)</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold">{todayTokens.toLocaleString()}</p>
            <p className="text-sm text-muted-foreground">今日 Token</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold">${todayUsage?.cost_usd?.toFixed(4) || '0.00'}</p>
            <p className="text-sm text-muted-foreground">今日花费 (USD)</p>
          </CardContent>
        </Card>
      </div>

      {stats?.by_model && Object.keys(stats.by_model).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">按模型统计</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(stats.by_model).map(([model, data]) => (
                <div key={model} className="flex items-center justify-between">
                  <span className="font-medium">{model}</span>
                  <div className="text-sm text-muted-foreground">
                    {data.tokens.toLocaleString()} tokens · ${data.cost_usd.toFixed(4)}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
