'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAgentStore } from '@/stores/agent-store';
import { useNovelStore } from '@/stores/novel-store';
import { WORKFLOW_NODES, type GenerateParams, type GenerationTask } from '@/types/generation';

const isTaskActive = (task: GenerationTask) =>
  task.status === 'pending' || task.status === 'running' || task.status === 'interrupted';

export function useGenerationTasks(params?: { task_type?: string; novel_id?: string }) {
  return useQuery({
    queryKey: ['generation-tasks', params],
    queryFn: () => api.generation.list(params),
    refetchInterval: (query) =>
      (query.state.data ?? []).some(isTaskActive) ? 3000 : false,
  });
}

export function useGenerate(novelId: string, chapterId: string) {
  const queryClient = useQueryClient();
  const { setCurrentTask, setIsGenerating, setWorkflowNodes } = useAgentStore();

  return useMutation({
    mutationFn: (params: GenerateParams) => api.generation.generate(novelId, chapterId, params),
    onSuccess: (task) => {
      setCurrentTask(task);
      setIsGenerating(true);
      // Backend drives node status over SSE; seed the pipeline locally.
      setWorkflowNodes(WORKFLOW_NODES.map((n) => ({ ...n })));
      queryClient.invalidateQueries({ queryKey: ['chapters', novelId] });
    },
  });
}

export function useResumeTask(taskId: string) {
  const { setInterrupt, setCurrentTask } = useAgentStore();

  return useMutation({
    mutationFn: (data: { action: 'approve' | 'reject' | 'modify'; feedback?: string; modified_content?: string }) =>
      api.generation.resume(taskId, data),
    onSuccess: (task) => {
      setInterrupt(null);
      setCurrentTask(task);
    },
  });
}

export function useCancelTask(taskId: string) {
  const { setIsGenerating, setCurrentTask } = useAgentStore();

  return useMutation({
    mutationFn: () => api.generation.cancel(taskId),
    onSuccess: (task) => {
      setIsGenerating(false);
      setCurrentTask(task);
    },
  });
}

export function useTaskStatus(taskId: string | null) {
  return useQuery({
    queryKey: ['generation-task', taskId],
    queryFn: () => api.generation.status(taskId!),
    enabled: !!taskId,
    refetchInterval: (query) =>
      query.state.data && isTaskActive(query.state.data) ? 3000 : false,
  });
}

export function useChapters(novelId: string) {
  const { setChapters } = useNovelStore();

  return useQuery({
    queryKey: ['chapters', novelId],
    queryFn: async () => {
      const res = await api.chapters.list(novelId);
      const items = res.items;
      setChapters(items);
      return items;
    },
    enabled: !!novelId,
  });
}
