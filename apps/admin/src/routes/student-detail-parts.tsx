import type { ReactNode } from 'react';
import { PageSurface } from '../components/PageLayout';
import { Skeleton } from '@/components/ui/skeleton';

export function formatStudentDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid gap-1 px-5 py-3.5 sm:grid-cols-[minmax(0,11rem)_1fr] sm:gap-6">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm text-text">{value}</dd>
    </div>
  );
}

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-text text-balance">{title}</h2>
      <PageSurface className="divide-y divide-border">{children}</PageSurface>
    </section>
  );
}

export function leaveStatusTone(status: string): 'success' | 'warning' | 'error' | 'muted' {
  if (status === 'approved') return 'success';
  if (status === 'pending') return 'warning';
  if (status === 'rejected') return 'error';
  return 'muted';
}

function DetailRowsSkeleton({ rows }: { rows: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="grid gap-2 px-5 py-3.5 sm:grid-cols-[minmax(0,11rem)_1fr] sm:gap-6"
        >
          <Skeleton className="h-4 w-24" />
          <Skeleton className={index % 3 === 0 ? 'h-4 w-40' : 'h-4 w-28'} />
        </div>
      ))}
    </>
  );
}

function DetailSectionSkeleton({ rows, titleWidth = 'w-36' }: { rows: number; titleWidth?: string }) {
  return (
    <section className="flex flex-col gap-3">
      <Skeleton className={`h-6 ${titleWidth}`} />
      <PageSurface className="divide-y divide-border">
        <DetailRowsSkeleton rows={rows} />
      </PageSurface>
    </section>
  );
}

export function StudentDetailSkeleton() {
  return (
    <>
      <header className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <Skeleton className="h-7 w-52 max-w-full" />
          <Skeleton className="h-4 w-44 max-w-full" />
        </div>
        <Skeleton className="h-9 w-full sm:w-36" />
      </header>

      <PageSurface className="overflow-hidden">
        <dl className="grid grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-border">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-b border-border px-5 py-4 last:border-b-0 odd:border-r lg:border-b-0 lg:odd:border-r-0"
            >
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-2 h-8 w-10" />
            </div>
          ))}
        </dl>
      </PageSurface>

      <div className="grid gap-6 xl:grid-cols-2">
        <DetailSectionSkeleton rows={5} titleWidth="w-24" />
        <DetailSectionSkeleton rows={4} titleWidth="w-40" />
      </div>

      <DetailSectionSkeleton rows={3} titleWidth="w-32" />
      <DetailSectionSkeleton rows={3} titleWidth="w-20" />
      <DetailSectionSkeleton rows={1} titleWidth="w-28" />
    </>
  );
}
