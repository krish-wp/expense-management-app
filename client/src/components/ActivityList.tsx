import { useState } from 'react'
import { Clock } from 'lucide-react'
import { type ActivityItem, type User, api } from '../api'
import { EmptyState } from './EmptyState'
import {
  ExpenseRow,
  SettlementDisplay,
  SettlementEdit,
  SettlementConfirm,
} from './ActivityRow'

type Props = {
  activity: ActivityItem[]
  me: User
  friend: User
  onSettleChange: () => void
}

export function ActivityList({
  activity,
  me,
  friend,
  onSettleChange,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  if (activity.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-6 shadow-card">
        <EmptyState
          icon={Clock}
          title="No activity yet"
          hint="Expenses and repayments will show up here."
        />
      </div>
    )
  }

  async function handleEditSave(id: string, amountPaise: number) {
    setEditError(null)
    setEditBusy(true)
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      setEditError('Enter a positive amount')
      setEditBusy(false)
      return
    }
    try {
      await api.editSettlement(id, amountPaise)
      setEditingId(null)
      setEditError(null)
      onSettleChange()
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update')
      setEditBusy(false)
    }
  }

  async function handleDeleteConfirm(id: string) {
    try {
      await api.deleteSettlement(id)
      setDeletingId(null)
      onSettleChange()
    } catch {
      // Error surfaced by parent; row stays for retry
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <ul className="divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
      {activity.map((item) => {
        if (item.kind === 'expense') {
          return (
            <ExpenseRow
              key={`e-${item.expense.id}`}
              item={item}
              me={me}
              friend={friend}
            />
          )
        }

        const s = item.settlement
        const isMine = s.addedBy.id === me.id

        if (!isMine) {
          return (
            <SettlementDisplay
              key={`s-${s.id}`}
              item={item}
              me={me}
              onEdit={() => {}}
              onDelete={() => {}}
            />
          )
        }

        if (deletingId === s.id) {
          return (
            <SettlementConfirm
              key={`s-${s.id}`}
              onConfirm={() => handleDeleteConfirm(s.id)}
              onCancel={() => setDeletingId(null)}
              busy={editBusy}
            />
          )
        }

        if (editingId === s.id) {
          return (
            <SettlementEdit
              key={`s-${s.id}`}
              id={s.id}
              currentAmountPaise={s.amountPaise}
              onSave={(amountPaise) => void handleEditSave(s.id, amountPaise)}
              onCancel={() => {
                setEditingId(null)
                setEditError(null)
              }}
              busy={editBusy}
              error={editError}
            />
          )
        }

        return (
          <SettlementDisplay
            key={`s-${s.id}`}
            item={item}
            me={me}
            onEdit={() => {
              setEditingId(s.id)
              setEditError(null)
              setDeletingId(null)
            }}
            onDelete={() => setDeletingId(s.id)}
          />
        )
      })}
    </ul>
  )
}
