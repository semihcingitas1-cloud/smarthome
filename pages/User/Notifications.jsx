import React, { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

import { fetchNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification } from '../../redux/notificationSlice';
import { getNotificationPrefsApi, updateNotificationPrefsApi, apiError } from '../../services/homeApi';

import Sidebar from '../../layout/Sidebar';

import { BellOff, CheckCheck, Info, AlertTriangle, Cpu, Settings, ChevronRight, Trash2, Zap, ShieldCheck, Inbox, Undo2, SlidersHorizontal, Moon, Loader2, RefreshCw, X } from 'lucide-react';

// ───────────────────────── SABİTLER ─────────────────────────

const UNDO_MS = 4000;

const TYPE_CONFIG = {
  system: { icon: Settings, color: '#6b7280', label: 'Sistem' },
  device: { icon: Cpu, color: '#3b82f6', label: 'Cihaz' },
  alert: { icon: AlertTriangle, color: '#ef4444', label: 'Uyarı' },
  automation: { icon: Zap, color: '#f59e0b', label: 'Otomasyon' },
  security: { icon: ShieldCheck, color: '#10b981', label: 'Güvenlik' },
  info: { icon: Info, color: '#8b5cf6', label: 'Bilgi' },
};

const FILTERS = [
  { key: 'all', label: 'Tümü', match: () => true },
  { key: 'unread', label: 'Okunmamış', match: (n) => !n.isRead },
  { key: 'alert', label: 'Uyarılar', match: (n) => n.type === 'alert' || n.type === 'security' || n.severity === 'critical' },
  { key: 'device', label: 'Cihaz', match: (n) => n.type === 'device' },
  { key: 'automation', label: 'Otomasyon', match: (n) => n.type === 'automation' },
];

const EMPTY_TEXT = {
  all: { title: 'Bildirim yok', body: 'Şu an için hiçbir bildiriminiz bulunmuyor.' },
  unread: { title: 'Hepsi okundu', body: 'Okunmamış bildiriminiz kalmadı.' },
  alert: { title: 'Uyarı yok', body: 'Alarm ya da güvenlik bildirimi bulunmuyor.' },
  device: { title: 'Cihaz bildirimi yok', body: 'Cihazlarınızla ilgili bildirim bulunmuyor.' },
  automation: { title: 'Otomasyon bildirimi yok', body: 'Otomasyonlarınızdan gelen bildirim bulunmuyor.' },
};

// Mobil uygulamanın ekran adları -> web sayfaları
const SCREEN_TO_PATH = {
  Automations: '/user/automations',
  Automation: '/user/automations',
  Notifications: '/user/notifications',
  Devices: '/user/devices',
  Energy: '/user/energy',
  Earthquake: '/user/earthquake',
  PowerOutage: '/user/outages',
  Scenes: '/user/scenes',
};

const PREF_CATEGORIES = ['alert', 'security', 'device', 'automation', 'system', 'info'];
const PREF_CHANNELS = [
  { key: 'push', label: 'Telefon' },
  { key: 'inApp', label: 'Uygulama içi' },
  { key: 'email', label: 'E-posta' },
];

// ───────────────────────── YARDIMCILAR ─────────────────────────

const timeAgo = (dateStr) => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (m < 1) return 'Az önce';
  if (m < 60) return `${m} dk önce`;
  if (h < 24) return `${h} sa önce`;
  if (d < 7) return `${d} gün önce`;
  return new Date(dateStr).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
};

