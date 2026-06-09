import { create } from 'zustand';
import type { Novel } from '@/types/novel';
import type { Chapter } from '@/types/chapter';

interface NovelStore {
  currentNovel: Novel | null;
  chapters: Chapter[];
  setNovel: (novel: Novel | null) => void;
  setChapters: (chapters: Chapter[]) => void;
  addChapter: (chapter: Chapter) => void;
  updateChapter: (id: string, data: Partial<Chapter>) => void;
  removeChapter: (id: string) => void;
  reset: () => void;
}

export const useNovelStore = create<NovelStore>((set) => ({
  currentNovel: null,
  chapters: [],
  setNovel: (novel) => set({ currentNovel: novel }),
  setChapters: (chapters) => set({ chapters }),
  addChapter: (chapter) => set((state) => ({ chapters: [...state.chapters, chapter] })),
  updateChapter: (id, data) =>
    set((state) => ({
      chapters: state.chapters.map((c) => (c.id === id ? { ...c, ...data } : c)),
    })),
  removeChapter: (id) =>
    set((state) => ({ chapters: state.chapters.filter((c) => c.id !== id) })),
  reset: () => set({ currentNovel: null, chapters: [] }),
}));
