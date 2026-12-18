// src/pages/Editor/EditorDashboard.jsx
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

import EditorSidebar from '../../layout/EditorSidebar';
import { getEditorOverviewApi, toggleEditorCouponApi, createEditorCouponApi, apiMessage, isMissingEndpoint } from '../../services/adminApi';

import {
  LayoutDashboard, Sparkles, Package, Wallet, AlertTriangle, MessageSquare,
  Ticket, ShoppingBag, Plus, ArrowUpRight, TrendingUp, Clock, Mail, RefreshCw, X, Loader2, Inbox
} from 'lucide-react';

const STATUS_META = {
  pending:   { label: 'Bekliyor',     cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' },
  confirmed: { label: 'Onaylandı',    cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' },
  preparing: { label: 'Hazırlanıyor', cls: 'bg-purple-100 text-purple-700 dark:bg-purple-500/10 dark:text-purple-400' },
  shipped:   { label: 'Kargoda',      cls: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-400' },
  delivered: { label: 'Teslim Edildi', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' },
  cancelled: { label: 'İptal',        cls: 'bg-gray-200 text-gray-700 dark:bg-slate-700 dark:text-slate-300' },
  refunded:  { label: 'İade',         cls: 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400' },
};

const timeAgo = (d) => {
  if (!d) return '';
  const min = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (min < 1) return 'şimdi';
  if (min < 60) return `${min} dk`;
  if (min < 1440) return `${Math.round(min / 60)} sa`;
  return `${Math.round(min / 1440)} g`;
};

const couponLabel = (c) => (
  c.discountType === 'percentage' ? `%${c.value} indirim`
    : c.discountType === 'fixed' ? `${money(c.value)} indirim`
      : c.discountType === 'free_shipping' ? 'Ücretsiz kargo' : 'Kampanya'
);

const EMPTY_COUPON = { code: '', name: '', discountType: 'percentage', value: '', minAmount: '', totalUsage: '', expiresAt: '' };

const money = (n) => Number(n || 0).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });

const cardCls = 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl p-5 md:p-6 shadow-sm';

const CardTitle = ({ icon: Icon, title, action, onAction }) => (
  <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100 dark:border-slate-800/60">
    <h3 className="text-base font-bold flex items-center gap-2"><Icon className="text-blue-500" size={18} /> {title}</h3>
    {action && (
      <button onClick={onAction} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer">
        {action} <ArrowUpRight size={12} />
      </button>
    )}
  </div>
);

const EditorDashboard = () => {

  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [couponModal, setCouponModal] = useState(false);
  const [couponForm, setCouponForm] = useState(EMPTY_COUPON);
  const [couponSaving, setCouponSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getEditorOverviewApi());
      setError('');
    } catch (e) {
      setError(isMissingEndpoint(e)
        ? 'Sunucuda editör paneli uç noktaları yok. Sunucuyu güncel mqttserver dosyalarıyla güncelleyip yeniden başlatın.'
        : apiMessage(e, 'Veriler alınamadı.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    load();
  }, [load]);

  const coupons = data?.coupons ?? [];
  const st = data?.stats;

  const STATS = [
    { label: 'Bekleyen Sipariş', value: st ? String(st.pendingOrders) : '—', sub: st ? `+${st.pendingToday} bugün` : '', icon: Package, color: 'from-amber-500 to-orange-500' },
    {
      label: 'Bugünkü Ciro', value: st ? money(st.revenueToday) : '—',
      sub: !st ? '' : st.revenueChange == null ? `dün ${money(st.revenueYesterday)}` : `${st.revenueChange >= 0 ? '+' : ''}${st.revenueChange}% dünden`,
      icon: Wallet, color: 'from-emerald-500 to-teal-500',
    },
    { label: 'Düşük Stok', value: st ? String(st.lowStock) : '—', sub: st ? `${st.lowStockLimit} adet ve altı` : '', icon: AlertTriangle, color: 'from-red-500 to-pink-500' },
    { label: 'Yeni Mesaj', value: st ? String(st.unreadMessages) : '—', sub: st ? `${st.waitingTickets} talep yanıt bekliyor` : '', icon: MessageSquare, color: 'from-blue-500 to-purple-500' },
  ];

  const toggleCoupon = async (c) => {
    setData((d) => ({ ...d, coupons: d.coupons.map((x) => (x.id === c.id ? { ...x, active: !c.active } : x)) }));
    try {
      await toggleEditorCouponApi(c.id, !c.active);
      toast.success(`${c.code} ${!c.active ? 'açıldı' : 'kapatıldı'}`);
    } catch (e) {
      setData((d) => ({ ...d, coupons: d.coupons.map((x) => (x.id === c.id ? { ...x, active: c.active } : x)) }));
      toast.error(apiMessage(e, 'Kupon güncellenemedi.'));
    }
  };

  const saveCoupon = async (e) => {
    e.preventDefault();
    setCouponSaving(true);
    try {
      const created = await createEditorCouponApi({
        ...couponForm,
        value: Number(couponForm.value) || 0,
        minAmount: Number(couponForm.minAmount) || 0,
        totalUsage: Number(couponForm.totalUsage) || null,
        expiresAt: couponForm.expiresAt ? new Date(`${couponForm.expiresAt}T23:59:59`).toISOString() : null,
      });
      setData((d) => ({ ...d, coupons: [created, ...(d?.coupons ?? [])].slice(0, 6) }));
      toast.success(`${created.code} oluşturuldu`);
      setCouponModal(false);
      setCouponForm(EMPTY_COUPON);
    } catch (err) {
      toast.error(apiMessage(err, 'Kupon oluşturulamadı.'));
    } finally {
      setCouponSaving(false);
    }
  };

  const stockColor = (stock) =>
    stock <= 10 ? 'bg-red-500' : stock <= 30 ? 'bg-amber-500' : 'bg-emerald-500';
  const maxStock = Math.max(100, ...(data?.products ?? []).map((p) => p.stock));

  const quickActions = [
    { label: 'Yeni Ürün',   icon: Plus,        onClick: () => navigate('/editor/addproduct') },
    { label: 'Yeni Kupon',  icon: Ticket,      onClick: () => setCouponModal(true) },
    { label: 'Siparişler',  icon: ShoppingBag, onClick: () => navigate('/editor/orders') },
    { label: 'Mesajlar',    icon: Mail,        onClick: () => navigate('/editor/message') },
  ];

  const inputCls = 'w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-blue-500';

  return (

    <div className="flex min-h-screen bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-white transition-colors duration-300">

      <EditorSidebar />

      <div className="flex-1 overflow-y-auto">

        {/* Başlık */}
        <section className="relative pt-8 pb-6 px-6 border-b border-gray-200 dark:border-slate-800/60 bg-white dark:bg-slate-900/40">

          <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 to-purple-500/5 pointer-events-none" />

          <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4 relative z-10">

            <div className="flex items-center gap-4">

              <div className="p-3 bg-gradient-to-br from-blue-500 to-purple-500 rounded-2xl text-white shadow-md shadow-blue-500/20"><LayoutDashboard size={28} /></div>

              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400 flex items-center gap-1.5"><Sparkles size={12} className="animate-pulse" /> Editör Paneli</span>
                <h1 className="text-2xl md:text-3xl font-black tracking-tight mt-0.5">Genel Bakış</h1>
              </div>

            </div>

            <p className="text-sm text-gray-500 dark:text-slate-400 max-w-sm md:text-right">Siparişleri, ürünleri, kuponları ve müşteri mesajlarını tek ekrandan takip edin.</p>

          </div>

        </section>

        <section className="py-8 px-6 max-w-6xl mx-auto space-y-6">

          {error && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300">
              <span>{error}</span>
              <button onClick={load} className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold bg-white/70 dark:bg-slate-900 whitespace-nowrap cursor-pointer"><RefreshCw size={14} /> Tekrar dene</button>
            </div>
          )}

          {/* İstatistik kartları */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STATS.map((s) => (
              <div key={s.label} className={`${cardCls} flex items-center gap-4`}>
                <div className={`p-3 rounded-2xl text-white bg-gradient-to-br ${s.color} shadow-md`}><s.icon size={22} /></div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500">{s.label}</div>
                  <div className="text-2xl font-black leading-tight">{s.value}</div>
                  <div className="text-xs text-gray-500 dark:text-slate-400 flex items-center gap-1"><TrendingUp size={11} /> {s.sub}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Hızlı işlemler */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {quickActions.map((a) => (
              <button
                key={a.label}
                onClick={a.onClick}
                className="flex items-center justify-center gap-2 py-3.5 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl font-bold text-sm shadow-md shadow-blue-500/10 transition-all cursor-pointer"
              >
                <a.icon size={16} /> {a.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">

            {/* Sol: siparişler + ürünler */}
            <div className="lg:col-span-2 space-y-6">

              <div className={cardCls}>
                <CardTitle icon={Package} title="Son Siparişler" action="Tümünü Gör" onAction={() => navigate('/editor/orders')} />
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wider text-gray-500 dark:text-slate-400">
                        <th className="pb-3 font-bold">Sipariş No</th>
                        <th className="pb-3 font-bold">Müşteri</th>
                        <th className="pb-3 font-bold">Tutar</th>
                        <th className="pb-3 font-bold">Durum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data?.recentOrders ?? []).map((o) => (
                        <tr key={o.id} onClick={() => navigate('/editor/orders')} className="border-t border-gray-50 dark:border-slate-800/40 hover:bg-gray-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer">
                          <td className="py-3.5 pr-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">{o.no}</td>
                          <td className="py-3.5 pr-3 font-semibold whitespace-nowrap">{o.customer}</td>
                          <td className="py-3.5 pr-3 font-bold whitespace-nowrap">{money(o.total)}</td>
                          <td className="py-3.5">
                            <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${(STATUS_META[o.status] ?? STATUS_META.pending).cls}`}>{(STATUS_META[o.status] ?? { label: o.status }).label}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!loading && data && !data.recentOrders?.length && <p className="py-8 text-center text-sm text-gray-400 dark:text-slate-500">Henüz sipariş yok.</p>}
                  {loading && !data && <div className="py-8 flex justify-center text-gray-400"><Loader2 className="animate-spin" size={20} /></div>}
                </div>
              </div>

              <div className={cardCls}>
                <CardTitle icon={ShoppingBag} title="Ürün Stok Durumu (en az olanlar)" action="Ürünleri Yönet" onAction={() => navigate('/editor/products')} />
                <div className="space-y-4">
                  {!loading && data && !data.products?.length && <p className="text-sm text-gray-400 dark:text-slate-500">Ürün yok.</p>}
                  {(data?.products ?? []).map((p) => (
                    <div key={p.id}>
                      <div className="flex items-center justify-between text-sm mb-1.5">
                        <span className="font-semibold">{p.name}</span>
                        <span className={`text-xs font-bold ${p.stock <= 10 ? 'text-red-500' : 'text-gray-500 dark:text-slate-400'}`}>
                          {p.stock} adet {p.stock <= 10 && '• Kritik'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${stockColor(p.stock)} transition-all`} style={{ width: `${Math.min(100, (p.stock / maxStock) * 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* Sağ: kuponlar + mesajlar */}
            <div className="space-y-6">

              <div className={cardCls}>
                <CardTitle icon={Ticket} title="Kupon Kodları" action="Yeni" onAction={() => setCouponModal(true)} />
                <div className="space-y-3">
                  {!loading && data && !coupons.length && <p className="text-sm text-gray-400 dark:text-slate-500">Henüz kupon yok.</p>}
                  {coupons.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-3 p-3.5 bg-gray-50 dark:bg-slate-800/40 rounded-2xl">
                      <div>
                        <div className="font-mono font-black text-sm tracking-wide">{c.code}</div>
                        <div className="text-xs text-gray-500 dark:text-slate-400">{couponLabel(c)} • {c.used} kullanım</div>
                      </div>
                      <button
                        onClick={() => toggleCoupon(c)}
                        aria-label={`${c.code} durumunu değiştir`}
                        className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${c.active ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-slate-700'}`}
                      >
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${c.active ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className={cardCls}>
                <CardTitle icon={MessageSquare} title="Müşteri Mesajları" action="Tümü" onAction={() => navigate('/editor/message')} />
                <div className="space-y-3">
                  {!loading && data && !data.messages?.length && <div className="flex flex-col items-center gap-2 py-6 text-gray-400 dark:text-slate-500"><Inbox size={28} /><span className="text-sm">Mesaj yok.</span></div>}
                  {(data?.messages ?? []).map((m) => (
                    <div key={m.userId} onClick={() => navigate('/editor/message')} className="flex items-start gap-3 p-3 rounded-2xl hover:bg-gray-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer">
                      <div className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white text-xs font-black flex items-center justify-center">
                        {String(m.name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold truncate flex items-center gap-1.5">
                            {m.name}
                            {m.unread && <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />}
                          </span>
                          <span className="text-xs text-gray-400 dark:text-slate-500 flex items-center gap-1 shrink-0"><Clock size={10} /> {timeAgo(m.createdAt)}</span>
                        </div>
                        <p className={`text-xs mt-0.5 line-clamp-2 ${m.unread ? 'text-gray-700 dark:text-slate-300 font-medium' : 'text-gray-500 dark:text-slate-400'}`}>{m.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>

          </div>

        </section>

      </div>

      {couponModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={() => !couponSaving && setCouponModal(false)}>
          <form onSubmit={saveCoupon} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black flex items-center gap-2"><Ticket size={18} className="text-blue-500" /> Yeni Kupon</h3>
              <button type="button" onClick={() => setCouponModal(false)} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-800 cursor-pointer"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 text-xs font-bold text-gray-500 dark:text-slate-400">Kod
                <input required value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} maxLength={32} placeholder="AKILLIEV20" className={`${inputCls} mt-1 font-mono`} />
              </label>
              <label className="col-span-2 text-xs font-bold text-gray-500 dark:text-slate-400">Açıklama (isteğe bağlı)
                <input value={couponForm.name} onChange={(e) => setCouponForm({ ...couponForm, name: e.target.value })} maxLength={120} placeholder="Yılbaşı kampanyası" className={`${inputCls} mt-1`} />
              </label>
              <label className="text-xs font-bold text-gray-500 dark:text-slate-400">Tür
                <select value={couponForm.discountType} onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })} className={`${inputCls} mt-1`}>
                  <option value="percentage">Yüzde (%)</option>
                  <option value="fixed">Tutar (₺)</option>
                  <option value="free_shipping">Ücretsiz kargo</option>
                </select>
              </label>
              <label className="text-xs font-bold text-gray-500 dark:text-slate-400">{couponForm.discountType === 'fixed' ? 'İndirim (₺)' : 'İndirim (%)'}
                <input type="number" min="0" step="any" disabled={couponForm.discountType === 'free_shipping'} required={couponForm.discountType !== 'free_shipping'} value={couponForm.value} onChange={(e) => setCouponForm({ ...couponForm, value: e.target.value })} className={`${inputCls} mt-1 disabled:opacity-50`} />
              </label>
              <label className="text-xs font-bold text-gray-500 dark:text-slate-400">En az sepet (₺)
                <input type="number" min="0" value={couponForm.minAmount} onChange={(e) => setCouponForm({ ...couponForm, minAmount: e.target.value })} placeholder="0" className={`${inputCls} mt-1`} />
              </label>
              <label className="text-xs font-bold text-gray-500 dark:text-slate-400">Toplam kullanım
                <input type="number" min="0" value={couponForm.totalUsage} onChange={(e) => setCouponForm({ ...couponForm, totalUsage: e.target.value })} placeholder="Sınırsız" className={`${inputCls} mt-1`} />
              </label>
              <label className="col-span-2 text-xs font-bold text-gray-500 dark:text-slate-400">Bitiş tarihi (boş = süresiz)
                <input type="date" value={couponForm.expiresAt} onChange={(e) => setCouponForm({ ...couponForm, expiresAt: e.target.value })} className={`${inputCls} mt-1`} />
              </label>
            </div>
            <button type="submit" disabled={couponSaving} className="w-full py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer">
              {couponSaving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Kuponu Oluştur
            </button>
          </form>
        </div>
      )}

    </div>
  );
};

export default EditorDashboard;
