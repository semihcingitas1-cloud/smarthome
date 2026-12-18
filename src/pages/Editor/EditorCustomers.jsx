// src/pages/Editor/EditorCustomers.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';

import EditorSidebar from '../../layout/EditorSidebar';
import { getEditorCustomersApi, getEditorCustomerApi, saveEditorCustomerNoteApi, apiMessage, isMissingEndpoint } from '../../services/adminApi';

import {
  Users, Sparkles, Search, X, Mail, Phone, MapPin, ShoppingBag, Wallet,
  UserPlus, BadgeCheck, Crown, Cpu, Calendar, StickyNote, Save, Inbox, CheckCircle2, Loader2, RefreshCw, ChevronLeft, ChevronRight, LifeBuoy
} from 'lucide-react';

const STATUS_META = {
  vip:      { label: 'VIP',     cls: 'bg-purple-100 text-purple-700 dark:bg-purple-500/10 dark:text-purple-400' },
  active:   { label: 'Aktif',   cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' },
  new:      { label: 'Yeni',    cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' },
  inactive: { label: 'Pasif',   cls: 'bg-gray-200 text-gray-700 dark:bg-slate-700 dark:text-slate-300' },
};

const SORTS = [
  { value: 'recent', label: 'Son siparişe göre' },
  { value: 'spent',  label: 'Toplam harcamaya göre' },
  { value: 'orders', label: 'Sipariş sayısına göre' },
  { value: 'name',   label: 'İsme göre (A-Z)' },
];

const money = (n) => Number(n || 0).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
const formatDate = (d) => (d ? new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const initials = (name) => String(name || '?').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

const inputCls =
  'w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-all';

const cardCls = 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl shadow-sm';

const StatusBadge = ({ status }) => (
  <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${(STATUS_META[status] ?? STATUS_META.active).cls}`}>
    {(STATUS_META[status] ?? STATUS_META.active).label}
  </span>
);

const Avatar = ({ name, src, size = 'w-9 h-9 text-xs' }) => (
  src
    ? <img src={src} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
    : (
      <div className={`${size} shrink-0 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white font-black flex items-center justify-center`}>
        {initials(name)}
      </div>
    )
);

const PAGE_SIZE = 50;

const EditorCustomers = () => {

  const [customers, setCustomers] = useState([]);
  const [counts, setCounts] = useState({ all: 0, vip: 0, active: 0, new: 0, inactive: 0 });
  const [summary, setSummary] = useState(null);
  const [rules, setRules] = useState({ vipSpent: 10000, newDays: 14, inactiveDays: 90 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');

  const [selectedId, setSelectedId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(1); }, [debounced, filter, sort]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getEditorCustomersApi({ search: debounced || undefined, status: filter, sort, page, limit: PAGE_SIZE });
      setCustomers(data.customers ?? []);
      setCounts(data.counts ?? {});
      setSummary(data.summary ?? null);
      if (data.rules) setRules(data.rules);
      setTotal(data.total ?? 0);
      setPages(data.pages ?? 1);
      setError('');
    } catch (e) {
      setError(isMissingEndpoint(e)
        ? 'Sunucuda müşteri uç noktası yok. Sunucuyu güncel mqttserver dosyalarıyla güncelleyip yeniden başlatın.'
        : apiMessage(e, 'Müşteriler alınamadı.'));
    } finally {
      setLoading(false);
    }
  }, [debounced, filter, sort, page]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!selectedId) { setSelected(null); return undefined; }
    let alive = true;
    setDetailLoading(true);
    setSelected(customers.find((c) => c.id === selectedId) ? { ...customers.find((c) => c.id === selectedId), addresses: [], recentOrders: [] } : null);
    getEditorCustomerApi(selectedId)
      .then((c) => { if (alive) { setSelected(c); setNoteDraft(c.note || ''); setNoteSaved(false); } })
      .catch((e) => { if (alive) toast.error(apiMessage(e, 'Müşteri bilgileri alınamadı.')); })
      .finally(() => { if (alive) setDetailLoading(false); });
    return () => { alive = false; };
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = useMemo(() => [
    { label: 'Toplam Müşteri',  value: summary ? summary.total : '—',          sub: 'kayıtlı kullanıcı',                       icon: Users,    color: 'from-blue-500 to-purple-500' },
    { label: 'Yeni Müşteri',    value: summary ? summary.newOnes : '—',        sub: `son ${rules.newDays} günde`,               icon: UserPlus, color: 'from-emerald-500 to-teal-500' },
    { label: 'VIP Müşteri',     value: summary ? summary.vip : '—',            sub: `${money(rules.vipSpent)} üzeri ya da VIP`, icon: Crown,    color: 'from-amber-500 to-orange-500' },
    { label: 'Toplam Harcama',  value: summary ? money(summary.spent) : '—',   sub: 'iptal/iade hariç',                         icon: Wallet,   color: 'from-pink-500 to-red-500' },
  ], [summary, rules]);

  const list = customers;

  const saveNote = async () => {
    setNoteSaving(true);
    try {
      const { note } = await saveEditorCustomerNoteApi(selectedId, noteDraft.trim());
      setSelected((c) => (c ? { ...c, note } : c));
      setNoteDraft(note);
      setNoteSaved(true);
    } catch (e) {
      toast.error(apiMessage(e, 'Not kaydedilemedi.'));
    } finally {
      setNoteSaving(false);
    }
  };

  const filterTabs = [
    { value: 'all', label: 'Tümü' },
    { value: 'vip', label: 'VIP' },
    { value: 'active', label: 'Aktif' },
    { value: 'new', label: 'Yeni' },
    { value: 'inactive', label: 'Pasif' },
  ];

  return (

    <div className="flex min-h-screen bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-white transition-colors duration-300">

      <EditorSidebar />

      <div className="flex-1 overflow-y-auto">

        {/* Başlık */}
        <section className="relative pt-8 pb-6 px-6 border-b border-gray-200 dark:border-slate-800/60 bg-white dark:bg-slate-900/40">

          <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 to-purple-500/5 pointer-events-none" />

          <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4 relative z-10">

            <div className="flex items-center gap-4">

              <div className="p-3 bg-gradient-to-br from-blue-500 to-purple-500 rounded-2xl text-white shadow-md shadow-blue-500/20"><Users size={28} /></div>

              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400 flex items-center gap-1.5"><Sparkles size={12} className="animate-pulse" /> Müşteri Yönetimi</span>
                <h1 className="text-2xl md:text-3xl font-black tracking-tight mt-0.5">Müşteriler</h1>
              </div>

            </div>

            <p className="text-sm text-gray-500 dark:text-slate-400 max-w-sm md:text-right">Müşteri bilgilerini, sipariş geçmişlerini ve notları tek yerden görüntüleyin.</p>

          </div>

        </section>

        <section className="py-8 px-6 max-w-6xl mx-auto space-y-6">

          {error && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300">
              <span>{error}</span>
              <button onClick={load} className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold bg-white/70 dark:bg-slate-900 whitespace-nowrap cursor-pointer"><RefreshCw size={14} /> Tekrar dene</button>
            </div>
          )}

          {/* Özet kartları */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((s) => (
              <div key={s.label} className={`${cardCls} p-5 flex items-center gap-4`}>
                <div className={`p-3 rounded-2xl text-white bg-gradient-to-br ${s.color} shadow-md`}><s.icon size={22} /></div>
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500">{s.label}</div>
                  <div className="text-2xl font-black leading-tight truncate">{s.value}</div>
                  <div className="text-xs text-gray-500 dark:text-slate-400">{s.sub}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Filtreler */}
          <div className={`${cardCls} p-5 space-y-4`}>

            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="İsim, e-posta, telefon veya şehir ara"
                  className={`${inputCls} pl-10`}
                />
              </div>
              <select value={sort} onChange={(e) => setSort(e.target.value)} className={`${inputCls} md:w-60 cursor-pointer font-medium`}>
                {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              {filterTabs.map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => setFilter(tab.value)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    filter === tab.value
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-md shadow-blue-500/20'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 hover:bg-gray-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label} <span className="opacity-70">({counts[tab.value] ?? 0})</span>
                </button>
              ))}
            </div>

          </div>

          {/* Tablo */}
          <div className={`${cardCls} overflow-hidden`}>

            {loading && list.length === 0 ? (
              <div className="flex justify-center py-20 text-gray-400"><Loader2 size={28} className="animate-spin" /></div>
            ) : list.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-20 text-gray-400 dark:text-slate-500">
                <div className="p-4 bg-gray-50 dark:bg-slate-800/40 rounded-2xl border border-gray-100 dark:border-slate-800/50"><Inbox size={40} className="stroke-[1.2]" /></div>
                <p className="text-sm font-medium">Müşteri bulunamadı.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-gray-500 dark:text-slate-400 border-b border-gray-100 dark:border-slate-800/60">
                      <th className="px-5 py-3 font-bold">Müşteri</th>
                      <th className="px-5 py-3 font-bold">Şehir</th>
                      <th className="px-5 py-3 font-bold">Sipariş</th>
                      <th className="px-5 py-3 font-bold">Harcama</th>
                      <th className="px-5 py-3 font-bold">Son Sipariş</th>
                      <th className="px-5 py-3 font-bold">Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedId(c.id)}
                        className="border-b border-gray-50 dark:border-slate-800/40 hover:bg-gray-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <Avatar name={c.name} src={c.avatar} />
                            <div className="min-w-0">
                              <div className="font-semibold flex items-center gap-1.5 whitespace-nowrap">
                                {c.name}
                                {c.verified && <BadgeCheck size={14} className="text-blue-500 shrink-0" />}
                              </div>
                              <div className="text-xs text-gray-400 dark:text-slate-500">{c.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-gray-500 dark:text-slate-400 whitespace-nowrap">{c.city || '-'}</td>
                        <td className="px-5 py-4 font-bold">{c.orders}</td>
                        <td className="px-5 py-4 font-bold whitespace-nowrap">{money(c.spent)}</td>
                        <td className="px-5 py-4 text-gray-500 dark:text-slate-400 whitespace-nowrap">{formatDate(c.lastOrder)}</td>
                        <td className="px-5 py-4"><StatusBadge status={c.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="px-5 py-3 border-t border-gray-100 dark:border-slate-800/60 text-xs text-gray-500 dark:text-slate-400 flex items-center justify-between gap-3">
              <span>{total} müşteriden {list.length} tanesi gösteriliyor {loading && <Loader2 size={12} className="inline animate-spin ml-1" />}</span>
              {pages > 1 && (
                <div className="flex items-center gap-2">
                  <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"><ChevronLeft size={14} /></button>
                  <span className="font-bold">{page} / {pages}</span>
                  <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"><ChevronRight size={14} /></button>
                </div>
              )}
            </div>

          </div>

        </section>

      </div>

      {/* Detay penceresi */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedId(null)}>

          <div
            className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 p-5 border-b border-gray-100 dark:border-slate-800/60 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={selected.name} src={selected.avatar} size="w-12 h-12 text-sm" />
                <div className="min-w-0">
                  <div className="font-black text-lg flex items-center gap-1.5 truncate">
                    {selected.name}
                    {selected.verified && <BadgeCheck size={16} className="text-blue-500 shrink-0" />}
                  </div>
                  <div className="text-xs text-gray-400 dark:text-slate-500 flex items-center gap-1.5">
                    <Calendar size={11} /> {formatDate(selected.joined)} tarihinde katıldı
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={selected.status} />
                <button onClick={() => setSelectedId(null)} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-800 cursor-pointer"><X size={18} /></button>
              </div>
            </div>

            <div className="p-5 md:p-6 space-y-6">

              {/* Mini istatistikler */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Sipariş', value: selected.orders, icon: ShoppingBag },
                  { label: 'Harcama', value: money(selected.spent), icon: Wallet },
                  { label: 'Cihaz', value: selected.devices, icon: Cpu },
                ].map((s) => (
                  <div key={s.label} className="p-3.5 bg-gray-50 dark:bg-slate-800/40 rounded-2xl text-center">
                    <s.icon size={16} className="mx-auto text-blue-500 mb-1" />
                    <div className="text-base font-black">{s.value}</div>
                    <div className="text-xs text-gray-500 dark:text-slate-400">{s.label}</div>
                  </div>
                ))}
              </div>

              {/* İletişim */}
              <div className="p-4 bg-gray-50 dark:bg-slate-800/40 rounded-2xl space-y-2 text-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">İletişim</h4>
                <a href={`mailto:${selected.email}`} className="flex items-center gap-2 hover:text-blue-500 transition-colors"><Mail size={14} className="text-gray-400" /> {selected.email}</a>
                {selected.phone && <a href={`tel:${selected.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 hover:text-blue-500 transition-colors"><Phone size={14} className="text-gray-400" /> {selected.phone}</a>}
                {selected.city && <div className="flex items-center gap-2"><MapPin size={14} className="text-gray-400" /> {selected.city}</div>}
                {selected.tickets > 0 && <div className="flex items-center gap-2"><LifeBuoy size={14} className="text-gray-400" /> {selected.tickets} destek talebi</div>}
              </div>

              {/* Adresler */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-3">Kayıtlı Adresler</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detailLoading && <Loader2 size={18} className="animate-spin text-gray-400" />}
                  {!detailLoading && !selected.addresses?.length && <p className="text-sm text-gray-400 dark:text-slate-500">Kayıtlı adres yok.</p>}
                  {(selected.addresses ?? []).map((a, i) => (
                    <div key={i} className="p-3.5 border border-gray-100 dark:border-slate-800/60 rounded-2xl text-sm">
                      <div className="font-bold">{a.title} {a.isDefault && <span className="text-[10px] font-bold text-blue-500">• Varsayılan</span>}</div>
                      <div className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{a.text}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Son siparişler */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-3">Son Siparişler</h4>
                <div className="border border-gray-100 dark:border-slate-800/60 rounded-2xl divide-y divide-gray-100 dark:divide-slate-800/60">
                  {!detailLoading && !selected.recentOrders?.length && <p className="p-3.5 text-sm text-gray-400 dark:text-slate-500">Sipariş yok.</p>}
                  {(selected.recentOrders ?? []).map((o) => (
                    <div key={o.id || o.no} className="flex items-center justify-between gap-3 p-3.5 text-sm">
                      <div>
                        <div className="font-mono font-bold text-blue-600 dark:text-blue-400">{o.no}</div>
                        <div className="text-xs text-gray-400 dark:text-slate-500">{formatDate(o.date)} • {o.status}</div>
                      </div>
                      <div className="font-bold whitespace-nowrap">{money(o.total)}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Not */}
              <div className="p-5 border border-gray-200 dark:border-slate-800 rounded-2xl space-y-3">
                <h4 className="text-sm font-bold flex items-center gap-2"><StickyNote size={16} className="text-blue-500" /> Müşteri Notu</h4>
                <textarea
                  value={noteDraft}
                  onChange={(e) => { setNoteDraft(e.target.value); setNoteSaved(false); }}
                  rows={3}
                  maxLength={500}
                  placeholder="Bu müşteriyle ilgili iç not ekleyin (müşteri görmez)..."
                  className={inputCls}
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-gray-400 dark:text-slate-500 flex items-center gap-1.5">
                    {noteSaved ? <><CheckCircle2 size={12} className="text-emerald-500" /> Not kaydedildi</> : selected.noteUpdatedBy ? `${noteDraft.length}/500 • son düzenleyen: ${selected.noteUpdatedBy}` : `${noteDraft.length}/500`}
                  </span>
                  <button
                    onClick={saveNote}
                    disabled={noteSaving || detailLoading}
                    className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl font-bold text-sm transition-all flex items-center gap-2 shadow-md shadow-blue-500/10 cursor-pointer"
                  >
                    {noteSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Notu Kaydet
                  </button>
                </div>
              </div>

            </div>

          </div>

        </div>
      )}

    </div>
  );
};

export default EditorCustomers;
