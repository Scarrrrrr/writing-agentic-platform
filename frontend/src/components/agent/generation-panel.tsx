'use client';

import { useState } from 'react';
import { Play, Square, Settings } from 'lucide-react';
import { useAgentStore } from '@/stores/agent-store';
import { useGenerate, useResumeTask, useCancelTask } from '@/hooks/use-generation';
import { MODELS, DEFAULT_MODEL, DEFAULT_TEMPERATURE } from '@/lib/constants';
import { GENERATION_MODE_MAP } from '@/types/generation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import { WorkflowVisualizer } from './workflow-visualizer';
import { InterruptHandler } from './interrupt-handler';

interface GenerationPanelProps {
  novelId: string;
  chapterId: string;
}

export function GenerationPanel({ novelId, chapterId }: GenerationPanelProps) {
  const { currentTask, isGenerating, workflowNodes, interruptData, setInterrupt } = useAgentStore();
  const generate = useGenerate(novelId, chapterId);
  const resumeTask = useResumeTask(currentTask?.id || '');
  const cancelTask = useCancelTask(currentTask?.id || '');

  const [mode, setMode] = useState<string>('full');
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [temperature, setTemperature] = useState(DEFAULT_TEMPERATURE.toString());

  const handleGenerate = () => {
    generate.mutate({
      mode: mode as 'full' | 'draft_only' | 'revise_only',
      model,
      temperature: parseFloat(temperature),
    });
  };

  const completedNodes = workflowNodes.filter((n) => n.status === 'completed').length;
  const progress = workflowNodes.length > 0 ? (completedNodes / workflowNodes.length) * 100 : 0;

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Settings className="h-4 w-4" />
            生成控制
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs">生成模式</Label>
            <Select value={mode} onValueChange={(v) => setMode(v ?? 'full')}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(GENERATION_MODE_MAP).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">模型</Label>
            <Select value={model} onValueChange={(v) => setModel(v ?? DEFAULT_MODEL)}>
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

          <div className="space-y-2">
            <Label className="text-xs">温度：{temperature}</Label>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
              className="w-full"
            />
          </div>

          {isGenerating ? (
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => cancelTask.mutate()}
              disabled={cancelTask.isPending}
            >
              <Square className="h-4 w-4 mr-2" />
              停止生成
            </Button>
          ) : (
            <Button
              className="w-full"
              onClick={handleGenerate}
              disabled={generate.isPending}
            >
              <Play className="h-4 w-4 mr-2" />
              {generate.isPending ? '启动中...' : '开始生成'}
            </Button>
          )}
        </CardContent>
      </Card>

      {isGenerating && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">生成进度</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress value={progress} className="h-2" />
            <WorkflowVisualizer
              nodes={workflowNodes}
              currentNode={currentTask?.current_node}
              interrupted={currentTask?.status === 'interrupted'}
            />
          </CardContent>
        </Card>
      )}

      {currentTask?.status === 'completed' && (
        <Card className="border-green-200 bg-green-50">
          <CardContent className="p-4 text-sm text-green-800">
            生成完成！
            {currentTask.token_used && `消耗 ${currentTask.token_used} tokens`}
            {currentTask.cost_usd && ` · $${currentTask.cost_usd.toFixed(4)}`}
          </CardContent>
        </Card>
      )}

      {currentTask?.status === 'failed' && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 text-sm text-red-800">
            生成失败：{currentTask.error_message}
          </CardContent>
        </Card>
      )}

      {interruptData && (
        <InterruptHandler
          interruptData={interruptData}
          onApprove={() => resumeTask.mutate({ action: 'approve' })}
          onReject={(feedback) => resumeTask.mutate({ action: 'reject', feedback })}
          onModify={(content, feedback) =>
            resumeTask.mutate({ action: 'modify', modified_content: content, feedback })
          }
        />
      )}
    </>
  );
}
