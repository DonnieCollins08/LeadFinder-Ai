import { useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DndContext, useDraggable, useDroppable, type DragEndEvent, PointerSensor, KeyboardSensor, useSensor, useSensors } from '@dnd-kit/core';
import { toast } from 'sonner';
import { Bookmark, Plus, Trash2, Ban, Download, Phone } from 'lucide-react';
import { api, download } from '@/lib/api';
import { cn, date, dateTime, money, STATUS_LABELS, STATUSES } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Badge, Button, Dialog, DialogContent, Empty, ErrorNote, Field, Input, Select, Skeleton, Textarea, ScoreMeter } from '@/components/ui';
import { LeadDetail, WebsiteBadge } from '@/components/leads';
import { PageHeader, UpgradeLink } from '@/components/shell';

function useProspects(qs: string) { return useQuery({ queryKey: ['prospects', qs], queryFn: () => api(`/prospects?${qs}`) }); }
function useLists() { return useQuery({ queryKey: ['lists'], queryFn: () => api('/lists') }); }

export function SavedPage() {
  const [sp, setSp] = useSearchParams();
  const me = useMe();
  const qs = sp.toString();
  const q = useProspects(qs);
  const lists = useLists();
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n); };
  const rows = q.data?.prospects || [];
  const tags = [...new Set(rows.flatMap((r: any) => r.tags))] as string[];
  return <div>
    <PageHeader title="Saved prospects" description="Your private prospect list. Nobody else can see it." actions={me.data?.entitlement.isPro
      ? <Button variant="secondary" onClick={() => download('/exports', { scope: sp.get('list') ? 'list' : 'saved', listId: sp.get('list') ? Number(sp.get('list')) : undefined, status: sp.get('status') || undefined }).catch((e) => toast.error(e.message))}><Download className="size-4" />Export CSV</Button>
      : <UpgradeLink source="saved_export" variant="secondary">Export CSV with Pro</UpgradeLink>} />
    <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <Select aria-label="Filter by status" className="sm:w-48" value={sp.get('status') || ''} onChange={(e) => set('status', e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</Select>
      <Select aria-label="Filter by list" className="sm:w-48" value={sp.get('list') || ''} onChange={(e) => set('list', e.target.value)}><option value="">All lists</option>{lists.data?.lists.map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
      {tags.length > 0 && <Select aria-label="Filter by tag" className="sm:w-40" value={sp.get('tag') || ''} onChange={(e) => set('tag', e.target.value)}><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</Select>}
      <Select aria-label="Sort" className="sm:w-48" value={sp.get('sort') || ''} onChange={(e) => set('sort', e.target.value)}><option value="">Recently updated</option><option value="follow_up">Follow-up date</option><option value="score">Opportunity score</option><option value="value">Estimated value</option><option value="name">Name</option></Select>
    </div>
    {q.isLoading ? <Skeleton className="h-40" /> : q.error ? <ErrorNote error={q.error} /> : rows.length === 0 ? <Empty icon={<Bookmark className="size-6" />} title={qs ? 'No prospects match these filters' : 'No saved prospects yet'} action={<Button asChild><Link to="/app/search">Find prospects</Link></Button>}>Open a lead from search and choose Save prospect.</Empty> :
      <div className="overflow-x-auto rounded-lg border border-line bg-surface"><table className="w-full text-sm">
        <thead className="border-b border-line text-left text-xs text-muted"><tr><th className="px-3 py-2.5 font-medium">Business</th><th className="px-3 py-2.5 font-medium">Status</th><th className="px-3 py-2.5 font-medium">Score</th><th className="px-3 py-2.5 font-medium">Follow-up</th><th className="px-3 py-2.5 font-medium">Value</th><th className="px-3 py-2.5 font-medium">Tags</th></tr></thead>
        <tbody>{rows.map((r: any) => <tr key={r.id} className="border-b border-line last:border-0 hover:bg-ink/[.025]">
          <td className="px-3 py-3"><Link to={`/app/saved/${r.id}`} className="font-medium hover:underline">{r.name}</Link><div className="text-xs text-muted">{r.city || r.state}{r.phoneDisplay && ` · ${r.phoneDisplay}`}</div></td>
          <td className="px-3 py-3"><Badge tone={r.do_not_contact ? 'danger' : r.status === 'closed_won' ? 'sign' : 'neutral'}>{STATUS_LABELS[r.status]}</Badge></td>
          <td className="px-3 py-3">{r.score != null && <ScoreMeter score={r.score} />}</td>
          <td className={cn('px-3 py-3 whitespace-nowrap', r.follow_up_at && new Date(r.follow_up_at) <= new Date() && 'font-medium text-amber')}>{date(r.follow_up_at)}</td>
          <td className="px-3 py-3 tabular-nums">{money(r.estimated_value_cents)}</td>
          <td className="px-3 py-3"><div className="flex flex-wrap gap-1">{r.tags.map((t: string) => <Badge key={t} tone="outline">{t}</Badge>)}</div></td>
        </tr>)}</tbody></table></div>}
  </div>;
}

export function ProspectPage() {
  const { id } = useParams(); const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['prospect', id], queryFn: () => api(`/prospects/${id}`) });
  const lists = useLists();
  const [note, setNote] = useState(''); const [tag, setTag] = useState('');
  const [contact, setContact] = useState({ channel: 'call', outcome: '' });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['prospect', id] }); qc.invalidateQueries({ queryKey: ['prospects'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); };
  const patch = useMutation({ mutationFn: (b: any) => api(`/prospects/${id}`, { method: 'PATCH', body: b }), onSuccess: () => { toast.success('Updated'); refresh(); }, onError: (e: any) => toast.error(e.message) });
  const addNote = useMutation({ mutationFn: () => api(`/prospects/${id}/notes`, { body: { body: note } }), onSuccess: () => { setNote(''); refresh(); }, onError: (e: any) => toast.error(e.message) });
  const delNote = useMutation({ mutationFn: (nid: number) => api(`/prospects/${id}/notes/${nid}`, { method: 'DELETE' }), onSuccess: refresh });
  const logContact = useMutation({ mutationFn: () => api(`/prospects/${id}/contacts`, { body: contact }), onSuccess: () => { toast.success('Contact logged'); setContact({ channel: 'call', outcome: '' }); refresh(); }, onError: (e: any) => toast.error(e.message) });
  const member = useMutation({ mutationFn: (b: { listId: number; remove?: boolean }) => api(`/lists/${b.listId}/members`, { body: { prospectId: Number(id), remove: b.remove } }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => api(`/prospects/${id}`, { method: 'DELETE' }), onSuccess: () => { toast.success('Removed'); nav('/app/saved'); }, onError: (e: any) => toast.error(e.message) });
  const [showLead, setShowLead] = useState(false);
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.error) return <ErrorNote error={q.error} />;
  const p = q.data.prospect;
  return <div>
    <PageHeader title={p.name} description={<>{p.city || p.state} · <button className="underline" onClick={() => setShowLead(true)}>View lead details</button></>} actions={<>
      {p.phone && <Button asChild variant="secondary"><a href={`tel:${p.phone}`}><Phone className="size-4" />Call</a></Button>}
      <Button variant="ghost" onClick={() => confirm('Remove this prospect from your saved list?') && remove.mutate()}><Trash2 className="size-4" />Remove</Button></>} />
    {p.do_not_contact && <div className="mb-4 flex items-center gap-2 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"><Ban className="size-4" />Do not contact. This flag stays on the prospect until you clear it.</div>}
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <section className="rounded-lg border border-line bg-surface p-4"><h2 className="mb-3 font-semibold">Notes</h2>
          <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate(); }} className="space-y-2"><label htmlFor="note" className="sr-only">New note</label><Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you learn? Who's the decision-maker?" maxLength={10000} /><Button type="submit" size="sm" loading={addNote.isPending} disabled={!note.trim()}>Add note</Button></form>
          <ul className="mt-4 space-y-3">{q.data.notes.map((n: any) => <li key={n.id} className="group rounded-md border border-line p-3 text-sm"><p className="whitespace-pre-wrap">{n.body}</p><div className="mt-1 flex justify-between text-xs text-muted">{dateTime(n.created_at)}<button className="text-danger opacity-70 hover:opacity-100" onClick={() => delNote.mutate(n.id)}>Delete</button></div></li>)}</ul>
        </section>
        <section className="rounded-lg border border-line bg-surface p-4"><h2 className="mb-3 font-semibold">Contact history</h2>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); logContact.mutate(); }}>
            <Select aria-label="Channel" className="w-36" value={contact.channel} onChange={(e) => setContact({ ...contact, channel: e.target.value })}>{['call', 'email', 'visit', 'message', 'voicemail', 'meeting', 'other'].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</Select>
            <Input aria-label="Outcome" className="flex-1 min-w-40" placeholder="Outcome (e.g. left voicemail)" value={contact.outcome} onChange={(e) => setContact({ ...contact, outcome: e.target.value })} maxLength={120} />
            <Button type="submit" size="md" variant="secondary" loading={logContact.isPending} disabled={p.do_not_contact}>Log contact</Button>
          </form>
          <ol className="mt-4 space-y-2 text-sm">{q.data.history.map((h: any) => <li key={h.id} className="flex justify-between gap-3 border-b border-line/60 pb-2"><span><span className="font-medium capitalize">{h.channel}</span>{h.outcome && ` · ${h.outcome}`}</span><span className="text-xs text-muted">{dateTime(h.occurred_at)}</span></li>)}
            {!q.data.history.length && <li className="text-muted">No contact logged yet.</li>}</ol>
        </section>
        <section className="rounded-lg border border-line bg-surface p-4"><h2 className="mb-3 font-semibold">Pipeline history</h2><ol className="space-y-1 text-sm">{q.data.events.map((e: any, i: number) => <li key={i} className="flex justify-between"><span>{e.from_status ? `${STATUS_LABELS[e.from_status]} → ` : ''}{STATUS_LABELS[e.to_status]}</span><span className="text-xs text-muted">{dateTime(e.created_at)}</span></li>)}</ol></section>
      </div>
      <aside className="space-y-4">
        <div className="space-y-4 rounded-lg border border-line bg-surface p-4">
          <Field label="Status" id="p-status"><Select id="p-status" value={p.status} onChange={(e) => patch.mutate({ status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</Select></Field>
          <Field label="Follow-up date" id="p-fu"><Input id="p-fu" type="date" defaultValue={p.follow_up_at || ''} onBlur={(e) => e.target.value !== (p.follow_up_at || '') && patch.mutate({ followUpAt: e.target.value || null })} /></Field>
          <Field label="Estimated deal value (USD)" id="p-val"><Input id="p-val" type="number" min={0} step={50} defaultValue={p.estimated_value_cents != null ? p.estimated_value_cents / 100 : ''} onBlur={(e) => patch.mutate({ estimatedValue: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
          <div><span className="mb-1.5 block text-sm font-medium">Tags</span><div className="flex flex-wrap gap-1">{p.tags.map((t: string) => <button key={t} onClick={() => patch.mutate({ tags: p.tags.filter((x: string) => x !== t) })} aria-label={`Remove tag ${t}`}><Badge tone="outline">{t} ×</Badge></button>)}</div>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (tag.trim()) { patch.mutate({ tags: [...new Set([...p.tags, tag.trim()])] }); setTag(''); } }}><Input aria-label="New tag" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Add tag" maxLength={40} className="h-8" /><Button size="sm" variant="secondary" type="submit">Add</Button></form></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.do_not_contact} onChange={(e) => patch.mutate({ doNotContact: e.target.checked })} className="accent-[var(--color-danger)]" />Do not contact</label>
        </div>
        <div className="rounded-lg border border-line bg-surface p-4"><h2 className="mb-2 text-sm font-medium">Lists</h2>
          {lists.data?.lists.length ? lists.data.lists.map((l: any) => <label key={l.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={p.list_ids.includes(l.id)} onChange={(e) => member.mutate({ listId: l.id, remove: !e.target.checked })} className="accent-[var(--color-sign)]" />{l.name}</label>)
            : <p className="text-sm text-muted">No lists yet. <Link to="/app/lists" className="underline">Create one</Link>.</p>}</div>
        <div className="rounded-lg border border-line bg-surface p-4"><h2 className="mb-2 text-sm font-medium">Reminders</h2>
          {q.data.reminders.length ? q.data.reminders.map((r: any) => <label key={r.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={!!r.done_at} onChange={(e) => api(`/prospects/${id}/reminders/${r.id}`, { method: 'PATCH', body: { done: e.target.checked } }).then(refresh)} className="accent-[var(--color-sign)]" /><span className={r.done_at ? 'text-muted line-through' : ''}>Follow up {date(r.due_on)}</span></label>) : <p className="text-sm text-muted">Set a follow-up date to add a reminder.</p>}</div>
      </aside>
    </div>
    <Dialog open={showLead} onOpenChange={setShowLead}>{showLead && <DialogContent side title="Lead details"><LeadDetail id={p.business_id} onChanged={refresh} /></DialogContent>}</Dialog>
  </div>;
}

export function ListsPage() {
  const qc = useQueryClient();
  const q = useLists();
  const [name, setName] = useState(''); const [desc, setDesc] = useState('');
  const create = useMutation({ mutationFn: () => api('/lists', { body: { name, description: desc || undefined } }), onSuccess: () => { setName(''); setDesc(''); toast.success('List created'); qc.invalidateQueries({ queryKey: ['lists'] }); }, onError: (e: any) => toast.error(e.message) });
  const del = useMutation({ mutationFn: (id: number) => api(`/lists/${id}`, { method: 'DELETE' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['lists'] }) });
  const rename = (l: any) => { const n = prompt('Rename list', l.name); if (n && n !== l.name) api(`/lists/${l.id}`, { method: 'PATCH', body: { name: n } }).then(() => qc.invalidateQueries({ queryKey: ['lists'] })).catch((e) => toast.error(e.message)); };
  return <div>
    <PageHeader title="Prospect lists" description="Group saved prospects however you work: by campaign, territory or service." />
    <form className="mb-6 flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:flex-row" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
      <Input aria-label="List name" placeholder="List name, e.g. Toledo towing" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
      <Input aria-label="Description" placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} />
      <Button type="submit" loading={create.isPending}><Plus className="size-4" />Create list</Button>
    </form>
    {q.isLoading ? <Skeleton className="h-24" /> : !q.data?.lists.length ? <Empty title="No lists yet">Create a list, then add saved prospects to it from their page.</Empty> :
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">{q.data.lists.map((l: any) => <li key={l.id} className="flex items-center justify-between gap-3 p-4">
        <Link to={`/app/saved?list=${l.id}`} className="min-w-0"><span className="font-medium hover:underline">{l.name}</span><span className="block truncate text-sm text-muted">{l.count} prospects{l.description && ` · ${l.description}`}</span></Link>
        <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => rename(l)}>Rename</Button><Button size="sm" variant="ghost" onClick={() => confirm(`Delete "${l.name}"? Prospects stay saved.`) && del.mutate(l.id)}>Delete</Button></div></li>)}</ul>}
  </div>;
}

const COLUMNS = ['new', 'contacted', 'follow_up', 'interested', 'meeting', 'proposal', 'closed_won', 'not_interested'];

export function PipelinePage() {
  const qc = useQueryClient();
  const q = useProspects('');
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const move = useMutation({ mutationFn: (b: { id: number; status: string }) => api(`/prospects/${b.id}`, { method: 'PATCH', body: { status: b.status } }),
    onMutate: async (b) => { qc.setQueryData(['prospects', ''], (old: any) => old && ({ prospects: old.prospects.map((p: any) => p.id === b.id ? { ...p, status: b.status } : p) })); },
    onError: (e: any) => { toast.error(e.message); qc.invalidateQueries({ queryKey: ['prospects'] }); }, onSettled: () => qc.invalidateQueries({ queryKey: ['dashboard'] }) });
  const onEnd = (e: DragEndEvent) => { if (e.over && e.active.data.current?.status !== e.over.id) move.mutate({ id: Number(e.active.id), status: String(e.over.id) }); };
  const rows = (q.data?.prospects || []).filter((p: any) => !p.do_not_contact);
  const col = (s: string) => rows.filter((p: any) => (s === 'new' ? ['new', 'not_contacted'].includes(p.status) : s === 'contacted' ? ['contacted', 'no_answer'].includes(p.status) : p.status === s));
  return <div>
    <PageHeader title="Sales pipeline" description="Drag prospects between stages, or use each card's menu on touch screens. Do-not-contact prospects are hidden." />
    {q.isLoading ? <Skeleton className="h-64" /> : !rows.length ? <Empty title="Your pipeline is empty" action={<Button asChild><Link to="/app/search">Find prospects</Link></Button>}>Save prospects from search and they start in New.</Empty> :
      <DndContext sensors={sensors} onDragEnd={onEnd}><div className="flex gap-3 overflow-x-auto pb-4">{COLUMNS.map((s) => <Column key={s} status={s} items={col(s)} onMove={(id, st) => move.mutate({ id, status: st })} />)}</div></DndContext>}
  </div>;
}

function Column({ status, items, onMove }: { status: string; items: any[]; onMove: (id: number, s: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const total = items.reduce((a, p) => a + (p.estimated_value_cents || 0), 0);
  return <section ref={setNodeRef} aria-label={STATUS_LABELS[status]} className={cn('flex w-64 shrink-0 flex-col rounded-lg border bg-surface/60 p-2', isOver ? 'border-sign' : 'border-line')}>
    <header className="flex items-baseline justify-between px-1 pb-2"><h2 className="text-sm font-medium">{STATUS_LABELS[status]}</h2><span className="text-xs text-muted">{items.length}{total ? ` · ${money(total)}` : ''}</span></header>
    <div className="flex min-h-24 flex-col gap-2">{items.map((p) => <Card key={p.id} p={p} onMove={onMove} />)}</div>
  </section>;
}
function Card({ p, onMove }: { p: any; onMove: (id: number, s: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: p.id, data: { status: p.status } });
  return <div ref={setNodeRef} style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined} className={cn('rounded-md border border-line bg-surface p-3 text-sm shadow-sm', isDragging && 'z-10 opacity-80 shadow-lg')} {...attributes} {...listeners}>
    <Link to={`/app/saved/${p.id}`} className="font-medium hover:underline" onPointerDown={(e) => e.stopPropagation()}>{p.name}</Link>
    <div className="mt-0.5 text-xs text-muted">{p.city || p.state}{p.estimated_value_cents ? ` · ${money(p.estimated_value_cents)}` : ''}</div>
    {p.follow_up_at && <div className="mt-1 text-xs text-amber">Follow up {date(p.follow_up_at)}</div>}
    <label className="sr-only" htmlFor={`mv-${p.id}`}>Move {p.name}</label>
    <select id={`mv-${p.id}`} className="mt-2 w-full rounded border border-line bg-transparent px-1 py-0.5 text-xs text-muted" value="" onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => e.target.value && onMove(p.id, e.target.value)}>
      <option value="">Move to…</option>{COLUMNS.filter((c) => c !== p.status).map((c) => <option key={c} value={c}>{STATUS_LABELS[c]}</option>)}</select>
  </div>;
}
export { WebsiteBadge };
