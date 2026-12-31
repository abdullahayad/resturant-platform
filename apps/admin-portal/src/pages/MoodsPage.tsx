import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import {
  api,
  UnauthorizedError,
  type MasterDataItemFull,
  type Mood,
  type MoodGroup,
  type MoodPayload,
  type RestaurantClassValue,
} from '@/lib/api'
import { FilterTabs } from '@/components/FilterTabs'
import { Switch } from '@/components/Switch'
import { EmojiPicker } from '@/components/EmojiPicker'
import { PhotoCropper } from '@/components/PhotoCropper'
import { cn } from '@/lib/utils'

const groupLabels: Record<MoodGroup, string> = {
  CLASSIC: 'Classic',
  PEOPLE: 'With people',
  PLACE: 'Place & feeling',
  TIME: 'By time',
  FOOD: 'By food',
  SEASONAL: 'Seasonal',
}

const classLabels: Record<RestaurantClassValue, string> = {
  LUXURY: 'Luxury',
  UPSCALE: 'Upscale',
  MODERATE: 'Moderate',
  BUDGET: 'Budget',
}

const emptyForm: MoodPayload = {
  nameEn: '',
  nameAr: '',
  emoji: '',
  photoUrl: null,
  group: 'CLASSIC',
  foodsEn: '',
  foodsAr: '',
  matchNotes: '',
  businessTypeIds: [],
  foodCategoryIds: [],
  facilityIds: [],
  eventTypeIds: [],
  classes: [],
  healthyOnly: false,
  openAfterMidnight: false,
  startsAt: null,
  endsAt: null,
  isActive: false,
}

const inputClass = 'rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary'

// Toggleable chips for picking several master-data items (or classes) at once.
function ChipPicker<T extends string>({
  label,
  hint,
  options,
  selected,
  onChange,
}: {
  label: string
  hint?: string
  options: { value: T; label: string }[]
  selected: T[]
  onChange: (next: T[]) => void
}) {
  const toggle = (value: T) =>
    onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])
  return (
    <div>
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.length === 0 && <span className="text-xs text-muted-foreground">None set up in Master Data yet.</span>}
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => toggle(o.value)}
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs',
              selected.includes(o.value)
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const toOptions = (items: MasterDataItemFull[]) =>
  items.map((i) => ({ value: i.id, label: i.isActive ? i.nameEn : `${i.nameEn} (off)` }))

const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '')
const fromDateInput = (value: string) => (value ? new Date(value + 'T00:00:00').toISOString() : null)

