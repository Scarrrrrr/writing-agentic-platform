'use client';

import { CheckCircle2, XCircle, Clock, Loader2, AlertCircle, SkipForward } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WorkflowNode } from '@/types/generation';

interface WorkflowVisualizerProps {
  nodes: WorkflowNode[];
  currentNode?: string;
  interrupted?: boolean;
}

const statusConfig = {
  pending: { icon: Clock, color: 'text-muted-foreground', label: '等待中' },
  running: { icon: Loader2, color: 'text-blue-500', label: '运行中' },
  completed: { icon: CheckCircle2, color: 'text-green-500', label: '已完成' },
  failed: { icon: XCircle, color: 'text-red-500', label: '失败' },
  skipped: { icon: SkipForward, color: 'text-muted-foreground', label: '已跳过' },
};

export function WorkflowVisualizer({ nodes, currentNode, interrupted }: WorkflowVisualizerProps) {
  return (
    <div className="space-y-1">
      {nodes.map((node, index) => {
        const config = statusConfig[node.status];
        const Icon = config.icon;
        const isCurrent = node.id === currentNode;

        return (
          <div key={node.id} className="flex items-start gap-3 relative">
            {index < nodes.length - 1 && (
              <div
                className={cn(
                  'absolute left-[11px] top-6 w-0.5 h-6',
                  node.status === 'completed' ? 'bg-green-300' : 'bg-border'
                )}
              />
            )}
            <div className={cn('relative z-10 mt-0.5', config.color)}>
              <Icon className={cn('h-5 w-5', isCurrent && 'animate-spin')} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={cn('text-sm', isCurrent ? 'font-medium' : '')}>
                {node.label}
              </p>
              <div className="flex items-center gap-2">
                <span className={cn('text-xs', config.color)}>{config.label}</span>
                {node.duration_ms && (
                  <span className="text-xs text-muted-foreground">
                    {(node.duration_ms / 1000).toFixed(1)}s
                  </span>
                )}
              </div>
            </div>
            {interrupted && isCurrent && (
              <AlertCircle className="h-4 w-4 text-amber-500" />
            )}
          </div>
        );
      })}
    </div>
  );
}
