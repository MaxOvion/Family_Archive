import type { ReactNode } from 'react';

interface Props {
  className?: string;
  /** Дочерние элементы скрываются до готовности, а до тех пор показывается скелетон. */
  ready?: boolean;
  children?: ReactNode;
}

export default function Skeleton({ className = '', ready, children }: Props) {
  if (ready) return <>{children}</>;
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

/** Скелетон карточки поста ленты. */
export function PostSkeleton() {
  return (
    <div className="bg-white dark:bg-[#232020] rounded-2xl shadow-warm overflow-hidden border border-bark/5 dark:border-white/5">
      <div className="flex items-center gap-3 p-4">
        <div className="skeleton w-10 h-10 rounded-full" />
        <div className="space-y-2 flex-1">
          <div className="skeleton h-3 w-1/3 rounded-full" />
          <div className="skeleton h-2.5 w-1/5 rounded-full" />
        </div>
      </div>
      <div className="skeleton h-48 rounded-none" />
      <div className="p-4 space-y-2">
        <div className="skeleton h-3 w-full rounded-full" />
        <div className="skeleton h-3 w-4/5 rounded-full" />
      </div>
    </div>
  );
}

/** Скелетон списка чатов. */
export function ChatsSkeleton() {
  return (
    <div className="p-3 space-y-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3 p-2">
          <div className="skeleton w-10 h-10 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3 w-2/5 rounded-full" />
            <div className="skeleton h-2.5 w-3/5 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
