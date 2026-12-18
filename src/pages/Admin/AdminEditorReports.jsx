import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';

import AdminSidebar from '../../layout/AdminSidebar';
import { getEditorReportsAdminApi, reviewEditorReportApi, apiMessage, isMissingEndpoint } from '../../services/adminApi';

import { FileText, CalendarDays, CheckCircle2, MessageSquareWarning, Loader2, RefreshCw, Inbox, User, X } from 'lucide-react';

// Admin: editörlerin haftalık raporlarını onaylar ya da düzeltme ister (editör tarafı: /editor/reports)

const STATUS_META = {
  submitted: { label: 'İncelemede',       cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' },
  approved:  { label: 'Onaylandı',        cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' },
  revision:  { label: 'Düzeltme İstendi', cls: 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400' },
  draft:     { label: 'Taslak',           cls: 'bg-gray-200 text-gray-700 dark:bg-slate-700 dark:text-slate-300' },
};

const FIELDS = [
  { key: 'completed', label: 'Bu hafta yapılanlar' },
  { key: 'issues', label: 'Karşılaşılan sorunlar' },
  { key: 'plan', label: 'Gelecek hafta planı' },
  { key: 'notes', label: 'Ek notlar' },
];

const TABS = [
  { value: 'submitted', label: 'İncelemede' },
  { value: 'revision', label: 'Düzeltme İstendi' },
  { value: 'approved', label: 'Onaylandı' },
  { value: '', label: 'Tümü' },
];

const weekLabel = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const f = (x, yr) => x.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(yr ? { year: 'numeric' } : {}) });
  return `${f(start)} - ${f(end, true)}`;
};

const shortDate = (d) => (d ? new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-');

const Badge = ({ status }) => {
  const m = STATUS_META[status] ?? STATUS_META.submitted;
  return <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${m.cls}`}>{m.label}</span>;
};

const AdminEditorReports = () => {

  const [tab, setTab] = useState('submitted');
  const [reports, setReports] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getEditorReportsAdminApi(tab ? { status: tab } : {});
      setReports(data.reports ?? []);
      setCounts(data.counts ?? {});
      setError('');
    } catch (e) {
      setError(isMissingEndpoint(e)
        ? 'Sunucuda editör raporu uç noktaları yok. Sunucuyu güncel mqttserver dosyalarıyla güncelleyip yeniden başlatın.'
        : apiMessage(e, 'Raporlar alınamadı.'));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { load(); }, [load]);

  const open = (r) => { setSelected(r); setNote(r.adminNote || ''); };

  const review = async (status) => {
    if (status === 'revision' && note.trim().length < 3) {
      toast.error('Düzeltme isterken ne değişmesi gerektiğini yazın.');
      return;
    }
    setBusy(true);
    try {
      const updated = await reviewEditorReportApi(selected.id, status, note.trim());
      toast.success(status === 'approved' ? 'Rapor onaylandı' : 'Düzeltme istendi');
      setSelected(null);
      setReports((prev) => (tab && tab !== updated.status ? prev.filter((r) => r.id !== updated.id) : prev.map((r) => (r.id === updated.id ? updated : r))));
      load();
    } catch (e) {
      toast.error(apiMessage(e, 'İşlem yapılamadı.'));
    } finally {
      setBusy(false);
    }
  };

  return (

    <div className="flex h-screen bg-gray-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden font-sans">

      <AdminSidebar />

      <div className="flex-1 overflow-y-auto p-6 md:p-8 pb-28 lg:pb-8 transition-colors duration-200">

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 mb-8 border-b border-gray-200 dark:border-slate-800 pb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3"><FileText className="text-indigo-500" /> Editör Raporları</h1>
            <p className="text-gray-500 dark:text-slate-400 mt-1">Editörlerin haftalık raporlarını inceleyin, onaylayın ya da düzeltme isteyin.</p>
          </div>
          <button onClick={load} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm font-semibold">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Yenile
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300">{error}</div>
        )}

        <div className="flex flex-wrap gap-2 mb-6">
          {TABS.map((t) => (
            <button
              key={t.value || 'all'}
              onClick={() => setTab(t.value)}
              className={`px-4 py-2 rounded-full text-sm font-bold transition-all ${tab === t.value ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20' : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-800'}`}
            >
              {t.label}{t.value && counts[t.value] != null ? ` (${counts[t.value]})` : ''}
            </button>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {loading && !reports.length ? (
            <div className="flex justify-center py-16 text-gray-400"><Loader2 size={28} className="animate-spin" /></div>
          ) : !reports.length ? (
            <div className="flex flex-col items-center gap-2 py-16 text-gray-400 dark:text-slate-500"><Inbox size={34} /><span className="text-sm">Bu listede rapor yok.</span></div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-slate-800">
              {reports.map((r) => (
                <button key={r.id} onClick={() => open(r)} className="w-full text-left p-5 hover:bg-gray-50 dark:hover:bg-slate-800/40 transition-colors flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex items-center gap-3 md:w-64 shrink-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 text-white flex items-center justify-center"><User size={18} /></div>
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 dark:text-white truncate">{r.editor?.name ?? 'Editör'}</p>
                      <p className="text-xs text-gray-400 dark:text-slate-500 truncate">{r.editor?.email}</p>
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold flex items-center gap-1.5"><CalendarDays size={14} className="text-indigo-500" /> {weekLabel(r.weekStart)}</p>
                    <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 truncate">{r.completed}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-gray-400 dark:text-slate-500">{shortDate(r.submittedAt)}</span>
                    <Badge status={r.status} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={() => !busy && setSelected(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 flex items-start justify-between gap-3 p-5 border-b border-gray-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div>
                <p className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">R-{selected.weekStart}</p>
                <h3 className="text-lg font-black text-gray-900 dark:text-white">{selected.editor?.name} • {weekLabel(selected.weekStart)}</h3>
                <p className="text-xs text-gray-400 dark:text-slate-500 mt-1">Gönderim: {shortDate(selected.submittedAt)}{selected.reviewedBy ? ` • Son inceleyen: ${selected.reviewedBy}` : ''}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge status={selected.status} />
                <button onClick={() => setSelected(null)} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-800"><X size={18} /></button>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {FIELDS.map((f) => (selected[f.key] ? (
                <div key={f.key}>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">{f.label}</h4>
                  <p className="text-sm leading-relaxed p-4 bg-gray-50 dark:bg-slate-800/40 rounded-2xl whitespace-pre-wrap text-gray-800 dark:text-slate-200">{selected[f.key]}</p>
                </div>
              ) : null))}

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">Yönetici notu</h4>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  disabled={selected.status === 'draft'}
                  placeholder="Onayda isteğe bağlı; düzeltme isterken zorunlu"
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              {selected.status !== 'draft' && (
                <div className="flex flex-col sm:flex-row gap-3">
                  <button disabled={busy} onClick={() => review('revision')} className="flex-1 py-3 border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50">
                    <MessageSquareWarning size={16} /> Düzeltme İste
                  </button>
                  <button disabled={busy} onClick={() => review('approved')} className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50">
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Onayla
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminEditorReports;