export function MoodsPage() {
  const navigate = useNavigate()
  const [moods, setMoods] = useState<Mood[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'ALL' | 'ON' | MoodGroup>('ALL')
  const [form, setForm] = useState<MoodPayload>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [businessTypes, setBusinessTypes] = useState<MasterDataItemFull[]>([])
  const [foodCategories, setFoodCategories] = useState<MasterDataItemFull[]>([])
  const [facilities, setFacilities] = useState<MasterDataItemFull[]>([])
  const [eventTypes, setEventTypes] = useState<MasterDataItemFull[]>([])

  useEffect(() => {
    Promise.all([
      api.moods(),
      api.masterData('business-types'),
      api.masterData('food-categories'),
      api.masterData('facilities'),
      api.masterData('event-types'),
    ])
      .then(([m, bt, fc, fa, et]) => {
        setMoods(m)
        setBusinessTypes(bt)
        setFoodCategories(fc)
        setFacilities(fa)
        setEventTypes(et)
      })
      .catch((err) => {
        if (err instanceof UnauthorizedError) navigate('/login', { replace: true })
        else setError('Could not reach the server.')
      })
      .finally(() => setLoading(false))
  }, [])

  const visible = useMemo(
    () => moods.filter((m) => filter === 'ALL' || (filter === 'ON' ? m.isActive : m.group === filter)),
    [moods, filter],
  )
  const activeCount = moods.filter((m) => m.isActive).length

  const set = <K extends keyof MoodPayload>(key: K, value: MoodPayload[K]) => setForm((f) => ({ ...f, [key]: value }))

  const openNew = () => {
    setEditingId(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  const startEdit = (mood: Mood) => {
    const { id, sortOrder, ...rest } = mood
    void sortOrder
    setEditingId(id)
    setForm({ ...rest, foodsEn: rest.foodsEn ?? '', foodsAr: rest.foodsAr ?? '', matchNotes: rest.matchNotes ?? '' })
    setFormOpen(true)
  }

  // Mood card photo: framed in the square editor, then uploaded.
  const [cropping, setCropping] = useState<{ source: Blob; name: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const uploadPhoto = async (file: File) => {
    setUploading(true)
    setError(null)
    try {
      const { url } = await api.uploadImage(file)
      setForm((f) => ({ ...f, photoUrl: url }))
    } catch {
      setError('Photo upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const closeForm = () => {
    setFormOpen(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  const submit = async () => {
    setError(null)
    if (form.startsAt && form.endsAt && form.startsAt > form.endsAt) {
      setError('The season must end after it starts.')
      return
    }
    setSaving(true)
    // Only the fields a mood can be saved with: the list from the server
    // also carries id, order and timestamps, which the server refuses.
    const payload: MoodPayload = {
      nameEn: form.nameEn,
      nameAr: form.nameAr,
      emoji: form.emoji,
      photoUrl: form.photoUrl ?? null,
      group: form.group,
      foodsEn: form.foodsEn?.trim() || null,
      foodsAr: form.foodsAr?.trim() || null,
      matchNotes: form.matchNotes?.trim() || null,
      businessTypeIds: form.businessTypeIds,
      foodCategoryIds: form.foodCategoryIds,
      facilityIds: form.facilityIds,
      eventTypeIds: form.eventTypeIds,
      classes: form.classes,
      healthyOnly: form.healthyOnly,
      openAfterMidnight: form.openAfterMidnight,
      startsAt: form.startsAt || null,
      endsAt: form.endsAt || null,
      isActive: form.isActive,
    }
    try {
      if (editingId) {
        const updated = await api.updateMood(editingId, payload)
        setMoods((prev) => prev.map((m) => (m.id === editingId ? updated : m)))
      } else {
        const created = await api.createMood(payload)
        setMoods((prev) => [...prev, created])
      }
      closeForm()
    } catch {
      setError('Save failed. Please check the fields and try again.')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (mood: Mood) => {
    const updated = await api.setMoodActive(mood.id, !mood.isActive)
    setMoods((prev) => prev.map((m) => (m.id === mood.id ? updated : m)))
  }

  // Ordering. Moves are relative to the rows you can see (so in "Showing in
  // app" a mood really passes the visible one above it, not a hidden one),
  // but the whole list is saved, so the saved order is what customers see.
  // One save at a time; if a save fails, the list is reloaded from the
  // server so the screen never shows an order that wasn't kept.
  const [ordering, setOrdering] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropId, setDropId] = useState<string | null>(null)

  const saveOrder = async (next: Mood[]) => {
    setOrdering(true)
    setError(null)
    setMoods(next)
    try {
      setMoods(await api.reorderMoods(next.map((m) => m.id)))
    } catch (err) {
      if (err instanceof UnauthorizedError) return navigate('/login', { replace: true })
      setError('Could not save the new order. Please try again.')
      api.moods().then(setMoods).catch(() => {})
    } finally {
      setOrdering(false)
    }
  }

  // Puts `moving` right before (or after) `target` in the full list.
  const placeNextTo = (moving: Mood, target: Mood, after: boolean) => {
    if (moving.id === target.id) return
    const rest = moods.filter((m) => m.id !== moving.id)
    const at = rest.findIndex((m) => m.id === target.id) + (after ? 1 : 0)
    void saveOrder([...rest.slice(0, at), moving, ...rest.slice(at)])
  }

  const move = (mood: Mood, direction: -1 | 1) => {
    if (ordering) return
    const i = visible.findIndex((m) => m.id === mood.id)
    const target = visible[i + direction]
    if (target) placeNextTo(mood, target, direction === 1)
  }

  const dropOn = (target: Mood) => {
    const moving = moods.find((m) => m.id === dragId)
    setDragId(null)
    setDropId(null)
    if (!moving || ordering) return
    // Dragged downwards → lands after the row; upwards → before it.
    const after = visible.findIndex((m) => m.id === moving.id) < visible.findIndex((m) => m.id === target.id)
    placeNextTo(moving, target, after)
  }

  const remove = async (mood: Mood) => {
    if (!confirm(`Delete the mood "${mood.nameEn}"? This can't be undone. To just hide it, switch it off instead.`)) return
    await api.deleteMood(mood.id)
    setMoods((prev) => prev.filter((m) => m.id !== mood.id))
    if (editingId === mood.id) closeForm()
  }

  const ruleSummary = (m: Mood) => {
    const parts = [
      m.businessTypeIds.length && `${m.businessTypeIds.length} business type(s)`,
      m.foodCategoryIds.length && `${m.foodCategoryIds.length} food categor(ies)`,
      m.facilityIds.length && `${m.facilityIds.length} facilit(ies)`,
      m.eventTypeIds.length && `${m.eventTypeIds.length} event type(s)`,
      m.classes.length && m.classes.map((c) => classLabels[c]).join('/'),
      m.healthyOnly && 'Healthy only',
      m.openAfterMidnight && 'After midnight',
    ].filter(Boolean)
    return parts.length ? parts.join(' · ') : 'No rules yet'
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Customer Moods</h1>
          <p className="text-sm text-muted-foreground">
            The "What's the mood today?" cards on the customer app's Home screen. Home shows the first 5 switched-on
            moods; the 6th card is "All moods", which opens all of them. A place appears under a mood when it matches
            at least one item in every list you fill (e.g. Grill or Kebab, and River view or Rooftop) — empty lists
            don't filter.
          </p>
        </div>
        <button
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Add mood
        </button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}

      {formOpen && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-4">
          <div className="text-sm font-semibold text-primary">{editingId ? 'Edit mood' : 'Add mood'}</div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[90px_1fr_1fr_180px]">
            <EmojiPicker value={form.emoji} onChange={(e) => set('emoji', e)} />
            <input value={form.nameEn} onChange={(e) => set('nameEn', e.target.value)} placeholder="Name (English)" className={inputClass} />
            <input value={form.nameAr} onChange={(e) => set('nameAr', e.target.value)} placeholder="Name (Arabic)" dir="rtl" className={inputClass} />
            <select value={form.group} onChange={(e) => set('group', e.target.value as MoodGroup)} className={inputClass}>
              {(Object.keys(groupLabels) as MoodGroup[]).map((g) => (
                <option key={g} value={g}>
                  {groupLabels[g]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border p-3">
            {form.photoUrl ? (
              <img src={form.photoUrl} alt="" className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-secondary text-3xl">{form.emoji || '🙂'}</div>
            )}
            <div className="text-xs text-muted-foreground">
              Home card photo (optional). A food photo makes the mood
              <br />
              much more tempting; without one the emoji shows.
            </div>
            <label className="cursor-pointer rounded-lg border border-border px-3 py-2 text-sm hover:border-primary">
              {uploading ? 'Uploading…' : form.photoUrl ? 'Change photo' : 'Upload photo'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) setCropping({ source: file, name: file.name })
                }}
              />
            </label>
            {form.photoUrl && (
              <button type="button" onClick={() => setForm((f) => ({ ...f, photoUrl: null }))} className="text-sm text-destructive">
                Remove photo
              </button>
            )}
            {cropping && (
              <PhotoCropper
                source={cropping.source}
                name={cropping.name}
                shape="circle"
                onCancel={() => setCropping(null)}
                onDone={(file) => {
                  setCropping(null)
                  void uploadPhoto(file)
                }}
              />
            )}
          </div>

          <div>
            <div className="text-xs font-semibold text-muted-foreground">Food / restaurant types</div>
            <div className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <textarea value={form.foodsEn ?? ''} onChange={(e) => set('foodsEn', e.target.value)} rows={2} placeholder="e.g. Kebab, tikka, masgouf, mixed grill" className={inputClass} />
              <textarea value={form.foodsAr ?? ''} onChange={(e) => set('foodsAr', e.target.value)} rows={2} dir="rtl" placeholder="مثال: كباب، تكة، مسكوف" className={inputClass} />
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-dashed border-border p-3">
            <div className="text-xs font-semibold">Matched by</div>
            <ChipPicker label="Business types (any)" options={toOptions(businessTypes)} selected={form.businessTypeIds} onChange={(v) => set('businessTypeIds', v)} />
            <ChipPicker label="Food categories (any)" options={toOptions(foodCategories)} selected={form.foodCategoryIds} onChange={(v) => set('foodCategoryIds', v)} />
            <ChipPicker label="Facilities (any)" options={toOptions(facilities)} selected={form.facilityIds} onChange={(v) => set('facilityIds', v)} />
            <ChipPicker label="Has an upcoming event of type (any)" options={toOptions(eventTypes)} selected={form.eventTypeIds} onChange={(v) => set('eventTypeIds', v)} />
            <ChipPicker
              label="Price class (any)"
              options={(Object.keys(classLabels) as RestaurantClassValue[]).map((c) => ({ value: c, label: classLabels[c] }))}
              selected={form.classes}
              onChange={(v) => set('classes', v)}
            />
            <div className="flex flex-wrap gap-6">
              <Switch checked={form.healthyOnly} onChange={() => set('healthyOnly', !form.healthyOnly)} label="Healthy-tagged only" />
              <Switch checked={form.openAfterMidnight} onChange={() => set('openAfterMidnight', !form.openAfterMidnight)} label="Open after midnight" />
            </div>
            <textarea
              value={form.matchNotes ?? ''}
              onChange={(e) => set('matchNotes', e.target.value)}
              rows={2}
              placeholder="Notes for the team (e.g. which facilities still need adding to Master Data)"
              className={cn(inputClass, 'w-full')}
            />
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <label className="text-xs font-semibold text-muted-foreground">
              Season starts (optional)
              <input type="date" value={toDateInput(form.startsAt)} onChange={(e) => set('startsAt', fromDateInput(e.target.value))} className={cn(inputClass, 'mt-1 block')} />
            </label>
            <label className="text-xs font-semibold text-muted-foreground">
              Season ends (optional)
              <input type="date" value={toDateInput(form.endsAt)} onChange={(e) => set('endsAt', fromDateInput(e.target.value))} className={cn(inputClass, 'mt-1 block')} />
            </label>
            <Switch checked={form.isActive} onChange={() => set('isActive', !form.isActive)} label="Show in the app" />
          </div>

          <div className="flex gap-2">
            <button
              onClick={submit}
              disabled={saving || !form.nameEn.trim() || !form.nameAr.trim() || !form.emoji.trim()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {editingId ? 'Save Changes' : 'Add'}
            </button>
            <button onClick={closeForm} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
              Cancel
            </button>
          </div>
        </div>
      )}

      <FilterTabs
        options={[
          { key: 'ALL' as const, label: `All (${moods.length})` },
          { key: 'ON' as const, label: `Showing in app (${activeCount})` },
          ...(Object.keys(groupLabels) as MoodGroup[]).map((g) => ({ key: g, label: groupLabels[g] })),
        ]}
        active={filter}
        onChange={setFilter}
      />

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">Order</th>
              <th className="px-3 py-2 font-medium">Mood</th>
              <th className="px-3 py-2 font-medium">Food / restaurant types</th>
              <th className="px-3 py-2 font-medium">Matched by</th>
              <th className="px-3 py-2 font-medium">In app</th>
              <th className="px-3 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((mood, i) => (
              <tr
                key={mood.id}
                draggable={!ordering}
                onDragStart={(e) => {
                  setDragId(mood.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => {
                  if (!dragId) return
                  e.preventDefault()
                  if (dropId !== mood.id) setDropId(mood.id)
                }}
                onDragLeave={() => setDropId((d) => (d === mood.id ? null : d))}
                onDrop={(e) => {
                  e.preventDefault()
                  dropOn(mood)
                }}
                onDragEnd={() => {
                  setDragId(null)
                  setDropId(null)
                }}
                className={cn(
                  'border-b border-border align-top last:border-0',
                  !mood.isActive && 'opacity-70',
                  dragId === mood.id && 'opacity-40',
                  dropId === mood.id && dragId !== mood.id && 'bg-primary/10 outline outline-2 outline-primary',
                )}
              >
                <td className="px-3 py-2">
                  <div className="flex items-center gap-1">
                    <span className="cursor-grab text-muted-foreground active:cursor-grabbing" title="Drag to move">
                      <GripVertical className="size-4" />
                    </span>
                    <span className="w-5 text-center text-xs text-muted-foreground">{i + 1}</span>
                    <button
                      onClick={() => move(mood, -1)}
                      disabled={ordering || i === 0}
                      aria-label="Move up"
                      className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      onClick={() => move(mood, 1)}
                      disabled={ordering || i === visible.length - 1}
                      aria-label="Move down"
                      className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                    >
                      <ArrowDown className="size-4" />
                    </button>
                  </div>
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    {mood.photoUrl ? (
                      <img src={mood.photoUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <span className="text-xl">{mood.emoji}</span>
                    )}
                    <div>
                      <div className="font-medium">{mood.nameEn}</div>
                      <div className="text-muted-foreground" dir="rtl">{mood.nameAr}</div>
                      <div className="text-xs text-muted-foreground">
                        {groupLabels[mood.group]}
                        {(mood.startsAt || mood.endsAt) &&
                          ` · ${toDateInput(mood.startsAt) || '…'} → ${toDateInput(mood.endsAt) || '…'}`}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="max-w-xs px-3 py-2 text-muted-foreground">{mood.foodsEn}</td>
                <td className="max-w-xs px-3 py-2">
                  <div>{ruleSummary(mood)}</div>
                  {mood.matchNotes && <div className="text-xs text-muted-foreground">Note: {mood.matchNotes}</div>}
                </td>
                <td className="px-3 py-2">
                  <Switch checked={mood.isActive} onChange={() => toggleActive(mood)} />
                </td>
                <td className="whitespace-nowrap px-3 py-2">
                  <button onClick={() => startEdit(mood)} className="mr-3 text-muted-foreground hover:text-foreground">
                    Edit
                  </button>
                  <button onClick={() => remove(mood)} className="text-destructive">
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {!loading && visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                  No moods here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
