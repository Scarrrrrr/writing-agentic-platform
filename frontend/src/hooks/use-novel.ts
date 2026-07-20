'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { CreateNovelDTO, UpdateNovelDTO, NovelFilters, ImportNovelDTO, CreateImportTaskDTO, ImportTask } from '@/types/novel';

export function useNovels(filters?: NovelFilters) {
  return useQuery({
    queryKey: ['novels', 'list', filters],
    queryFn: () => api.novels.list(filters),
  });
}

export function useTrashedNovels(filters?: Pick<NovelFilters, 'search'>) {
  return useQuery({
    queryKey: ['novels', 'trash', filters],
    queryFn: () => api.novels.trash(filters),
  });
}

export function useNovel(id: string) {
  return useQuery({
    queryKey: ['novels', id],
    queryFn: () => api.novels.get(id),
    enabled: !!id,
  });
}

export function useCreateNovel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateNovelDTO) => api.novels.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['novels'] });
    },
  });
}

export function useImportNovel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ImportNovelDTO) => api.novels.import(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['novels'] });
      queryClient.invalidateQueries({ queryKey: ['import-tasks'] });
    },
  });
}

// --- Background manuscript-analysis tasks ---

const isTaskActive = (t: ImportTask) => t.status === 'running' || t.status === 'pending';

export function useImportTasks() {
  return useQuery({
    queryKey: ['import-tasks'],
    queryFn: () => api.novels.importTasks.list(),
    // Poll while any task is still analyzing.
    refetchInterval: (query) =>
      (query.state.data ?? []).some(isTaskActive) ? 3000 : false,
  });
}

export function useImportTask(id: string) {
  return useQuery({
    queryKey: ['import-tasks', id],
    queryFn: () => api.novels.importTasks.get(id),
    enabled: !!id,
    refetchInterval: (query) => (query.state.data && isTaskActive(query.state.data) ? 3000 : false),
  });
}

export function useCreateImportTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateImportTaskDTO) => api.novels.importTasks.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['import-tasks'] });
    },
  });
}

export function useDeleteImportTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.novels.importTasks.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['import-tasks'] });
    },
  });
}

export function useUpdateNovel(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateNovelDTO) => api.novels.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['novels', id] });
      queryClient.invalidateQueries({ queryKey: ['novels', 'list'] });
    },
  });
}

export function useDeleteNovel(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.novels.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['novels'] });
    },
  });
}

export function useRestoreNovel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.novels.restore(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['novels'] });
    },
  });
}

export function usePermanentlyDeleteNovel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.novels.permanentlyDelete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['novels'] });
    },
  });
}
