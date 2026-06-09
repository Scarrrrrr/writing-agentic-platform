'use client';

import { useState } from 'react';
import { Check, X, Edit3, MessageSquare } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { InterruptData } from '@/types/generation';

interface InterruptHandlerProps {
  interruptData: InterruptData;
  onApprove: () => void;
  onReject: (feedback: string) => void;
  onModify: (modifiedContent: string, feedback: string) => void;
}

export function InterruptHandler({
  interruptData,
  onApprove,
  onReject,
  onModify,
}: InterruptHandlerProps) {
  const [modifiedContent, setModifiedContent] = useState(interruptData.content);
  const [feedback, setFeedback] = useState('');

  return (
    <Dialog open={true}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>审核细纲</DialogTitle>
          <DialogDescription>
            AI 已生成扩展细纲，请审核后决定是否继续
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="view">
          <TabsList>
            <TabsTrigger value="view">查看</TabsTrigger>
            <TabsTrigger value="edit">编辑</TabsTrigger>
          </TabsList>
          <TabsContent value="view">
            <div className="border rounded-md p-4 bg-muted/30 min-h-[200px] whitespace-pre-wrap text-sm">
              {interruptData.content}
            </div>
          </TabsContent>
          <TabsContent value="edit">
            <Textarea
              value={modifiedContent}
              onChange={(e) => setModifiedContent(e.target.value)}
              rows={12}
              className="font-mono text-sm"
            />
          </TabsContent>
        </Tabs>

        {interruptData.context && (
          <div className="text-xs text-muted-foreground space-y-1">
            {interruptData.context.chapter_outline && (
              <p>章节大纲：{interruptData.context.chapter_outline}</p>
            )}
            {interruptData.context.prev_chapter_summary && (
              <p>前章摘要：{interruptData.context.prev_chapter_summary}</p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">反馈（可选）</span>
          </div>
          <Textarea
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="提出修改意见..."
            rows={2}
          />
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onReject(feedback)}>
            <X className="h-4 w-4 mr-1" />
            拒绝
          </Button>
          <Button variant="secondary" onClick={() => onModify(modifiedContent, feedback)}>
            <Edit3 className="h-4 w-4 mr-1" />
            修改后继续
          </Button>
          <Button onClick={onApprove}>
            <Check className="h-4 w-4 mr-1" />
            批准
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
