import { create } from 'zustand';

interface EditorStore {
  content: string;
  isDirty: boolean;
  isStreaming: boolean;
  streamingContent: string;
  selectedText: string | null;
  setContent: (content: string) => void;
  setDirty: (dirty: boolean) => void;
  startStreaming: () => void;
  appendStreamToken: (token: string) => void;
  stopStreaming: () => void;
  setSelectedText: (text: string | null) => void;
  reset: () => void;
}

export const useEditorStore = create<EditorStore>((set) => ({
  content: '',
  isDirty: false,
  isStreaming: false,
  streamingContent: '',
  selectedText: null,
  setContent: (content) => set({ content, isDirty: true }),
  setDirty: (dirty) => set({ isDirty: dirty }),
  startStreaming: () => set({ isStreaming: true, streamingContent: '' }),
  appendStreamToken: (token) =>
    set((state) => ({ streamingContent: state.streamingContent + token })),
  stopStreaming: () => set({ isStreaming: false }),
  setSelectedText: (text) => set({ selectedText: text }),
  reset: () =>
    set({ content: '', isDirty: false, isStreaming: false, streamingContent: '', selectedText: null }),
}));
