'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { AiDesignRequest, SaveDesignDTO, ShortStoryGenerateParams, UpdateShortStoryContentDTO } from '@/types/short-story';

export function useShortStory(novelId: string) {
  return useQuery({
    queryKey: ['short-story', novelId],
    queryFn: () => api.shortStory.get(novelId),
    enabled: !!novelId,
    retry: false,
  });
}

export function useAiDesign(novelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AiDesignRequest) => api.shortStory.aiDesign(novelId, data),
    onSuccess: (data) => {
      queryClient.setQueryData(['short-story', novelId], data);
    },
  });
}

export function useSaveDesign(novelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SaveDesignDTO) => api.shortStory.saveDesign(novelId, data),
    onSuccess: (data) => {
      queryClient.setQueryData(['short-story', novelId], data);
    },
  });
}

export function useUpdateShortStoryContent(novelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateShortStoryContentDTO) => api.shortStory.updateContent(novelId, data),
    onSuccess: (data) => {
      queryClient.setQueryData(['short-story', novelId], data);
      queryClient.invalidateQueries({ queryKey: ['novels', novelId] });
      queryClient.invalidateQueries({ queryKey: ['novels', 'list'] });
      queryClient.invalidateQueries({ queryKey: ['short-story-versions', novelId] });
    },
  });
}

export function useShortStoryVersions(novelId: string) {
  return useQuery({
    queryKey: ['short-story-versions', novelId],
    queryFn: () => api.shortStory.versions(novelId),
    enabled: !!novelId,
  });
}

export function useRestoreShortStoryVersion(novelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (version: number) => api.shortStory.restoreVersion(novelId, version),
    onSuccess: (data) => {
      queryClient.setQueryData(['short-story', novelId], data);
      queryClient.invalidateQueries({ queryKey: ['short-story-versions', novelId] });
      queryClient.invalidateQueries({ queryKey: ['novels', novelId] });
      queryClient.invalidateQueries({ queryKey: ['novels', 'list'] });
    },
  });
}

export function useGenerateShortStory(novelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: ShortStoryGenerateParams) => api.shortStory.generate(novelId, params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['generation-tasks'] });
    },
  });
}
