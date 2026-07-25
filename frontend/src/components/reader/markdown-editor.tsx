'use client';

import { useRef, useState } from 'react';
import {
  Bold,
  CheckSquare,
  Code,
  CodeXml,
  Edit3,
  Expand,
  Heading,
  ImagePlus,
  Italic,
  Link,
  List,
  ListOrdered,
  Loader2,
  Mic,
  MoreHorizontal,
  Redo2,
  Save,
  Send,
  Smile,
  Strikethrough,
  Table,
  Undo2,
  UploadCloud,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MarkdownPreview } from '@/components/reader/markdown-preview';
import { cn } from '@/lib/utils';

type MarkdownEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  isSaving?: boolean;
};

export function MarkdownEditor({
  value,
  onChange,
  onSave,
  onCancel,
  isSaving,
}: MarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const updateSelection = (nextValue: string, start: number, end = start) => {
    onChange(nextValue);
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(start, end);
    });
  };

  const replaceSelection = (replacement: string, cursorOffset = replacement.length) => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const nextValue = value.slice(0, start) + replacement + value.slice(end);
    updateSelection(nextValue, start + cursorOffset);
  };

  const wrapSelection = (prefix: string, suffix = prefix, placeholder = '文本') => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;
    const replacement = `${prefix}${selected}${suffix}`;
    const nextValue = value.slice(0, start) + replacement + value.slice(end);
    const selectionStart = start + prefix.length;
    const selectionEnd = selectionStart + selected.length;
    updateSelection(nextValue, selectionStart, selectionEnd);
  };

  const prefixLines = (prefix: string) => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || '列表项';
    const lines = selected.split('\n');
    const replacement = lines.map((line, index) => prefix.replace('{n}', String(index + 1)) + line).join('\n');
    const nextValue = value.slice(0, start) + replacement + value.slice(end);
    updateSelection(nextValue, start, start + replacement.length);
  };

  const addHeading = () => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const nextValue = value.slice(0, lineStart) + '# ' + value.slice(lineStart);
    updateSelection(nextValue, start + 2);
  };

  const addLink = () => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || '链接文本';
    const url = window.prompt('输入链接地址', 'https://');
    if (!url) return;
    const replacement = `[${selected}](${url})`;
    const nextValue = value.slice(0, start) + replacement + value.slice(end);
    updateSelection(nextValue, start + replacement.length);
  };

  const addTable = () => {
    replaceSelection('\n| 列 1 | 列 2 | 列 3 |\n| --- | --- | --- |\n| 内容 | 内容 | 内容 |\n', 57);
  };

  const addImageByUrl = () => {
    const url = window.prompt('输入图片地址', 'https://');
    if (!url) return;
    replaceSelection(`![图片描述](${url})`);
  };

  const handleFile = (file?: File) => {
    if (!file) return;
    const label = file.name.replaceAll(']', '');
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result ?? '');
      const markdown = file.type.startsWith('image/')
        ? `![${label}](${url})`
        : `[${label}](${url})`;
      replaceSelection(markdown);
    };
    reader.readAsDataURL(file);
  };

  const toggleSpeechInput = () => {
    const SpeechRecognition =
      window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      window.alert('当前浏览器不支持语音输入');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'zh-CN';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const text = Array.from(event.results)
        .slice(event.resultIndex)
        .map((result) => result[0]?.transcript ?? '')
        .join('');
      if (text) replaceSelection(text);
    };
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const runNativeCommand = (command: 'undo' | 'redo') => {
    textareaRef.current?.focus();
    document.execCommand(command);
  };

  const editor = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Toolbar
          isListening={isListening}
          onEmoji={() => replaceSelection('🙂')}
          onHeading={addHeading}
          onBold={() => wrapSelection('**', '**', '加粗文本')}
          onItalic={() => wrapSelection('*', '*', '斜体文本')}
          onStrike={() => wrapSelection('~~', '~~', '删除线文本')}
          onLink={addLink}
          onBulletList={() => prefixLines('- ')}
          onOrderedList={() => prefixLines('{n}. ')}
          onTaskList={() => prefixLines('- [ ] ')}
          onQuote={() => prefixLines('> ')}
          onDivider={() => replaceSelection('\n---\n')}
          onInlineCode={() => wrapSelection('`', '`', 'code')}
          onCodeBlock={() => wrapSelection('```\n', '\n```', '代码')}
          onImageByUrl={addImageByUrl}
          onUpload={() => fileInputRef.current?.click()}
          onSpeech={toggleSpeechInput}
          onTable={addTable}
          onUndo={() => runNativeCommand('undo')}
          onRedo={() => runNativeCommand('redo')}
          onExpand={() => setIsExpanded((v) => !v)}
          onMore={() => replaceSelection('\n::: note\n补充说明\n:::\n')}
        />
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={onCancel} disabled={isSaving}>
            <X className="h-4 w-4 mr-1" />
            取消
          </Button>
          <Button onClick={onSave} disabled={isSaving}>
            {isSaving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
            {isSaving ? '保存中...' : '保存'}
          </Button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(event) => handleFile(event.target.files?.[0])}
      />

      <Tabs defaultValue="edit">
        <TabsList>
          <TabsTrigger value="edit">编辑</TabsTrigger>
          <TabsTrigger value="preview">预览</TabsTrigger>
        </TabsList>
        <TabsContent value="edit" className="mt-4">
          <Textarea
            ref={textareaRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="min-h-[60vh] resize-y font-mono text-sm leading-7"
            placeholder="使用 Markdown 编写正文..."
          />
        </TabsContent>
        <TabsContent value="preview" className="mt-4 min-h-[60vh] rounded-md border bg-background p-6">
          <MarkdownPreview content={value} />
        </TabsContent>
      </Tabs>
    </div>
  );

  return (
    <div className={cn(isExpanded && 'fixed inset-0 z-50 overflow-auto bg-background p-6')}>
      {editor}
    </div>
  );
}

