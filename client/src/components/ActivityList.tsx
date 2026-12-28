import { Clock } from 'lucide-react'
import { type ActivityItem, type User } from '../api'
import { EmptyState } from './EmptyState'
import { ExpenseRow, SettlementDisplay } from './ActivityRow'

type Props = {
  activity: ActivityItem[]
  me: User
  friend: User
}

function dayKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function groupByDay(activity: ActivityItem[]) {
  const groups: { key: string; label: string; items: ActivityItem[] }[] = []
  for (const item of activity) {
    const key = dayKey(item.at)
    const current = groups[groups.length - 1]
    if (current?.key === key) {
      current.items.push(item)
    } else {
      groups.push({ key, label: formatDay(item.at), items: [item] })
    }
  }
  return groups
}

export function ActivityList({ activity, me, friend }: Props) {
  if (activity.length === 0) {
    return (
      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-6">
        <EmptyState
          icon={Clock}
          title="No activity yet"
          hint="Expenses and repayments will show up here."
        />
      </div>
    )
  }

  const groups = groupByDay(activity)

  return (
    <div className="space-y-7">
      {groups.map((group) => (
        <section
          key={group.key}
          aria-labelledby={`activity-day-${group.key}`}
          className="border-t border-[#e5e3db] pt-5 first:border-t-0 first:pt-0"
        >
          <h3
            id={`activity-day-${group.key}`}
            className="px-1 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d] tabular-nums"
          >
            {group.label}
          </h3>
          <ul className="mt-3 divide-y divide-[#eeece5] overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
            {group.items.map((item) =>
              item.kind === 'expense' ? (
                <ExpenseRow
                  key={`e-${item.expense.id}`}
                  item={item}
                  me={me}
                  friend={friend}
                />
              ) : (
                <SettlementDisplay
                  key={`s-${item.settlement.id}`}
                  item={item}
                  me={me}
                  tone="warm"
                />
              ),
            )}
          </ul>
        </section>
      ))}
    </div>
  )
}
