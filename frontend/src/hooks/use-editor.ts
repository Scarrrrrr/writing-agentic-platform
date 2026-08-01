'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useEditorStore } from '@/stores/editor-store';
import { useNovelStore } from '@/stores/novel-store';
import type { CreateChapterDTO, UpdateChapterDTO } from '@/types/chapter';

export function useSaveChapter(novelId: string, chapterId: string) {
  const queryClient = useQueryClient();
  const { setDirty } = useEditorStore();
  const { updateChapter } = useNovelStore();

  return useMutation({
    mutationFn: (data: UpdateChapterDTO) => api.chapters.update(novelId, chapterId, data),
    onSuccess: (chapter) => {
      setDirty(false);
      updateChapter(chapterId, chapter);
      queryClient.invalidateQueries({ queryKey: ['chapters', novelId, chapterId] });
      queryClient.invalidateQueries({ queryKey: ['chapter-versions', novelId, chapterId] });
    },
  });
}

export function useCreateChapter(novelId: string) {
  const queryClient = useQueryClient();
  const { addChapter } = useNovelStore();

  return useMutation({
    mutationFn: (data: CreateChapterDTO) => api.chapters.create(novelId, data),
    onSuccess: (chapter) => {
      addChapter(chapter);
      queryClient.invalidateQueries({ queryKey: ['chapters', novelId] });
    },
  });
}

export function useDeleteChapter(novelId: string) {
  const queryClient = useQueryClient();
  const { removeChapter } = useNovelStore();

  return useMutation({
    mutationFn: (chapterId: string) => api.chapters.delete(novelId, chapterId),
    onSuccess: (_, chapterId) => {
      removeChapter(chapterId);
      queryClient.invalidateQueries({ queryKey: ['chapters', novelId] });
    },
  });
}
