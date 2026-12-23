import { Skeleton } from '@/components/ui/skeleton'

// The shape of the Stats page (DESIGN-SYSTEM.md §10): four figures, the year,
// the month. Shared by the chunk fetch and the Dashboard's own load, so the
// page doesn't jump between them. It stays out of Dashboard.tsx, which pulls
// in recharts.
export function StatsSkeleton({ label }: { label?: string }) {
  return (
    <div
      role={label ? 'status' : undefined}
      aria-label={label}
      className="flex flex-col gap-8"
    >
      <div className="grid grid-cols-4 gap-8">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-56 w-full" />
    </div>
  )
}
