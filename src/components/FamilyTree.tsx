import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Minus, X, Search, Hand, Camera, Users, RotateCcw, User,
  Heart, Baby, ChevronDown, Save,
} from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';
import type { Person } from '../types';
import { birthYear, initialsAvatar } from '../utils';
import EmptyState from './EmptyState';
import PersonModal from './PersonModal';
import { buildLayout, relatedIds } from '../tree/layout';
import type { LayoutNode } from '../tree/layout';

type View = { x: number; y: number; k: number };
type LinkKind = 'parent' | 'spouse' | 'child';
type Prefill = { kind: LinkKind; personId: number } | null;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const oppositeGender = (p: Person): 'male' | 'female' => (p.gender === 'male' ? 'female' : 'male');

export default function FamilyTree() {
  const { persons, addPerson, updatePerson, uploadAvatar, currentUser } = useApp();
  const { t } = useI18n();
  const { toast } = useToast();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [modalId, setModalId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [prefill, setPrefill] = useState<Prefill>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<View>(view);
  const movedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ dist: 0, k: 1, cx: 0, cy: 0, vx: 0, vy: 0 });
  const pendingFocus = useRef<number | null>(null);
  viewRef.current = view;

  const me = useMemo(() => persons.find((p) => p.is_me) ?? null, [persons]);
  const layout = useMemo(() => buildLayout(persons, { focusId: me?.id ?? null }), [persons, me?.id]);

  const selected = useMemo(() => persons.find((p) => p.id === selectedId) ?? null, [persons, selectedId]);
  const modalPerson = useMemo(() => persons.find((p) => p.id === modalId) ?? null, [persons, modalId]);

  useEffect(() => {
    if (selectedId != null && !persons.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [persons, selectedId]);
  useEffect(() => {
    if (modalId != null && !persons.some((p) => p.id === modalId)) setModalId(null);
  }, [persons, modalId]);

  const highlight = useMemo(() => {
    if (selectedId == null) return null;
    const set = relatedIds(persons, selectedId);
    set.add(selectedId);
    return set;
  }, [selectedId, persons]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return persons
      .filter((p) => p.full_name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [search, persons]);

  const viewport = () => {
    const el = wrapRef.current;
    if (!el) return { w: 800, h: 600 };
    return { w: el.clientWidth || 800, h: el.clientHeight || 600 };
  };

  const animateTo = useCallback((target: View) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const from = viewRef.current;
    const t0 = performance.now();
    const dur = 380;
    const tick = (now: number) => {
      const raw = clamp((now - t0) / dur, 0, 1);
      const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      setView({
        x: from.x + (target.x - from.x) * e,
        y: from.y + (target.y - from.y) * e,
        k: from.k + (target.k - from.k) * e,
      });
      if (raw < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const fit = useCallback(() => {
    if (!layout.nodes.length) return;
    const { w, h } = viewport();
    const k = clamp(Math.min(w / layout.width, h / layout.height), 0.22, 1.1);
    animateTo({
      k,
      x: (w - layout.width * k) / 2 - layout.bounds.minX * k,
      y: (h - layout.height * k) / 2 - layout.bounds.minY * k,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, animateTo]);

  const focusOn = useCallback(
    (id: number, zoomTo = 1) => {
      const node = layout.nodeById.get(id);
      if (!node) return;
      const { w, h } = viewport();
      const k = clamp(zoomTo, 0.3, 1.8);
      animateTo({
        k,
        x: w / 2 - (node.x + node.w / 2) * k,
        y: h / 2 - (node.y + node.h / 2) * k,
      });
    },
    [layout, animateTo],
  );

  useEffect(() => {
    if (movedRef.current) return;
    const raf = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(raf);
  }, [fit, persons.length]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let last = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (movedRef.current || (w === last.w && h === last.h)) return;
      last = { w, h };
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  useEffect(() => {
    const id = pendingFocus.current;
    if (id == null || !layout.nodeById.has(id)) return;
    pendingFocus.current = null;
    focusOn(id, Math.max(viewRef.current.k, 0.8));
  }, [layout, focusOn]);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    movedRef.current = true;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const v = viewRef.current;
      gesture.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        k: v.k,
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
        vx: v.x,
        vy: v.y,
      };
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    const prev = pointers.current.get(e.pointerId)!;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const rect = wrapRef.current?.getBoundingClientRect();
      const g = gesture.current;
      if (!rect || !g.dist) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const k = clamp(g.k * (dist / g.dist), 0.2, 2.2);
      const scale = k / g.k;
      const cx = (a.x + b.x) / 2 - rect.left;
      const cy = (a.y + b.y) / 2 - rect.top;
      setView({
        k,
        x: cx - (g.cx - rect.left - g.vx) * scale,
        y: cy - (g.cy - rect.top - g.vy) * scale,
      });
      return;
    }

    const v = viewRef.current;
    setView({ ...v, x: v.x + (e.clientX - prev.x), y: v.y + (e.clientY - prev.y) });
  };

  const endPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current.dist = 0;
  };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      movedRef.current = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const v = viewRef.current;
      const k = clamp(v.k * Math.exp(-e.deltaY * 0.0015), 0.2, 2.2);
      const scale = k / v.k;
      setView({ k, x: px - (px - v.x) * scale, y: py - (py - v.y) * scale });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const zoomBy = (factor: number) => {
    const { w, h } = viewport();
    const v = viewRef.current;
    const k = clamp(v.k * factor, 0.2, 2.2);
    const scale = k / v.k;
    movedRef.current = true;
    animateTo({ k, x: w / 2 - (w / 2 - v.x) * scale, y: h / 2 - (h / 2 - v.y) * scale });
  };

  const openAdd = (link: Prefill = null) => {
    setPrefill(link);
    setIsAdding(true);
  };

  const handleSubmit = async (payload: {
    data: Omit<Person, 'id' | 'user_id'>;
    links: { parents: number[]; spouseId: number | null; childIds: number[] };
  }) => {
    const { parents, spouseId, childIds } = payload.links;
    const created = await addPerson({ ...payload.data, parent_ids: parents });

    if (spouseId != null) {
      await updatePerson(created.id, { spouse_id: spouseId });
      await updatePerson(spouseId, { spouse_id: created.id });
    }
    for (const cid of childIds) {
      const child = persons.find((p) => p.id === cid);
      if (child) await updatePerson(cid, { parent_ids: [...child.parent_ids, created.id] });
    }

    setIsAdding(false);
    setPrefill(null);
    setSelectedId(created.id);
    pendingFocus.current = created.id;
  };

  const countRelatives = (p: Person) => ({
    parents: p.parent_ids.filter((id) => persons.some((x) => x.id === id)).length,
    children: persons.filter((x) => x.parent_ids.includes(p.id)).length,
    spouse: persons.some((x) => x.id === p.spouse_id) ? 1 : 0,
  });

  const addForm = isAdding && (
    <AddForm
      persons={persons}
      prefill={prefill}
      onClose={() => {
        setIsAdding(false);
        setPrefill(null);
      }}
      onSubmit={handleSubmit}
      uploadAvatar={uploadAvatar}
    />
  );

  if (persons.length === 0) {
    return (
      <div className="w-full main-frame bg-paper flex flex-col">
        <Header onAdd={() => openAdd()} count={0} />
        <div className="flex-1 px-4 pb-10">
          <div className="card-warm max-w-3xl mx-auto">
            <EmptyState icon={Users} title={t('tree.emptyTitle')} description={t('tree.emptyText')} />
            <div className="pb-10 flex justify-center">
              <button onClick={() => openAdd()} className="btn-primary flex items-center gap-2">
                <Plus size={20} /> {t('tree.addFirst')}
              </button>
            </div>
          </div>
        </div>
        {addForm}
      </div>
    );
  }

  return (
    <div className="w-full tree-page bg-paper flex flex-col overflow-hidden">
      <Header
        onAdd={() => openAdd()}
        count={persons.length}
        subtitle={me ? t('tree.subtitleCenter', { name: me.full_name }) : t('tree.subtitleHint')}
      />

      <div className="px-3 md:px-6 pb-2 md:pb-3 flex flex-col gap-2" style={{ flex: '1 1 auto', minHeight: 0 }}>
        <Toolbar
          search={search}
          setSearch={setSearch}
          results={searchResults}
          onPick={(p) => {
            setSelectedId(p.id);
            focusOn(p.id, Math.max(viewRef.current.k, 0.85));
            setSearch('');
          }}
          onFit={fit}
          onMe={() => {
            if (me) {
              setSelectedId(me.id);
              focusOn(me.id, 1);
            } else openAdd();
          }}
          hasMe={!!me}
          onZoomIn={() => zoomBy(1.25)}
          onZoomOut={() => zoomBy(0.8)}
          onReset={() => {
            movedRef.current = true;
            setSelectedId(null);
            setSearch('');
            fit();
          }}
          zoom={view.k}
        />

        <div
          ref={wrapRef}
          className="relative flex-1 min-h-[420px] md:min-h-[520px] rounded-[2rem] overflow-hidden shadow-warm-lg tree-canvas"
        >
          <svg
            className="w-full h-full block tree-svg"
            style={{ touchAction: 'none', cursor: pointers.current.size ? 'grabbing' : 'grab' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            onPointerLeave={endPointer}
          >
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {layout.labels.map((l) => (
                <text key={`gen-${l.generation}`} x={layout.bounds.minX + 8} y={l.y - 12} className="tree-gen-label">
                  {l.labelKey ? t(l.labelKey) : t('tree.genN', { n: l.generation + 1 })}
                </text>
              ))}

              <g>
                {layout.links.map((link) => {
                  const active = !!highlight && (highlight.has(link.from) || highlight.has(link.to));
                  const dim = !!highlight && !active;
                  return (
                    <path
                      key={link.id}
                      d={link.d}
                      className={`tree-link tree-link-${link.kind}${active ? ' is-active' : ''}${dim ? ' is-dim' : ''}`}
                    />
                  );
                })}
              </g>

              {layout.nodes.map((node) => (
                <Card
                  key={node.id}
                  node={node}
                  selected={selectedId === node.id}
                  related={!!highlight?.has(node.id)}
                  dim={!!highlight && !highlight.has(node.id)}
                  isMe={!!node.person.is_me}
                  isYou={!!node.person.linked_user_id && node.person.linked_user_id === currentUser?.id}
                  onSelect={() => setSelectedId(node.id)}
                  onOpen={() => setModalId(node.id)}
                />
              ))}
            </g>
          </svg>

          <div className="absolute left-3 top-3 flex items-center gap-2 rounded-xl bg-white/80 dark:bg-black/40 px-3 py-1.5 text-[11px] font-medium text-bark/60 dark:text-white/60 pointer-events-none backdrop-blur-sm">
            <Hand size={13} />
            <span className="hidden sm:inline">{t('tree.hint')}</span>
            <span className="sm:hidden">{t('tree.hintMobile')}</span>
          </div>

          {selected && (
            <SelectionBar
              key={selected.id}
              person={selected}
              relatives={countRelatives(selected)}
              onOpen={() => setModalId(selected.id)}
              onClose={() => setSelectedId(null)}
              onAdd={(kind) => openAdd({ kind, personId: selected.id })}
              onSave={async (patch) => {
                await updatePerson(selected.id, patch);
                toast(t('tree.cardSaved'), 'success');
              }}
            />
          )}
        </div>
      </div>

      {modalPerson && (
        <PersonModal
          person={modalPerson}
          onClose={() => setModalId(null)}
          onDeleted={() => setSelectedId(null)}
        />
      )}

      {addForm}
    </div>
  );
}

/* ============================ Шапка и тулбар ============================ */

function Header({ onAdd, count, subtitle }: { onAdd: () => void; count: number; subtitle?: string }) {
  const { t } = useI18n();
  return (
    <div className="w-full px-3 md:px-6 pt-3 md:pt-4 pb-2 flex items-end justify-between gap-3 shrink-0">
      <div className="min-w-0">
        <h1 className="font-serif text-2xl md:text-3xl text-bark dark:text-white leading-tight">{t('tree.title')}</h1>
        <p className="text-bark/60 dark:text-white/60 text-xs md:text-sm mt-0.5 truncate">
          {count ? `${t('tree.count', { count })} · ${subtitle}` : subtitle}
        </p>
      </div>
      <button
        onClick={onAdd}
        className="btn-primary !px-4 md:!px-5 !py-2 text-sm flex items-center gap-2 shrink-0"
      >
        <Plus size={18} />
        <span className="hidden sm:inline">{t('tree.addPerson')}</span>
      </button>
    </div>
  );
}

function Toolbar({
  search,
  setSearch,
  results,
  onPick,
  onFit,
  onMe,
  hasMe,
  onZoomIn,
  onZoomOut,
  onReset,
  zoom,
}: {
  search: string;
  setSearch: (v: string) => void;
  results: Person[];
  onPick: (p: Person) => void;
  onFit: () => void;
  onMe: () => void;
  hasMe: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  zoom: number;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <div className="flex items-center gap-1.5">
        <ToolButton onClick={onMe} title={hasMe ? t('tree.showMe') : t('tree.markMe')}>
          <User size={18} />
        </ToolButton>
        <ToolButton onClick={onFit} title={t('tree.fit')}>
          <RotateCcw size={18} />
        </ToolButton>
      </div>

      <div className="relative flex-1 min-w-[180px] max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-bark/40 dark:text-white/40" size={18} />
        <input
          type="text"
          placeholder={t('tree.searchPlaceholder')}
          className="input pl-10"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search.trim() && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#232020] rounded-xl shadow-lg border border-bark/10 dark:border-white/10 max-h-64 overflow-y-auto z-30 animate-fade-in">
            {results.length === 0 ? (
              <p className="px-4 py-3 text-sm text-bark/50 dark:text-white/50">{t('tree.searchNone')}</p>
            ) : (
              results.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onPick(p)}
                  className="w-full text-left px-4 py-2 hover:bg-sage/10 dark:hover:bg-white/10 transition flex items-center gap-3"
                >
                  <img src={p.avatar_url || initialsAvatar(p.full_name)} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
                  <span className="text-sm text-bark dark:text-white/90 truncate">{p.full_name}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <div className="flex items-center rounded-xl bg-white/80 dark:bg-black/30 border border-bark/10 dark:border-white/10 overflow-hidden">
          <button onClick={onZoomOut} title={t('tree.zoomOut')} className="w-9 h-9 flex items-center justify-center text-bark/70 dark:text-white/70 hover:bg-sage/15 transition">
            <Minus size={16} />
          </button>
          <span className="text-[11px] tabular-nums text-bark/50 dark:text-white/50 w-11 text-center">{Math.round(zoom * 100)}%</span>
          <button onClick={onZoomIn} title={t('tree.zoomIn')} className="w-9 h-9 flex items-center justify-center text-bark/70 dark:text-white/70 hover:bg-sage/15 transition">
            <Plus size={16} />
          </button>
        </div>
        <ToolButton onClick={onReset} title={t('tree.reset')}>
          <X size={18} />
        </ToolButton>
      </div>
    </div>
  );
}

function ToolButton({ onClick, title, children }: { onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="w-9 h-9 rounded-xl bg-white/80 dark:bg-black/30 border border-bark/10 dark:border-white/10 flex items-center justify-center text-bark/70 dark:text-white/70 hover:text-terra hover:border-terra/40 transition"
    >
      {children}
    </button>
  );
}

/* ============================ Карточка человека ============================ */

function Card({
  node,
  selected,
  related,
  dim,
  isMe,
  isYou,
  onSelect,
  onOpen,
}: {
  node: LayoutNode;
  selected: boolean;
  related: boolean;
  dim: boolean;
  isMe: boolean;
  isYou: boolean;
  onSelect: () => void;
  onOpen: () => void;
}) {
  const { t } = useI18n();
  const p = node.person;
  const years = `${birthYear(p.birth_date)}${p.death_date ? ` – ${birthYear(p.death_date)}` : ''}`;
  const cls = isMe ? 'is-me' : p.gender === 'female' ? 'is-f' : 'is-m';
  const state = [selected && 'is-selected', related && 'is-related', dim && 'is-dim', p.death_date && 'is-gone']
    .filter(Boolean)
    .join(' ');

  return (
    <g
      className={`tree-card ${cls} ${state}`}
      transform={`translate(${node.x} ${node.y})`}
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.currentTarget.ownerSVGElement ?? e.currentTarget).setPointerCapture?.(e.pointerId);
        onSelect();
      }}
      onClick={onSelect}
      onDoubleClick={onOpen}
    >
      <rect width={node.w} height={node.h} rx={18} className="tree-card-bg" />
      <rect width={node.w} height={node.h} rx={18} className="tree-card-ring" />
      <foreignObject x={0} y={0} width={node.w} height={node.h}>
        <div className="flex flex-col items-center justify-center h-full px-2 gap-1 select-none pointer-events-none">
          <div className="relative">
            <img
              src={p.avatar_url || initialsAvatar(p.full_name)}
              alt=""
              className="w-11 h-11 rounded-full object-cover ring-2 ring-white dark:ring-[#2a2724] shadow-sm"
            />
            {isYou && (
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-sage border-2 border-white dark:border-[#2a2724]" />
            )}
          </div>
          <p className="tree-name font-serif font-bold text-center leading-tight w-full truncate">{p.full_name}</p>
          <p className="tree-years leading-none">{years || '—'}</p>
        </div>
      </foreignObject>
      {isMe && (
        <g transform={`translate(${node.w / 2} 0)`}>
          <text textAnchor="middle" y={-7} className="tree-badge-text">{t('tree.me')}</text>
        </g>
      )}
    </g>
  );
}

/* ============================ Панель выбранного ============================ */

function QuickField({ label, value, onChange, type = 'text' }: {
  label: string; value: string; onChange?: (v: string) => void; type?: string;
}) {
  return (
    <div>
      <label className="text-[10px] font-semibold uppercase tracking-wider text-bark/50 dark:text-white/40 mb-1 block">{label}</label>
      {onChange ? (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent text-sm text-bark dark:text-white/80 border-b border-bark/10 dark:border-white/10 focus:border-sage outline-none pb-0.5"
        />
      ) : (
        <p className="text-sm text-bark dark:text-white/80">{value || '—'}</p>
      )}
    </div>
  );
}

function SelectionBar({
  person,
  relatives,
  onOpen,
  onClose,
  onAdd,
  onSave,
}: {
  person: Person;
  relatives: { parents: number; children: number; spouse: number };
  onOpen: () => void;
  onClose: () => void;
  onAdd: (kind: LinkKind) => void;
  onSave: (patch: Partial<Person>) => Promise<void>;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(() => ({
    fullName: person.full_name,
    birthDate: person.birth_date ?? '',
    deathDate: person.death_date ?? '',
    city: person.city ?? '',
  }));
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        full_name: draft.fullName,
        birth_date: draft.birthDate || undefined,
        death_date: draft.deathDate || undefined,
        city: draft.city || undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const update = (key: string, val: string) => setDraft((d) => ({ ...d, [key]: val }));

  return (
    <aside className="absolute right-3 top-3 z-20 w-[280px] flex flex-col rounded-2xl bg-white/95 dark:bg-[#232020]/95 backdrop-blur border border-bark/10 dark:border-white/10 shadow-warm-lg overflow-hidden">
      <div className="flex items-center gap-3 px-3 py-2.5 border-b border-bark/10 dark:border-white/10">
        <img src={person.avatar_url || initialsAvatar(person.full_name)} alt=""
          className="w-10 h-10 rounded-full object-cover ring-2 ring-white dark:ring-[#2a2724] shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="font-serif font-bold text-bark dark:text-white text-sm truncate">{person.full_name}</p>
          <p className="text-[10px] text-bark/55 dark:text-white/55">
            {[
              t('tree.relations', { parents: relatives.parents, children: relatives.children }),
              relatives.spouse ? t('tree.spouse') : null,
            ].filter(Boolean).join(' · ')}
          </p>
        </div>
        <button onClick={onClose} title="Закрыть"
          className="w-7 h-7 rounded-full hover:bg-bark/5 dark:hover:bg-white/10 flex items-center justify-center text-bark/50 dark:text-white/50 shrink-0"
        >
          <X size={14} />
        </button>
      </div>

      <div className="px-3 py-2.5 space-y-2.5 overflow-y-auto flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-sage">{t('tree.quickEdit')}</p>
        <QuickField label={t('tree.fullName')} value={draft.fullName} onChange={(v) => update('fullName', v)} />
        <QuickField label={t('tree.birthDate')} value={draft.birthDate} onChange={(v) => update('birthDate', v)} type="date" />
        <QuickField label={t('tree.deathDate')} value={draft.deathDate} onChange={(v) => update('deathDate', v)} type="date" />
        <QuickField label={t('tree.city')} value={draft.city} onChange={(v) => update('city', v)} />
      </div>

      <div className="border-t border-bark/10 dark:border-white/10 p-2.5 space-y-2">
        <button onClick={handleSave} disabled={saving}
          className="w-full btn-primary text-sm flex items-center justify-center gap-1.5"
        >
          <Save size={15} /> {saving ? '…' : t('tree.saveCard')}
        </button>
        <div className="flex gap-1.5">
          <MiniAction onClick={() => onAdd('parent')} icon={Users} label={t('tree.addParent')} />
          <MiniAction onClick={() => onAdd('spouse')} icon={Heart} label={t('tree.addSpouse')} />
          <MiniAction onClick={() => onAdd('child')} icon={Baby} label={t('tree.addChild')} />
        </div>
        <button onClick={onOpen}
          className="w-full px-3 py-2 rounded-xl bg-sage text-white text-sm font-medium hover:bg-sageDark transition flex items-center justify-center gap-1.5"
        >
          {t('tree.openCard')} <ChevronDown size={14} />
        </button>
      </div>
    </aside>
  );
}

function MiniAction({ onClick, icon: Icon, label }: { onClick: () => void; icon: typeof Users; label: string }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-2 rounded-xl bg-bark/5 dark:bg-white/10 text-bark/80 dark:text-white/80 text-sm font-medium hover:bg-sage/20 dark:hover:bg-sage/25 transition flex items-center gap-1.5"
    >
      <Icon size={15} /> {label}
    </button>
  );
}

/* ============================ Форма добавления ============================ */

interface Draft {
  fullName: string;
  birthDate: string;
  deathDate: string;
  gender: 'male' | 'female';
  city: string;
  birthPlace: string;
  biography: string;
}

const emptyDraft: Draft = {
  fullName: '',
  birthDate: '',
  deathDate: '',
  gender: 'male',
  city: '',
  birthPlace: '',
  biography: '',
};

const RELATION_KEY: Record<LinkKind, string> = {
  parent: 'tree.parentFor',
  spouse: 'tree.spouseOf',
  child: 'tree.childOf',
};

function AddForm({
  persons,
  prefill,
  onClose,
  onSubmit,
  uploadAvatar,
}: {
  persons: Person[];
  prefill: Prefill;
  onClose: () => void;
  onSubmit: (payload: {
    data: Omit<Person, 'id' | 'user_id'>;
    links: { parents: number[]; spouseId: number | null; childIds: number[] };
  }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<string>;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [fatherId, setFatherId] = useState<number | null>(null);
  const [motherId, setMotherId] = useState<number | null>(null);
  const [spouseId, setSpouseId] = useState<number | null>(null);
  const [childIds, setChildIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const anchor = prefill ? persons.find((p) => p.id === prefill.personId) ?? null : null;

  useEffect(() => {
    if (!prefill || !anchor) return;
    if (prefill.kind === 'parent') {
      setDraft((d) => ({ ...d, gender: oppositeGender(anchor) }));
      setChildIds((prev) => (prev.includes(anchor.id) ? prev : [...prev, anchor.id]));
    }
    if (prefill.kind === 'spouse') {
      setDraft((d) => ({ ...d, gender: oppositeGender(anchor) }));
      setSpouseId(anchor.id);
    }
    if (prefill.kind === 'child') {
      if (anchor.gender === 'female') setMotherId(anchor.id);
      else setFatherId(anchor.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill?.personId, prefill?.kind]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const parents = [fatherId, motherId].filter((v): v is number => v != null);
  const conflictIds = new Set(parents.filter((id) => childIds.includes(id)));

  const save = async () => {
    setError('');
    if (!draft.fullName.trim()) return setError(t('tree.errName'));
    if (!draft.birthDate) return setError(t('tree.errBirth'));
    if (draft.deathDate && draft.deathDate < draft.birthDate)
      return setError(t('tree.errDeathBefore'));
    if (conflictIds.size) return setError(t('tree.errSpouseChild'));

    setBusy(true);
    try {
      const avatarUrl = avatarFile ? await uploadAvatar(avatarFile) : '';
      await onSubmit({
        data: {
          full_name: draft.fullName.trim(),
          birth_date: draft.birthDate,
          death_date: draft.deathDate || undefined,
          gender: draft.gender,
          city: draft.city.trim(),
          birth_place: draft.birthPlace.trim(),
          biography: draft.biography.trim(),
          avatar_url: avatarUrl,
          photos: [],
          parent_ids: [],
          spouse_id: undefined,
          pos_x: 0,
          pos_y: 0,
          is_me: false,
        },
        links: { parents, spouseId, childIds },
      });
    } catch (err: any) {
      setError(err?.message ?? t('common.error'));
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-bark/60 dark:bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-cream dark:bg-[#232020] w-full md:max-w-2xl sheet overflow-y-auto rounded-t-3xl md:rounded-[2rem] shadow-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center p-5 border-b border-bark/10 dark:border-white/10 sticky top-0 bg-cream/95 dark:bg-[#232020]/95 backdrop-blur z-10">
          <h3 className="font-serif text-xl font-bold text-bark dark:text-white">{t('tree.newPerson')}</h3>
          <button onClick={onClose} className="w-9 h-9 rounded-full hover:bg-bark/5 dark:hover:bg-white/10 flex items-center justify-center text-bark/60 dark:text-white/60">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 md:p-6 space-y-5">
          {prefill && anchor && (
            <div className="rounded-xl bg-sage/15 border border-sage/30 px-3 py-2 text-xs font-medium text-sageDark dark:text-sage">
              {t(RELATION_KEY[prefill.kind], { name: anchor.full_name })}
            </div>
          )}

          <div className="flex items-center gap-4">
            <label className="cursor-pointer w-20 h-20 rounded-full overflow-hidden bg-sage/10 border-2 border-dashed border-sage/40 flex items-center justify-center shrink-0 hover:border-sage transition">
              {avatarPreview ? (
                <img src={avatarPreview} alt="" className="w-full h-full object-cover" />
              ) : (
                <Camera className="text-sage" size={24} />
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setAvatarFile(f);
                    setAvatarPreview(URL.createObjectURL(f));
                  }
                }}
              />
            </label>
            <div className="flex-1">
              <p className="text-sm font-medium text-bark/80 dark:text-white/80 mb-1.5">{t('tree.gender')}</p>
              <div className="flex gap-2">
                <Choice active={draft.gender === 'male'} onClick={() => set('gender', 'male')}>{t('tree.f')}</Choice>
                <Choice active={draft.gender === 'female'} onClick={() => set('gender', 'female')}>{t('tree.m')}</Choice>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label={t('tree.fullName')} full>
              <input className="input" placeholder={t('tree.fullNamePlaceholder')} value={draft.fullName} onChange={(e) => set('fullName', e.target.value)} />
            </Field>
            <Field label={t('tree.birthDate')}>
              <input type="date" className="input" value={draft.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
            </Field>
            <Field label={`${t('tree.deathDate')} (${t('common.optional')})`}>
              <input type="date" className="input" value={draft.deathDate} onChange={(e) => set('deathDate', e.target.value)} />
            </Field>
            <Field label={t('tree.birthPlace')}>
              <input className="input" placeholder={t('tree.birthPlaceExample')} value={draft.birthPlace} onChange={(e) => set('birthPlace', e.target.value)} />
            </Field>
            <Field label={t('tree.city')}>
              <input className="input" placeholder={t('tree.cityExample')} value={draft.city} onChange={(e) => set('city', e.target.value)} />
            </Field>
            <Field label={t('tree.biography')} full>
              <textarea className="input h-24 resize-none" placeholder={t('tree.biographyPlaceholder')} value={draft.biography} onChange={(e) => set('biography', e.target.value)} />
            </Field>
          </div>

          <div>
            <p className="text-sm font-semibold text-bark dark:text-white mb-2 flex items-center gap-2">
              <Users size={16} className="text-sage" /> {t('tree.relationsBlock')}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <PersonSelect persons={persons} label={t('tree.father')} value={fatherId} exclude={motherId} onChange={setFatherId} />
              <PersonSelect persons={persons} label={t('tree.mother')} value={motherId} exclude={fatherId} onChange={setMotherId} />
              <PersonSelect persons={persons} label={t('tree.spouseField')} value={spouseId} onChange={setSpouseId} />
              <div className="rounded-2xl bg-white dark:bg-black/20 border border-bark/5 dark:border-white/10 p-3">
                <p className="text-[11px] font-medium text-bark/50 dark:text-white/50 uppercase tracking-wide mb-1.5">{t('tree.childrenField')}</p>
                {persons.length === 0 ? (
                  <p className="text-xs text-bark/40 dark:text-white/40">{t('tree.noOneToPick')}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {persons.map((p) => {
                      const on = childIds.includes(p.id);
                      const bad = on && conflictIds.has(p.id);
                      return (
                        <button
                          key={p.id}
                          onClick={() =>
                            setChildIds((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                            bad
                              ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300'
                              : on
                                ? 'bg-sage text-white'
                                : 'bg-bark/5 dark:bg-white/10 text-bark/70 dark:text-white/70 hover:bg-sage/20'
                          }`}
                        >
                          {p.full_name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <p className="text-sm text-red-500 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl px-3 py-2">{error}</p>
          )}

          <div className="flex gap-2">
            <button onClick={onClose} className="btn-ghost">{t('common.cancel')}</button>
            <button onClick={save} disabled={busy} className="btn-primary flex-1">
              {busy ? t('tree.saving') : t('tree.saveToTree')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 py-2 rounded-xl text-sm font-medium transition ${
        active ? 'bg-sage text-white ring-2 ring-sage/40' : 'bg-bark/5 dark:bg-white/10 text-bark/60 dark:text-white/60'
      }`}
    >
      {children}
    </button>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={full ? 'md:col-span-2' : ''}>
      <label className="text-sm font-medium text-bark/80 dark:text-white/80">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function PersonSelect({
  persons,
  label,
  value,
  onChange,
  exclude,
}: {
  persons: Person[];
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  exclude?: number | null;
}) {
  const { t } = useI18n();
  return (
    <label className="block rounded-2xl bg-white dark:bg-black/20 border border-bark/5 dark:border-white/10 px-3 py-2">
      <span className="text-[11px] font-medium text-bark/50 dark:text-white/50 uppercase tracking-wide">{label}</span>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        className="w-full bg-transparent text-sm text-bark dark:text-white mt-0.5 focus:outline-none"
      >
        <option value="">{t('tree.notSelected')}</option>
        {persons
          .filter((p) => p.id !== exclude)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
              {birthYear(p.birth_date) ? ` (${birthYear(p.birth_date)})` : ''}
            </option>
          ))}
      </select>
    </label>
  );
}