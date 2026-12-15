import { type ActivityItem, type User, formatPaise } from '../api'

type Props = {
  activity: ActivityItem[]
  me: User
  friend: User
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ActivityList({ activity, me, friend }: Props) {
  if (activity.length === 0) {
    return (
      <p className="rounded border border-neutral-200 bg-white px-4 py-6 text-sm text-neutral-500">
        No activity yet.
      </p>
    )
  }

  return (
    <ul className="divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
      {activity.map((item) => {
        if (item.kind === 'expense') {
          const e = item.expense
          const payer = e.paidBy.id === me.id ? 'you' : friend.name
          const splitNote =
            e.splitMode === 'NONE'
              ? 'no split'
              : e.splitMode === 'CUSTOM'
                ? 'custom split'
                : 'split equally'
          return (
            <li key={`e-${e.id}`} className="px-4 py-3 text-sm">
              <p>
                <span className="font-semibold">
                  {e.addedBy.id === me.id ? 'You' : e.addedBy.name}
                </span>{' '}
                added “{e.title}” — {formatPaise(e.amountPaise)}, paid by{' '}
                {payer} ({splitNote})
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">{formatDate(item.at)}</p>
            </li>
          )
        }

        const s = item.settlement
        return (
          <li key={`s-${s.id}`} className="px-4 py-3 text-sm">
            <p>
              <span className="font-semibold">
                {s.addedBy.id === me.id ? 'You' : s.addedBy.name}
              </span>{' '}
              recorded repayment — {s.fromUser.id === me.id ? 'you' : s.fromUser.name} paid{' '}
              {s.toUser.id === me.id ? 'you' : s.toUser.name} {formatPaise(s.amountPaise)}
            </p>
            <p className="mt-0.5 text-xs text-neutral-500">{formatDate(item.at)}</p>
          </li>
        )
      })}
    </ul>
  )
}
