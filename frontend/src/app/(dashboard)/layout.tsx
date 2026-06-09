'use client';

import { useParams } from 'next/navigation';
import { Sidebar } from '@/components/layout/sidebar';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams();
  const novelId = params?.novelId as string | undefined;

  return (
    <div className="flex flex-1">
      <Sidebar novelId={novelId} />
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
