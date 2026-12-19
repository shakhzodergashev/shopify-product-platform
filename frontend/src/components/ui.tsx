import type { ReactNode } from 'react';
import type { StoreStatus } from '../api/types';

// Small, reusable building blocks shared by the pages.

export function Box({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-slate-200 bg-white p-5 ${className}`}>{children}</div>;
}

export function Loading() {
  return <p className="py-10 text-center text-sm text-slate-600">Loading…</p>;
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
      {message}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-sm text-slate-600">{children}</p>;
}

const STATUS_STYLE: Record<StoreStatus, string> = {
  PENDING: 'bg-slate-100 text-slate-700',
  IMPORTING: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  FAILED: 'bg-orange-100 text-orange-800',
};

export function StatusBadge({ status }: { status: StoreStatus }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const button = 'h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm disabled:opacity-40';
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-3 pt-4">
      <button className={button} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </button>
      <span className="text-sm text-slate-600">
        Page {page} of {totalPages}
      </span>
      <button className={button} disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next
      </button>
    </nav>
  );
}
