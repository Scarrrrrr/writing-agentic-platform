'use client';

import { BookOpen } from 'lucide-react';
import { MarkdownPreview } from '@/components/reader/markdown-preview';

type ReaderContentProps = {
  content?: string | null;
  emptyText?: string;
};

const HTML_PATTERN = /<\/?[a-z][\s\S]*>/i;

export function ReaderContent({ content, emptyText = '暂无正文内容' }: ReaderContentProps) {
  const text = content?.trim();

  if (!text) {
    return (
      <div className="flex min-h-60 flex-col items-center justify-center rounded-md border border-dashed bg-muted/20 p-8 text-center text-muted-foreground">
        <BookOpen className="mb-3 h-8 w-8" />
        <p>{emptyText}</p>
      </div>
    );
  }

  if (HTML_PATTERN.test(text)) {
    return (
      <div
        className="prose prose-neutral max-w-none text-base leading-8 dark:prose-invert [&_*]:break-words"
        dangerouslySetInnerHTML={{ __html: text }}
      />
    );
  }

  return <MarkdownPreview content={text} />;
}
