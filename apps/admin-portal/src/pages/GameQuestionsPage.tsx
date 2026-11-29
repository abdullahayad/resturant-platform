import { useCallback, useEffect, useState } from 'react'
import { api, type GameQuestionStatus, type TableGameQuestionItem } from '@/lib/api'

const TABS: { status: GameQuestionStatus; label: string }[] = [
  { status: 'PENDING', label: 'Waiting' },
  { status: 'APPROVED', label: 'Approved' },
  { status: 'REJECTED', label: 'Not approved' },
]

// Table game: restaurants write their own round 3 questions in the partner
// app. None is used in a game until it's approved here. Check that the
// right answer is really right, that it's about the restaurant, and that
// it's nothing rude, political, religious or about looks.
export function GameQuestionsPage() {
  const [status, setStatus] = useState<GameQuestionStatus>('PENDING')
  const [items, setItems] = useState<TableGameQuestionItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(() => {
    setItems(null)
    setError(null)
    api
      .tableGameQuestions(status)
      .then(setItems)
      .catch(() => setError('Could not load the questions.'))
  }, [status])

  useEffect(load, [load])

  const review = async (id: string, approve: boolean) => {
    const reason = reasons[id]?.trim()
    if (!approve && !reason) {
      setError('Write a reason before refusing - the restaurant sees it.')
      return
    }
    setBusyId(id)
    setError(null)
    try {
      await api.reviewTableGameQuestion(id, approve, reason)
      setItems((list) => list?.filter((q) => q.id !== id) ?? null)
    } catch {
      setError('Could not save the decision.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Game Questions</h1>
        <p className="text-sm text-muted-foreground">
          Questions restaurants wrote for round 3 of the table game. They're only used in games after you approve them.
          Check the marked answer is right, the question is about the restaurant, and there's nothing rude, political,
          religious or about people's looks. Editing a question sends it back here.
        </p>
      </div>

      <div className="flex gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.status}
            onClick={() => setStatus(tab.status)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              status === tab.status ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!items ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing here.</p>
      ) : (
        <div className="space-y-3">
          {items.map((q) => (
            <div key={q.id} className="space-y-2 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                <span>
                  {q.restaurant.nameEn} · {q.restaurant.nameAr} · {q.restaurant.codeNumber}
                </span>
                <span>{new Date(q.createdAt).toLocaleString()}</span>
              </div>
              <p className="text-base font-semibold" dir="auto">
                {q.text}
              </p>
              <ul className="space-y-1 text-sm">
                {q.choices.map((c, i) => (
                  <li key={i} dir="auto" className={i === q.correctIndex ? 'font-semibold text-green-600' : 'text-muted-foreground'}>
                    {i === q.correctIndex ? '✓ ' : '• '}
                    {c}
                  </li>
                ))}
              </ul>
              {q.status === 'REJECTED' && q.rejectionReason && (
                <p className="text-sm text-destructive">Reason: {q.rejectionReason}</p>
              )}
              {q.status === 'PENDING' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    disabled={busyId === q.id}
                    onClick={() => review(q.id, true)}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <input
                    value={reasons[q.id] ?? ''}
                    onChange={(e) => setReasons((r) => ({ ...r, [q.id]: e.target.value }))}
                    placeholder="Reason (needed to refuse)"
                    maxLength={300}
                    className="min-w-[220px] flex-1 rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                  <button
                    disabled={busyId === q.id}
                    onClick={() => review(q.id, false)}
                    className="rounded-lg border border-destructive px-4 py-2 text-sm font-semibold text-destructive disabled:opacity-50"
                  >
                    Refuse
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