type ToolbarProps = {
  isListening: boolean;
  onEmoji: () => void;
  onHeading: () => void;
  onBold: () => void;
  onItalic: () => void;
  onStrike: () => void;
  onLink: () => void;
  onBulletList: () => void;
  onOrderedList: () => void;
  onTaskList: () => void;
  onQuote: () => void;
  onDivider: () => void;
  onInlineCode: () => void;
  onCodeBlock: () => void;
  onImageByUrl: () => void;
  onUpload: () => void;
  onSpeech: () => void;
  onTable: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onExpand: () => void;
  onMore: () => void;
};

function Toolbar(props: ToolbarProps) {
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-1 rounded-md border bg-muted/20 px-2 py-1">
      <ToolButton title="插入表情" onClick={props.onEmoji} icon={<Smile />} />
      <ToolButton title="标题" onClick={props.onHeading} icon={<Heading />} />
      <ToolButton title="加粗" onClick={props.onBold} icon={<Bold />} />
      <ToolButton title="斜体" onClick={props.onItalic} icon={<Italic />} />
      <ToolButton title="删除线" onClick={props.onStrike} icon={<Strikethrough />} />
      <ToolButton title="链接" onClick={props.onLink} icon={<Link />} />
      <Separator />
      <ToolButton title="无序列表" onClick={props.onBulletList} icon={<List />} />
      <ToolButton title="有序列表" onClick={props.onOrderedList} icon={<ListOrdered />} />
      <ToolButton title="任务列表" onClick={props.onTaskList} icon={<CheckSquare />} />
      <Separator />
      <ToolButton title="引用" onClick={props.onQuote} icon={<Send />} />
      <ToolButton title="分隔线" onClick={props.onDivider} icon={<span className="text-xl leading-none">-</span>} />
      <ToolButton title="行内代码" onClick={props.onInlineCode} icon={<Code />} />
      <ToolButton title="代码块" onClick={props.onCodeBlock} icon={<CodeXml />} />
      <Separator />
      <ToolButton title="图片链接" onClick={props.onImageByUrl} icon={<ImagePlus />} />
      <ToolButton title="上传本地文件" onClick={props.onUpload} icon={<UploadCloud />} />
      <ToolButton
        title={props.isListening ? '停止语音输入' : '语音输入'}
        onClick={props.onSpeech}
        icon={<Mic className={props.isListening ? 'text-destructive' : undefined} />}
      />
      <ToolButton title="表格" onClick={props.onTable} icon={<Table />} />
      <Separator />
      <ToolButton title="撤销" onClick={props.onUndo} icon={<Undo2 />} />
      <ToolButton title="重做" onClick={props.onRedo} icon={<Redo2 />} />
      <Separator />
      <ToolButton title="全屏编辑" onClick={props.onExpand} icon={<Expand />} />
      <ToolButton title="编辑模式" onClick={() => textareaFocus()} icon={<Edit3 />} />
      <ToolButton title="更多" onClick={props.onMore} icon={<MoreHorizontal />} />
    </div>
  );
}

function ToolButton({
  title,
  icon,
  onClick,
}: {
  title: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5"
    >
      {icon}
    </button>
  );
}

function Separator() {
  return <span className="mx-1 h-6 w-px bg-border" />;
}

function textareaFocus() {
  const textarea = document.querySelector<HTMLTextAreaElement>('textarea[data-slot="textarea"]');
  textarea?.focus();
}

type SpeechRecognitionResultLike = {
  readonly [index: number]: { transcript: string };
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}