const groupLabel = (dateStr) => {
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Bugün';
  if (date.toDateString() === yesterday.toDateString()) return 'Dün';
  const sameYear = date.getFullYear() === today.getFullYear();
  return date.toLocaleDateString('tr-TR', sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
};

const targetPathOf = (n) => n.data?.webPath || SCREEN_TO_PATH[n.data?.screen] || null;

// ───────────────────────── TERCİHLER ─────────────────────────

const Switch = ({ value, onChange, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={!!value}
    disabled={disabled}
    onClick={() => onChange(!value)}
    className={`relative w-10 h-6 rounded-full transition-colors disabled:opacity-50 ${value ? 'bg-blue-600' : 'bg-gray-300 dark:bg-slate-700'}`}
  >
    <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${value ? 'translate-x-4' : ''}`} />
  </button>
);

const PreferencesPanel = ({ onClose }) => {

  const [prefs, setPrefs] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getNotificationPrefsApi().then(setPrefs).catch((e) => setError(apiError(e, 'Tercihler alınamadı.')));
  }, []);

  const save = async (patch) => {
    // İyimser: ekranda hemen değişsin, hata olursa geri al
    const prev = prefs;
    setPrefs((p) => ({
      ...p,
      categories: { ...p.categories, ...Object.fromEntries(Object.entries(patch.categories || {}).map(([c, v]) => [c, { ...p.categories?.[c], ...v }])) },
      quietHours: { ...p.quietHours, ...(patch.quietHours || {}) },
    }));
    setSaving(true);
    try {
      const next = await updateNotificationPrefsApi(patch);
      if (next) setPrefs(next);
    } catch (e) {
      setPrefs(prev);
      toast.error(apiError(e, 'Tercih kaydedilemedi.'));
    } finally {
      setSaving(false);
    }
  };

  const qh = prefs?.quietHours ?? {};

  return (
    <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl p-6 space-y-6">

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SlidersHorizontal size={18} className="text-blue-600 dark:text-blue-400" />
          <h3 className="font-bold text-gray-900 dark:text-white">Bildirim tercihleri</h3>
          {saving && <Loader2 size={14} className="animate-spin text-gray-400" />}
        </div>
        <button type="button" onClick={onClose} className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-800"><X size={18} /></button>
      </div>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {!prefs && !error && <div className="flex justify-center py-8"><Loader2 className="animate-spin text-gray-400" /></div>}

      {prefs && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-widest text-gray-500 dark:text-slate-500">
                  <th className="text-left font-bold py-2">Kategori</th>
                  {PREF_CHANNELS.map((ch) => <th key={ch.key} className="font-bold py-2 px-3">{ch.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {PREF_CATEGORIES.map((c) => {
                  const cfg = TYPE_CONFIG[c];
                  const Icon = cfg.icon;
                  return (
                    <tr key={c} className="border-t border-gray-100 dark:border-slate-800">
                      <td className="py-3">
                        <span className="flex items-center gap-2 font-semibold text-gray-800 dark:text-slate-200">
                          <span className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${cfg.color}1A`, color: cfg.color }}><Icon size={14} /></span>
                          {cfg.label}
                        </span>
                      </td>
                      {PREF_CHANNELS.map((ch) => (
                        <td key={ch.key} className="py-3 px-3 text-center">
                          <div className="inline-flex">
                            <Switch value={prefs.categories?.[c]?.[ch.key]} onChange={(v) => save({ categories: { [c]: { [ch.key]: v } } })} />
                          </div>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700/60 p-4 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Moon size={18} className="text-indigo-600 dark:text-indigo-400" />
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white text-sm">Sessiz saatler</p>
                  <p className="text-xs text-gray-500 dark:text-slate-400">Bu saatlerde telefona bildirim gönderilmez.</p>
                </div>
              </div>
              <Switch value={qh.enabled} onChange={(v) => save({ quietHours: { enabled: v } })} />
            </div>

            {qh.enabled && (
              <div className="flex flex-wrap items-center gap-4">
                <label className="text-xs font-bold text-gray-600 dark:text-slate-400 flex items-center gap-2">
                  Başlangıç
                  <input type="time" value={qh.start || '23:00'} onChange={(e) => e.target.value && save({ quietHours: { start: e.target.value } })} className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 text-gray-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]" />
                </label>
                <label className="text-xs font-bold text-gray-600 dark:text-slate-400 flex items-center gap-2">
                  Bitiş
                  <input type="time" value={qh.end || '07:00'} onChange={(e) => e.target.value && save({ quietHours: { end: e.target.value } })} className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 text-gray-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]" />
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-slate-300">
                  <Switch value={qh.allowCritical} onChange={(v) => save({ quietHours: { allowCritical: v } })} />
                  Acil alarmlar (su kaçağı, gaz) yine de gelsin
                </label>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

// ───────────────────────── SAYFA ─────────────────────────

const Notifications = () => {

  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { items = [], unreadCount, page, hasMore, loading } = useSelector((state) => state.notifications);

  const [filter, setFilter] = useState('all');
  const [showPrefs, setShowPrefs] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // Geri alınabilir silme: süre dolana kadar sadece gizlenir
  const [hiddenIds, setHiddenIds] = useState([]);
  const [undoItem, setUndoItem] = useState(null);
  const timersRef = useRef({});
  const mountedRef = useRef(true);

  useEffect(() => {
    dispatch(fetchNotifications({ page: 1 }));
  }, [dispatch]);

  // Sayfadan çıkarken bekleyen silmeleri tamamla
  useEffect(() => () => {
    mountedRef.current = false;
    Object.keys(timersRef.current).forEach((id) => {
      clearTimeout(timersRef.current[id]);
      dispatch(deleteNotification(id));
    });
    timersRef.current = {};
  }, [dispatch]);

  const refresh = () => dispatch(fetchNotifications({ page: 1 }));

  const loadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    await dispatch(fetchNotifications({ page: page + 1 }));
    if (mountedRef.current) setLoadingMore(false);
  };

  const handleOpen = (n) => {
    if (!n.isRead) dispatch(markNotificationRead(n._id));
    const path = targetPathOf(n);
    if (path) navigate(path);
  };

  const scheduleDelete = useCallback((item) => {
    const id = item._id;
    if (timersRef.current[id]) return;
    setHiddenIds((prev) => [...prev, id]);
    setUndoItem(item);
    timersRef.current[id] = setTimeout(async () => {
      delete timersRef.current[id];
      try {
        await dispatch(deleteNotification(id));
      } finally {
        if (mountedRef.current) {
          setHiddenIds((prev) => prev.filter((x) => x !== id));
          setUndoItem((current) => (current?._id === id ? null : current));
        }
      }
    }, UNDO_MS);
  }, [dispatch]);

  const undoDelete = () => {
    if (!undoItem) return;
    const id = undoItem._id;
    clearTimeout(timersRef.current[id]);
    delete timersRef.current[id];
    setHiddenIds((prev) => prev.filter((x) => x !== id));
    setUndoItem(null);
  };

  const visibleItems = useMemo(() => items.filter((n) => !hiddenIds.includes(n._id)), [items, hiddenIds]);
  const localUnread = useMemo(() => visibleItems.filter((n) => !n.isRead).length, [visibleItems]);
  const displayUnread = Math.max(unreadCount ?? 0, localUnread);
  const readItems = visibleItems.filter((n) => n.isRead);

  const clearRead = () => {
    readItems.forEach((n) => dispatch(deleteNotification(n._id)));
    setConfirmClear(false);
    toast.success(`${readItems.length} bildirim silindi`);
  };

  const activeFilter = FILTERS.find((f) => f.key === filter) ?? FILTERS[0];

  const sections = useMemo(() => {
    const groups = [];
    const index = {};
    visibleItems.filter(activeFilter.match).forEach((n) => {
      const key = groupLabel(n.createdAt);
      if (index[key] === undefined) {
        index[key] = groups.length;
        groups.push({ title: key, data: [] });
      }
      groups[index[key]].data.push(n);
    });
    return groups;
  }, [visibleItems, activeFilter]);

  const initialLoading = loading && items.length === 0;
  const emptyText = EMPTY_TEXT[filter] ?? EMPTY_TEXT.all;

  return (
    <div className="flex bg-gray-50 dark:bg-slate-950 min-h-screen">

      <Sidebar />

      <main className="flex-1 overflow-x-hidden pb-24 lg:pb-0">
        <div className="p-6 space-y-6 max-w-4xl mx-auto">

          {/* BAŞLIK */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">Bildirimler</h2>
              <p className="text-gray-600 dark:text-slate-400">{displayUnread > 0 ? `${displayUnread} okunmamış bildirim` : 'Tüm bildirimler okundu'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={refresh} title="Yenile" className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800">
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              </button>
              <button type="button" onClick={() => dispatch(markAllNotificationsRead())} disabled={displayUnread === 0} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-blue-600 dark:text-blue-400 text-sm font-semibold disabled:opacity-50">
                <CheckCheck size={16} /> Tümünü oku
              </button>
              {confirmClear ? (
                <span className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm">
                  <span className="text-red-700 dark:text-red-300 font-semibold px-1">{readItems.length} bildirim silinsin mi?</span>
                  <button type="button" onClick={clearRead} className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold">Sil</button>
                  <button type="button" onClick={() => setConfirmClear(false)} className="px-2.5 py-1 rounded-lg text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800">Vazgeç</button>
                </span>
              ) : (
                <button type="button" onClick={() => (readItems.length ? setConfirmClear(true) : toast('Temizlenecek okunmuş bildirim yok.'))} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-300 text-sm font-semibold">
                  <Trash2 size={15} /> Okunanları temizle
                </button>
              )}
              <button type="button" onClick={() => setShowPrefs((v) => !v)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-semibold ${showPrefs ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-300'}`}>
                <SlidersHorizontal size={15} /> Tercihler
              </button>
            </div>
          </div>

          {showPrefs && <PreferencesPanel onClose={() => setShowPrefs(false)} />}

          {/* FİLTRELER */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {FILTERS.map(({ key, label }) => {
              const active = filter === key;
              return (
                <button key={key} type="button" onClick={() => setFilter(key)} className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold whitespace-nowrap ${active ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-300 hover:border-gray-300 dark:hover:border-slate-700'}`}>
                  {label}
                  {key === 'unread' && localUnread > 0 && (
                    <span className={`min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${active ? 'bg-white/25' : 'bg-blue-600'}`}>{localUnread > 99 ? '99+' : localUnread}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* LİSTE */}
          {initialLoading ? (
            <div className="space-y-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-4 flex gap-3 animate-pulse">
                  <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-slate-800" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-1/2 rounded bg-gray-100 dark:bg-slate-800" />
                    <div className="h-3 w-4/5 rounded bg-gray-100 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : sections.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gray-100 dark:bg-slate-900 flex items-center justify-center mb-4">
                {filter === 'all' ? <BellOff size={28} className="text-gray-400 dark:text-slate-600" /> : <Inbox size={28} className="text-gray-400 dark:text-slate-600" />}
              </div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">{emptyText.title}</h3>
              <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">{emptyText.body}</p>
            </div>
          ) : (
            <div>
              {sections.map((section) => (
                <div key={section.title}>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-500 px-1 pt-4 pb-2">{section.title}</p>
                  <div className="space-y-2.5">
                    {section.data.map((n) => {
                      const config = TYPE_CONFIG[n.type] || TYPE_CONFIG.system;
                      const Icon = config.icon;
                      const critical = n.severity === 'critical';
                      const unread = !n.isRead;
                      const hasTarget = !!targetPathOf(n);
                      return (
                        <div
                          key={n._id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleOpen(n)}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleOpen(n); }}
                          className={`group rounded-2xl overflow-hidden flex border cursor-pointer transition-all hover:shadow-md ${critical && unread ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-900/50' : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800'}`}
                        >
                          {critical && <div className="w-1 bg-red-500" />}
                          <div className="flex-1 flex items-start gap-3 p-4">
                            <div className="relative w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${config.color}1A`, color: config.color }}>
                              <Icon size={18} />
                              {unread && <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-900 ${critical ? 'bg-red-500' : 'bg-blue-500'}`} />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className={`text-sm ${unread ? 'font-bold text-gray-900 dark:text-white' : 'font-semibold text-gray-600 dark:text-slate-300'}`}>{n.title}</p>
                                <span className="text-xs text-gray-400 dark:text-slate-500 whitespace-nowrap">{timeAgo(n.createdAt)}</span>
                              </div>
                              {n.body && <p className={`text-sm mt-0.5 ${unread ? 'text-gray-600 dark:text-slate-300' : 'text-gray-400 dark:text-slate-500'}`}>{n.body}</p>}
                              <div className="flex items-center justify-between mt-2.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold" style={{ backgroundColor: `${config.color}14`, color: config.color }}>{config.label}</span>
                                  {critical && <span className="px-2 py-0.5 rounded-md bg-red-500 text-[11px] font-bold text-white">Acil</span>}
                                </div>
                                <div className="flex items-center gap-1">
                                  {unread && (
                                    <button type="button" title="Okundu işaretle" onClick={(e) => { e.stopPropagation(); dispatch(markNotificationRead(n._id)); }} className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-100 dark:hover:text-blue-400 dark:hover:bg-slate-800">
                                      <CheckCheck size={16} />
                                    </button>
                                  )}
                                  <button type="button" title="Sil" onClick={(e) => { e.stopPropagation(); scheduleDelete(n); }} className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-gray-100 dark:hover:text-red-400 dark:hover:bg-slate-800">
                                    <Trash2 size={16} />
                                  </button>
                                  {hasTarget && <ChevronRight size={16} className="text-gray-400" />}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {hasMore && (
                <div className="flex justify-center pt-6">
                  <button type="button" onClick={loadMore} disabled={loadingMore} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-sm font-semibold text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 disabled:opacity-60">
                    {loadingMore && <Loader2 size={14} className="animate-spin" />} Daha fazla yükle
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* GERİ AL */}
      {undoItem && (
        <div className="fixed bottom-24 lg:bottom-8 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-4 px-5 py-3 rounded-2xl bg-gray-900 dark:bg-slate-800 text-white shadow-2xl">
          <span className="text-sm">Bildirim silindi</span>
          <button type="button" onClick={undoDelete} className="flex items-center gap-1.5 text-sm font-bold text-blue-300 hover:text-blue-200">
            <Undo2 size={15} /> Geri al
          </button>
        </div>
      )}
    </div>
  );
};

export default Notifications;
