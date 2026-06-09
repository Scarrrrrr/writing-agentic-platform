'use client';

import { Menu, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUIStore } from '@/stores/ui-store';

interface HeaderProps {
  title?: string;
  children?: React.ReactNode;
}

export function Header({ title, children }: HeaderProps) {
  const { toggleSidebar, rightPanelOpen, toggleRightPanel } = useUIStore();

  return (
    <header className="h-14 border-b bg-background flex items-center px-4 gap-4 sticky top-0 z-10">
      <Button variant="ghost" size="icon" onClick={toggleSidebar}>
        <Menu className="h-5 w-5" />
      </Button>
      {title && <h1 className="text-lg font-semibold">{title}</h1>}
      <div className="flex-1" />
      {children}
      <Button variant="ghost" size="icon" onClick={toggleRightPanel}>
        {rightPanelOpen ? <PanelRightClose className="h-5 w-5" /> : <PanelRightOpen className="h-5 w-5" />}
      </Button>
    </header>
  );
}
