// src/pages/Editor/EditorReports.jsx
import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';

import EditorSidebar from '../../layout/EditorSidebar';
import { getMyEditorReportsApi, saveMyEditorReportApi, apiMessage, isMissingEndpoint } from '../../services/adminApi';

import {
  FileText, Sparkles, CalendarDays, Package, LifeBuoy, Wallet, Send, Save,
  CheckCircle2, AlertCircle, MessageSquareWarning, Clock, Eye, PenLine, Loader2, RefreshCw, Inbox
} from 'lucide-react';

const STATUS_META = {
  draft:     { label: 'Taslak',          cls: 'bg-gray-200 text-gray-700 dark:bg-slate-700 dark:text-slate-300' },
  submitted: { label: 'İncelemede',      cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' },
  approved:  { label: 'Onaylandı',       cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' },
  revision:  { label: 'Düzeltme İstendi', cls: 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400' },
};

const FIELDS = [
  { key: 'completed', label: 'Bu hafta yapılanlar',  placeholder: 'Tamamladığınız işleri yazın...', required: true,  rows: 4 },
  { key: 'issues',    label: 'Karşılaşılan sorunlar', placeholder: 'Yaşadığınız sorunlar, geciken işler (yoksa "Yok" yazın)...', required: true, rows: 3 },
  { key: 'plan',      label: 'Gelecek hafta planı',  placeholder: 'Önümüzdeki hafta yapmayı planladıklarınız...', required: true, rows: 3 },
  { key: 'notes',     label: 'Ek notlar (isteğe bağlı)', placeholder: 'İzin, talep, öneri gibi eklemek istedikleriniz...', required: false, rows: 2 },
];

const EMPTY_FORM = { completed: '', issues: '', plan: '', notes: '' };

const inputCls =
  'w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-all';

const cardCls = 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl shadow-sm';

const StatusBadge = ({ status }) => (
  <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${(STATUS_META[status] ?? STATUS_META.draft).cls}`}>
    {(STATUS_META[status] ?? STATUS_META.draft).label}
  </span>
);

// "2026-12-14" (pazartesi) → { start, end } yerel tarih
const weekFromKey = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start, end };
};

const fmt = (d, withYear = false) =>
  d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) });

const weekLabel = (key) => {
  const { start, end } = weekFromKey(key);
  return `${fmt(start)} - ${fmt(end, true)}`;
};

const shortDate = (d) => (d ? new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');

const MAX_LEN = { completed: 4000, issues: 4000, plan: 4000, notes: 2000 };

const EditorReports = () => {

  const [currentKey, setCurrentKey] = useState(null);
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);

  const [editWeek, setEditWeek] = useState(null); // formun yazıldığı hafta (bu hafta ya da düzeltme istenen hafta)
  const [form, setForm] = useState(EMPTY_FORM);
  const [viewingId, setViewingId] = useState(null); // null = form
  const [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState('');

  const viewing = reports.find((r) => r.id === viewingId) || null;
  const formWeek = editWeek || currentKey;
  const currentReport = reports.find((r) => r.weekStart === currentKey);
  const currentSubmitted = formWeek === currentKey && currentReport && ['submitted', 'approved'].includes(currentReport.status) ? currentReport : null;
  const { start, end } = formWeek ? weekFromKey(formWeek) : { start: new Date(), end: new Date() };
  const currentWeekLabel = currentKey ? weekLabel(currentKey) : '';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMyEditorReportsApi();
      setCurrentKey(data.currentWeek?.weekStart ?? null);
      setStats(data.stats ?? null);
      setReports(data.reports ?? []);
      // Bu haftanın taslağı varsa forma yükle
      const draft = (data.reports ?? []).find((r) => r.weekStart === data.currentWeek?.weekStart && r.status === 'draft');
      if (draft) setForm({ completed: draft.completed, issues: draft.issues, plan: draft.plan, notes: draft.notes });
      setLoadError('');
    } catch (e) {
      setLoadError(isMissingEndpoint(e)
        ? 'Sunucuda rapor uç noktaları yok. Sunucuyu güncel mqttserver dosyalarıyla güncelleyip yeniden başlatın.'
        : apiMessage(e, 'Raporlar alınamadı.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    load();
  }, [load]);

  const WEEK_STATS = [
    { label: 'İşlenen Sipariş', value: stats ? String(stats.processedOrders) : '—', icon: Package,  color: 'from-amber-500 to-orange-500' },
    { label: 'Çözülen Talep',   value: stats ? String(stats.resolvedTickets) : '—', icon: LifeBuoy, color: 'from-blue-500 to-purple-500' },
    { label: 'Haftalık Ciro',   value: stats ? Number(stats.revenue || 0).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }) : '—', icon: Wallet, color: 'from-emerald-500 to-teal-500' },
  ];

  const updateField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setError('');
    setSavedAt('');
  };

  const timeNow = () => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

  const upsertLocal = (report) => setReports((prev) => {
    const rest = prev.filter((r) => r.id !== report.id);
    return [report, ...rest].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  });

  const saveDraft = async () => {
    if (!formWeek || busy) return;
    setBusy(true);
    try {
      upsertLocal(await saveMyEditorReportApi(formWeek, { ...form, submit: false }));
      setSavedAt(timeNow());
    } catch (e) {
      setError(apiMessage(e, 'Taslak kaydedilemedi.'));
    } finally {
      setBusy(false);
    }
  };

  const submitReport = async () => {
    const missing = FIELDS.find((f) => f.required && form[f.key].trim().length < 3);
    if (missing) {
      setError(`"${missing.label}" alanı boş bırakılamaz.`);
      return;
    }
    if (!formWeek || busy) return;
    setBusy(true);
    try {
      const report = await saveMyEditorReportApi(formWeek, { ...form, submit: true });
      upsertLocal(report);
      toast.success('Rapor yöneticiye gönderildi');
      setForm(EMPTY_FORM);
      setEditWeek(null);
      setError('');
      setSavedAt('');
      setViewingId(report.weekStart === currentKey ? null : report.id);
    } catch (e) {
      setError(apiMessage(e, 'Rapor gönderilemedi.'));
    } finally {
      setBusy(false);
    }
  };

  // Düzeltme istenen raporu forma geri yükle
  const reviseReport = (report) => {
    setForm({ completed: report.completed, issues: report.issues, plan: report.plan, notes: report.notes });
    setEditWeek(report.weekStart);
    setViewingId(null);
    setError('');
    setSavedAt('');
  };

  const backToCurrent = () => {
    setViewingId(null);
    if (editWeek && editWeek !== currentKey) {
      setEditWeek(null);
      const draft = currentReport?.status === 'draft' ? currentReport : null;
      setForm(draft ? { completed: draft.completed, issues: draft.issues, plan: draft.plan, notes: draft.notes } : EMPTY_FORM);
    }
  };

  const history = reports.filter((r) => r.status !== 'draft');

  const filledCount = FIELDS.filter((f) => form[f.key].trim()).length;

  return (

    <div className="flex min-h-screen bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-white transition-colors duration-300">

      <EditorSidebar />

      <div className="flex-1 overflow-y-auto">

        {/* Başlık */}
        <section className="relative pt-8 pb-6 px-6 border-b border-gray-200 dark:border-slate-800/60 bg-white dark:bg-slate-900/40">

          <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 to-purple-500/5 pointer-events-none" />

          <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4 relative z-10">

            <div className="flex items-center gap-4">

              <div className="p-3 bg-gradient-to-br from-blue-500 to-purple-500 rounded-2xl text-white shadow-md shadow-blue-500/20"><FileText size={28} /></div>

              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400 flex items-center gap-1.5"><Sparkles size={12} className="animate-pulse" /> Haftalık Raporlama</span>
                <h1 className="text-2xl md:text-3xl font-black tracking-tight mt-0.5">Raporlarım</h1>
              </div>

            </div>

            <p className="text-sm text-gray-500 dark:text-slate-400 max-w-sm md:text-right">Haftalık çalışma raporunuzu yazın, gönderin ve yönetici geri bildirimlerini takip edin.</p>

          </div>

        </section>

        <section className="py-8 px-6 max-w-6xl mx-auto space-y-6">

          {loadError && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300">
              <span>{loadError}</span>
              <button onClick={load} className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold bg-white/70 dark:bg-slate-900 whitespace-nowrap cursor-pointer"><RefreshCw size={14} /> Tekrar dene</button>
            </div>
          )}

          {/* Haftalık otomatik özet */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {WEEK_STATS.map((s) => (
              <div key={s.label} className={`${cardCls} p-5 flex items-center gap-4`}>
                <div className={`p-3 rounded-2xl text-white bg-gradient-to-br ${s.color} shadow-md`}><s.icon size={22} /></div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500">{s.label}</div>
                  <div className="text-2xl font-black leading-tight">{s.value}</div>
                  <div className="text-xs text-gray-500 dark:text-slate-400">Bu hafta (otomatik)</div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">

            {/* Sol: form veya seçilen rapor */}
            <div className={`${cardCls} lg:col-span-3 p-5 md:p-6 space-y-5`}>

              {loading && !currentKey ? (
                <div className="flex justify-center py-16 text-gray-400"><Loader2 size={28} className="animate-spin" /></div>
              ) : viewing ? (
                <>
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100 dark:border-slate-800/60">
                    <div>
                      <div className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">R-{viewing.weekStart}</div>
                      <h3 className="text-lg font-black flex items-center gap-2 mt-0.5"><CalendarDays size={18} className="text-blue-500" /> {weekLabel(viewing.weekStart)}</h3>
                      <div className="text-xs text-gray-400 dark:text-slate-500 mt-1">Gönderim: {shortDate(viewing.submittedAt)}{viewing.reviewedBy ? ` • İnceleyen: ${viewing.reviewedBy}` : ''}</div>
                    </div>
                    <StatusBadge status={viewing.status} />
                  </div>

                  {viewing.adminNote && (
                    <div className={`flex items-start gap-2 p-4 rounded-2xl text-sm border ${
                      viewing.status === 'revision'
                        ? 'bg-red-50 dark:bg-red-950/20 border-red-100 dark:border-red-900/30 text-red-800 dark:text-red-400'
                        : 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-400'
                    }`}>
                      <MessageSquareWarning size={16} className="mt-0.5 shrink-0" />
                      <div><strong>Yönetici notu:</strong> {viewing.adminNote}</div>
                    </div>
                  )}

                  {FIELDS.map((f) => (
                    viewing[f.key] ? (
                      <div key={f.key}>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">{f.label}</h4>
                        <p className="text-sm leading-relaxed p-4 bg-gray-50 dark:bg-slate-800/40 rounded-2xl whitespace-pre-wrap">{viewing[f.key]}</p>
                      </div>
                    ) : null
                  ))}

                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button
                      onClick={backToCurrent}
                      className="flex-1 py-3 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-xl font-bold text-sm transition-all cursor-pointer"
                    >
                      Bu Haftanın Formuna Dön
                    </button>
                    {viewing.status === 'revision' && (
                      <button
                        onClick={() => reviseReport(viewing)}
                        className="flex-1 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md shadow-blue-500/10 cursor-pointer"
                      >
                        <PenLine size={16} /> Düzelt ve Tekrar Gönder
                      </button>
                    )}
                  </div>
                </>
              ) : currentSubmitted ? (
                <div className="flex flex-col items-center gap-3 py-16 text-center">
                  <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 rounded-2xl text-emerald-500"><CheckCircle2 size={40} className="stroke-[1.5]" /></div>
                  <h3 className="text-lg font-black">Bu haftanın raporu gönderildi</h3>
                  <p className="text-sm text-gray-500 dark:text-slate-400 max-w-xs">{currentWeekLabel} haftası için raporunuz yönetici incelemesine alındı. Sağdaki listeden görüntüleyebilirsiniz.</p>
                  <button
                    onClick={() => setViewingId(currentSubmitted.id)}
                    className="mt-2 px-5 py-2.5 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-xl font-bold text-sm transition-all cursor-pointer flex items-center gap-2"
                  >
                    <Eye size={16} /> Raporu Görüntüle
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100 dark:border-slate-800/60">
                    <div>
                      <h3 className="text-lg font-black flex items-center gap-2"><PenLine size={18} className="text-blue-500" /> {formWeek !== currentKey ? 'Raporu Düzelt' : 'Yeni Haftalık Rapor'}</h3>
                      <div className="text-xs text-gray-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
                        <CalendarDays size={12} /> {fmt(start, true)} - {fmt(end, true)}
                      </div>
                    </div>
                    <StatusBadge status={formWeek !== currentKey ? 'revision' : 'draft'} />
                  </div>

                  {formWeek !== currentKey && (
                    <button onClick={backToCurrent} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">← Bu haftanın raporuna dön</button>
                  )}

                  {FIELDS.map((f) => (
                    <div key={f.key}>
                      <label className="text-xs font-bold mb-2 text-gray-600 dark:text-slate-400 uppercase tracking-wider flex items-center justify-between">
                        <span>{f.label}{f.required && <span className="text-red-500"> *</span>}</span>
                        <span className="font-mono normal-case text-gray-400 dark:text-slate-500">{form[f.key].length}/{MAX_LEN[f.key]}</span>
                      </label>
                      <textarea
                        value={form[f.key]}
                        onChange={(e) => updateField(f.key, e.target.value)}
                        maxLength={MAX_LEN[f.key]}
                        rows={f.rows}
                        placeholder={f.placeholder}
                        className={inputCls}
                      />
                    </div>
                  ))}

                  {error && (
                    <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 rounded-xl text-xs text-red-700 dark:text-red-400">
                      <AlertCircle size={14} /> {error}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                    <span className="text-xs text-gray-400 dark:text-slate-500 sm:mr-auto flex items-center gap-1.5">
                      {savedAt ? <><CheckCircle2 size={12} className="text-emerald-500" /> Taslak {savedAt} saatinde kaydedildi</> : `${filledCount}/${FIELDS.length} alan dolu`}
                    </span>
                    <button
                      onClick={saveDraft}
                      disabled={busy}
                      className="sm:w-44 py-3 border border-gray-300 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Save size={16} /> Taslak Kaydet
                    </button>
                    <button
                      onClick={submitReport}
                      disabled={busy}
                      className="sm:w-44 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md shadow-blue-500/10 cursor-pointer"
                    >
                      {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Raporu Gönder
                    </button>
                  </div>
                </>
              )}

            </div>

            {/* Sağ: geçmiş raporlar */}
            <div className={`${cardCls} lg:col-span-2 overflow-hidden`}>

              <div className="p-5 border-b border-gray-100 dark:border-slate-800/60">
                <h3 className="text-base font-bold flex items-center gap-2"><Clock className="text-blue-500" size={18} /> Geçmiş Raporlar</h3>
              </div>

              <div className="max-h-[640px] overflow-y-auto divide-y divide-gray-50 dark:divide-slate-800/40">
                {!loading && !history.length && (
                  <div className="flex flex-col items-center gap-2 py-12 text-gray-400 dark:text-slate-500"><Inbox size={30} /><span className="text-sm">Henüz gönderilmiş rapor yok.</span></div>
                )}
                {history.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setViewingId(r.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      r.id === viewingId ? 'bg-blue-50/70 dark:bg-blue-950/20' : 'hover:bg-gray-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{weekLabel(r.weekStart)}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-xs text-gray-500 dark:text-slate-400 mt-1.5 line-clamp-2">{r.completed}</p>
                    <div className="flex items-center justify-between mt-2 text-xs text-gray-400 dark:text-slate-500">
                      <span className="font-mono">R-{r.weekStart}</span>
                      <span>{shortDate(r.submittedAt)}</span>
                    </div>
                    {r.status === 'revision' && (
                      <div className="mt-2 text-xs font-semibold text-red-500 flex items-center gap-1"><MessageSquareWarning size={12} /> Yönetici düzeltme istedi</div>
                    )}
                  </button>
                ))}
              </div>

            </div>

          </div>

        </section>

      </div>

    </div>
  );
};

export default EditorReports;
