import { useEffect, useRef, useState } from 'react'
import { api, UnauthorizedError, type FoodCategoryKind, type MasterDataItemFull, type MasterDataKind } from '@/lib/api'
import { useNavigate } from 'react-router-dom'
import { EmojiPicker } from '@/components/EmojiPicker'
import { PhotoCropper } from '@/components/PhotoCropper'

const emptyForm = { nameEn: '', nameAr: '', sortOrder: 0, icon: '', photoUrl: '', showOnHome: true, kind: 'CUISINE' as FoodCategoryKind }
const KIND_LABEL: Record<FoodCategoryKind, string> = { CUISINE: 'Cuisine', DISH: 'Dish', PLACE: 'Place type' }

interface MasterDataListProps {
  kind: MasterDataKind
  showIcon?: boolean
}

export function MasterDataList({ kind, showIcon }: MasterDataListProps) {
  // Food categories are the customer app's Home cuisine circles: they also
  // take a photo (wins over the emoji) and a Show on Home switch.
  const homeCircle = kind === 'food-categories'
  const [uploading, setUploading] = useState(false)
  // The picture being framed in the zoom/move window, if open.
  const [cropping, setCropping] = useState<{ source: Blob; name: string } | null>(null)
  const navigate = useNavigate()
  const [items, setItems] = useState<MasterDataItemFull[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const editingIdRef = useRef<string | null>(null)
  useEffect(() => {
    editingIdRef.current = editingId
  }, [editingId])

  const load = () => {
    setLoading(true)
    api
      .masterData(kind)
      .then((rows) => {
        setItems(rows)
        // A new item goes to the end unless the admin types another position.
        setForm((f) => (editingIdRef.current ? f : { ...f, sortOrder: rows.length }))
      })
      .catch((err) => {
        if (err instanceof UnauthorizedError) navigate('/login', { replace: true })
        else setError('Could not reach the server.')
      })
      .finally(() => setLoading(false))
  }

  useEffect(load, [kind])

  const resetForm = () => {
    setForm({ ...emptyForm, sortOrder: items.length })
    setEditingId(null)
  }

  const startEdit = (item: MasterDataItemFull) => {
    setEditingId(item.id)
    setForm({
      nameEn: item.nameEn,
      nameAr: item.nameAr,
      sortOrder: item.sortOrder,
      icon: item.icon ?? '',
      photoUrl: item.photoUrl ?? '',
      showOnHome: item.showOnHome ?? true,
      kind: item.kind ?? 'CUISINE',
    })
  }

  const submit = async () => {
    setError(null)
    const payload = {
      nameEn: form.nameEn,
      nameAr: form.nameAr,
      sortOrder: Number(form.sortOrder) || 0,
      ...(showIcon ? { icon: form.icon || undefined } : {}),
      ...(homeCircle ? { photoUrl: form.photoUrl || null, showOnHome: form.showOnHome, kind: form.kind } : {}),
    }
    try {
      if (editingId) {
        await api.updateMasterDataItem(kind, editingId, payload)
      } else {
        await api.createMasterDataItem(kind, payload)
      }
      // Saving at a position renumbers the others on the server, so reload the list.
      resetForm()
      editingIdRef.current = null
      load()
    } catch {
      setError('Save failed.')
    }
  }

  // Re-frame the photo already saved: load it back into the window.
  const adjustPhoto = async () => {
    if (!form.photoUrl) return
    setError(null)
    try {
      const res = await fetch(form.photoUrl)
      if (!res.ok) throw new Error()
      setCropping({ source: await res.blob(), name: 'photo' })
    } catch {
      setError('Could not open the saved photo. Use Change photo and pick the file again.')
    }
  }

  const uploadPhoto = async (file: File | undefined) => {
    if (!file) return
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

  const toggleHome = async (item: MasterDataItemFull) => {
    const updated = await api.updateMasterDataItem(kind, item.id, { nameEn: item.nameEn, nameAr: item.nameAr, showOnHome: !(item.showOnHome ?? true) })
    setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)))
  }

  const toggleActive = async (item: MasterDataItemFull) => {
    const updated = await api.updateMasterDataItem(kind, item.id, { isActive: !item.isActive })
    setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)))
  }

  const remove = async (id: string) => {
    await api.deleteMasterDataItem(kind, id)
    setItems((prev) => prev.filter((i) => i.id !== id))
    if (editingId === id) resetForm()
  }

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="mb-3 text-sm font-semibold text-primary">{editingId ? 'Edit item' : 'Add item'}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            value={form.nameEn}
            onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))}
            placeholder="Name (English)"
            className="rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <input
            value={form.nameAr}
            onChange={(e) => setForm((f) => ({ ...f, nameAr: e.target.value }))}
            placeholder="Name (Arabic)"
            className="rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <input
            type="number"
            value={form.sortOrder}
            onChange={(e) => setForm((f) => ({ ...f, sortOrder: Number(e.target.value) }))}
            placeholder="Position (0 = first)"
            title="Position in the list: 0 = first. The others move down automatically."
            className="rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
          {showIcon && (
            <EmojiPicker value={form.icon} onChange={(icon) => setForm((f) => ({ ...f, icon }))} allowClear />
          )}
        </div>
        {homeCircle && (
          <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg border border-border p-3">
            <div className="flex items-center gap-3">
              {form.photoUrl ? (
                <img src={form.photoUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-2xl">{form.icon || '🍽️'}</div>
              )}
              <div className="text-xs text-muted-foreground">
                Home circle: the photo wins over the emoji.
                <br />
                No photo and no emoji: a photo from a restaurant serving it.
              </div>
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
              <button type="button" onClick={adjustPhoto} disabled={uploading} className="rounded-lg border border-border px-3 py-2 text-sm hover:border-primary">
                Adjust photo
              </button>
            )}
            {cropping && (
              <PhotoCropper
                source={cropping.source}
                name={cropping.name}
                onCancel={() => setCropping(null)}
                onDone={(file) => {
                  setCropping(null)
                  void uploadPhoto(file)
                }}
              />
            )}
            {form.photoUrl && (
              <button type="button" onClick={() => setForm((f) => ({ ...f, photoUrl: '' }))} className="text-sm text-destructive">
                Remove photo
              </button>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.showOnHome} onChange={(e) => setForm((f) => ({ ...f, showOnHome: e.target.checked }))} />
              Show on Home
            </label>
            <label className="flex items-center gap-2 text-sm">
              Section in "See all"
              <select
                value={form.kind}
                onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as FoodCategoryKind }))}
                className="rounded-md border border-input bg-background px-2 py-1"
              >
                <option value="CUISINE">Cuisine (Iraqi, Asian, Fast food…)</option>
                <option value="DISH">Dish (Shawarma, Pizza, Dolma…)</option>
                <option value="PLACE">Place type (Food truck, Stall)</option>
              </select>
            </label>
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <button
            onClick={submit}
            disabled={!form.nameEn.trim() || !form.nameAr.trim()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {editingId ? 'Save Changes' : 'Add'}
          </button>
          {editingId && (
            <button onClick={resetForm} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              {homeCircle && <th className="px-4 py-2 font-medium">Circle</th>}
              <th className="px-4 py-2 font-medium">English</th>
              <th className="px-4 py-2 font-medium">Arabic</th>
              {homeCircle && <th className="px-4 py-2 font-medium">Section</th>}
              <th className="px-4 py-2 font-medium">Order</th>
              {homeCircle && <th className="px-4 py-2 font-medium">Home</th>}
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-border last:border-0">
                {homeCircle && (
                  <td className="px-4 py-2">
                    {item.photoUrl ? (
                      <img src={item.photoUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-lg">{item.icon || '—'}</div>
                    )}
                  </td>
                )}
                <td className="px-4 py-2">{item.nameEn}</td>
                <td className="px-4 py-2">{item.nameAr}</td>
                {homeCircle && <td className="px-4 py-2 text-muted-foreground">{KIND_LABEL[item.kind ?? 'CUISINE']}</td>}
                <td className="px-4 py-2 text-muted-foreground">{item.sortOrder}</td>
                {homeCircle && (
                  <td className="px-4 py-2">
                    <button
                      onClick={() => toggleHome(item)}
                      className={
                        item.showOnHome ?? true
                          ? 'rounded-full bg-primary/15 px-2.5 py-1 text-xs text-primary'
                          : 'rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground'
                      }
                    >
                      {item.showOnHome ?? true ? 'On Home' : 'Hidden'}
                    </button>
                  </td>
                )}
                <td className="px-4 py-2">
                  <button
                    onClick={() => toggleActive(item)}
                    className={
                      item.isActive
                        ? 'rounded-full bg-success/15 px-2.5 py-1 text-xs text-success'
                        : 'rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground'
                    }
                  >
                    {item.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="px-4 py-2">
                  <button onClick={() => startEdit(item)} className="mr-3 text-muted-foreground hover:text-foreground">
                    Edit
                  </button>
                  <button onClick={() => remove(item.id)} className="text-destructive">
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={homeCircle ? 7 : 5} className="px-4 py-6 text-center text-muted-foreground">
                  No items yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
