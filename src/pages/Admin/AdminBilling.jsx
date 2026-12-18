import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import AdminSidebar from "../../layout/AdminSidebar";
import { getAdminPlansApi, createPlanApi, updatePlanApi, deletePlanApi, apiMessage } from "../../services/adminApi";
import { Plus, Edit2, Trash2, CheckCircle2, XCircle, Package, Zap, Shield, Home, X, Loader2, Star, TrendingUp, TrendingDown, Wallet, Receipt } from "lucide-react";

// Sunucu: /admin/plans (routes/adminPanel.js). Müşteriler satıştaki paketleri GET /plans ile görür.
const iconMap = { home: Home, zap: Zap, shield: Shield };
const PERIOD_LABELS = { monthly: "/ ay", yearly: "/ yıl", lifetime: "Süresiz" };
const PERIOD_FROM_UI = { "Aylık": "monthly", "Yıllık": "yearly", "Süresiz": "lifetime" };
const PERIOD_TO_UI = { monthly: "Aylık", yearly: "Yıllık", lifetime: "Süresiz" };

const formatPrice = (p) => (!p ? "Ücretsiz" : `${Number(p).toLocaleString("tr-TR")} ₺`);
const limitText = (pkg) => {
  const homes = pkg.maxHomes ? `${pkg.maxHomes} Ev` : "Sınırsız Ev";
  const devices = pkg.maxDevices ? `${pkg.maxDevices} Cihaz` : "Sınırsız Cihaz";
  return `Maks. ${homes} / ${devices}`;
};
const money = (v) => `₺${Number(v || 0).toLocaleString("tr-TR", { maximumFractionDigits: 0 })}`;

const PackageCard = ({ pkg, onEdit, onDelete, onToggle }) => {
  const Icon = iconMap[pkg.icon] ?? Home;
  return (
    <div className={`relative bg-white dark:bg-slate-900 rounded-3xl p-8 border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${pkg.popular ? "border-purple-500/50 shadow-purple-500/10 dark:shadow-purple-900/20" : "border-slate-200 dark:border-slate-800"}`}>
      {pkg.popular && ( <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-gradient-to-r from-purple-500 to-blue-500 text-white px-4 py-1 rounded-full text-xs font-bold">En Çok Satan</div>)}
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-2xl"><Icon size={24} className="text-blue-500" /></div>
        <div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white">{pkg.name}</h3>
          <button type="button" onClick={onToggle} className="flex items-center gap-2 mt-1" title="Satış durumunu değiştir">
            <span className={`w-2 h-2 rounded-full ${pkg.status === "active" ? "bg-green-500" : "bg-red-500"}`}/>
            <span className="text-xs text-slate-500 dark:text-slate-400 hover:underline">{pkg.status === "active" ? "Aktif Satışta" : "Satışa Kapalı"}</span>
          </button>
        </div>
      </div>
      <div className="mb-6 pb-6 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-baseline gap-1">
          <span className="text-4xl font-extrabold text-slate-900 dark:text-white">{formatPrice(pkg.price)}</span>
          <span className="text-slate-500">{pkg.price ? PERIOD_LABELS[pkg.period] : "Süresiz"}</span>
        </div>
        <p className="text-sm text-blue-600 dark:text-blue-400 font-semibold mt-2">{limitText(pkg)}</p>
      </div>
      <ul className="space-y-4 mb-8">
        {(pkg.features ?? []).map((f, i) => ( <li key={i} className="flex items-start gap-3">
          {f.included ? ( <CheckCircle2 size={20} className="text-green-500" /> ) : ( <XCircle size={20} className="text-slate-400" /> )}
          <span className={`text-sm ${f.included ? "text-slate-700 dark:text-slate-300" : "text-slate-400 line-through"}`}>{f.name}</span>
        </li> ))}
      </ul>
      <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <button type="button" onClick={onEdit} className="flex-1 flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold py-2.5 rounded-xl">
          <Edit2 size={16} />
          Düzenle
        </button>
        <button type="button" onClick={onDelete} className="p-2.5 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 text-red-600 rounded-xl" title="Sil">
          <Trash2 size={18} />
        </button>
      </div>
    </div>
  );
};

const AdminBilling = () => {
  const [plans, setPlans] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [addModal, setAddModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [packageName, setPackageName] = useState('');
  const [packagePrice, setPackagePrice] = useState('');
  const [billingPeriod, setBillingPeriod] = useState('Aylık');
  const [packageIcon, setPackageIcon] = useState('home');
  const [packageStatus, setPackageStatus] = useState('active');
  const [packagePopular, setPackagePopular] = useState(false);
  const [maxHomes, setMaxHomes] = useState(1);
  const [maxDevices, setMaxDevices] = useState(5);
  const [features, setFeatures] = useState([]);
  const [newFeatureName, setNewFeatureName] = useState('');
  const [newFeatureIncluded, setNewFeatureIncluded] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await getAdminPlansApi();
      setPlans(data.plans ?? []);
      setSummary(data.summary ?? null);
      setLoadError(null);
    } catch (e) {
      setLoadError(e?.response?.status === 404 ? 'Sunucuda /admin/plans adresi yok: güncel sunucu dosyalarını yükle.' : apiMessage(e, 'Paketler alınamadı.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    load();
  }, [load]);

  const openNew = () => {
    setEditingId(null);
    setPackageName('');
    setPackagePrice('');
    setBillingPeriod('Aylık');
    setPackageIcon('home');
    setPackageStatus('active');
    setPackagePopular(false);
    setMaxHomes(1);
    setMaxDevices(5);
    setFeatures([{ name: 'Temel Cihaz Kontrolü', included: true }]);
    setAddModal(true);
  };

  const openEdit = (pkg) => {
    setEditingId(pkg._id);
    setPackageName(pkg.name);
    setPackagePrice(pkg.price ? String(pkg.price) : '');
    setBillingPeriod(PERIOD_TO_UI[pkg.period] ?? 'Aylık');
    setPackageIcon(pkg.icon ?? 'home');
    setPackageStatus(pkg.status ?? 'active');
    setPackagePopular(!!pkg.popular);
    setMaxHomes(pkg.maxHomes ?? 1);
    setMaxDevices(pkg.maxDevices ?? 5);
    setFeatures(pkg.features ?? []);
    setAddModal(true);
  };

  const handleAddFeature = () => {
    if (!newFeatureName.trim()) return;
    setFeatures([...features, { name: newFeatureName.trim(), included: newFeatureIncluded }]);
    setNewFeatureName('');
  };
  const handleRemoveFeature = (index) => {
    setFeatures(features.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const free = packagePrice === '0' || packagePrice === '';
    const payload = {
      name: packageName.trim(),
      price: free ? 0 : Number(packagePrice),
      period: free ? 'lifetime' : (PERIOD_FROM_UI[billingPeriod] ?? 'monthly'),
      icon: packageIcon,
      status: packageStatus,
      popular: packagePopular,
      maxHomes: Number(maxHomes) || 0,
      maxDevices: Number(maxDevices) || 0,
      features,
    };
    setSaving(true);
    try {
      if (editingId) {
        const saved = await updatePlanApi(editingId, payload);
        setPlans((prev) => prev.map((p) => (p._id === editingId ? saved : p)));
        toast.success('Paket güncellendi');
      } else {
        const saved = await createPlanApi(payload);
        setPlans((prev) => [...prev, saved]);
        toast.success('Paket oluşturuldu');
      }
      setAddModal(false);
    } catch (err) {
      toast.error(apiMessage(err, 'Paket kaydedilemedi.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (pkg) => {
    if (!window.confirm(`"${pkg.name}" paketi silinsin mi?`)) return;
    try {
      await deletePlanApi(pkg._id);
      setPlans((prev) => prev.filter((p) => p._id !== pkg._id));
      toast.success('Paket silindi');
    } catch (err) {
      toast.error(apiMessage(err, 'Paket silinemedi.'));
    }
  };

  const handleToggle = async (pkg) => {
    try {
      const saved = await updatePlanApi(pkg._id, { status: pkg.status === 'active' ? 'passive' : 'active' });
      setPlans((prev) => prev.map((p) => (p._id === pkg._id ? saved : p)));
    } catch (err) {
      toast.error(apiMessage(err, 'Durum değiştirilemedi.'));
    }
  };

  const revenueChange = summary && summary.revenueLastMonth ? ((summary.revenueThisMonth - summary.revenueLastMonth) / summary.revenueLastMonth) * 100 : null;

  return (

    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">

      <AdminSidebar />

      <main className="flex-1 p-6 md:p-8">

        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between gap-4 mb-10">

          <div>

            <h1 className="text-3xl font-bold flex items-center gap-3 text-slate-900 dark:text-white"><Package className="text-blue-500" />Lisans ve Paket Yönetimi</h1>
            <p className="text-slate-500 mt-1">Abonelik paketlerini ve limitlerini yönetin.</p>

          </div>

          <button onClick={openNew} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold flex items-center gap-2 shadow-lg">
            <Plus size={20} />
            Yeni Paket Ekle
          </button>

        </div>

        {loadError && <div className="max-w-7xl mx-auto mb-6 p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300">{loadError}</div>}

        {summary && (
          <div className="max-w-7xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
            {[
              { label: 'Bu ay gelir', value: money(summary.revenueThisMonth), icon: Wallet, extra: revenueChange == null ? null : `${revenueChange >= 0 ? '+' : ''}${revenueChange.toFixed(1)}% geçen aya göre`, up: revenueChange == null || revenueChange >= 0 },
              { label: 'Geçen ay gelir', value: money(summary.revenueLastMonth), icon: Receipt },
              { label: 'Bu ay ödenen sipariş', value: summary.ordersThisMonth, icon: Star },
              { label: 'Bu ay iade', value: money(summary.refundsThisMonth), icon: TrendingDown },
            ].map(({ label, value, icon: Icon, extra, up }) => (
              <div key={label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500"><Icon size={14} /> {label}</div>
                <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{value}</p>
                {extra && <p className={`text-xs font-semibold mt-1 flex items-center gap-1 ${up ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{extra}</p>}
              </div>
            ))}
          </div>
        )}

        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">

          {plans.map((pkg) => ( <PackageCard key={pkg._id} pkg={pkg} onEdit={() => openEdit(pkg)} onDelete={() => handleDelete(pkg)} onToggle={() => handleToggle(pkg)} /> ))}

        </div>

        {loading && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-blue-500" /></div>}
        {!loading && !loadError && plans.length === 0 && (
          <div className="max-w-7xl mx-auto text-center py-16 text-slate-500 dark:text-slate-400">
            Henüz paket yok. <button type="button" onClick={openNew} className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">İlk paketi oluştur</button>
          </div>
        )}

      </main>

      {addModal && ( <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">

        <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-lg shadow-2xl border border-gray-100 dark:border-slate-800 my-8 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">

          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-5 rounded-t-2xl flex items-center justify-between shadow-md">

            <div className="flex items-center gap-3">

              <div className="p-2 bg-white/10 rounded-xl"><Package size={22} /></div>

              <div>

                <h2 className="text-lg font-bold tracking-tight">{editingId ? 'Paketi Düzenle' : 'Yeni Satış Paketi Oluştur'}</h2>
                <p className="text-xs text-blue-100 mt-0.5">Müşteriler için yeni bir abonelik/lisans planı tanımlayın.</p>

              </div>

            </div>

            <button onClick={() => setAddModal(false)} className="bg-white/10 hover:bg-white/20 text-white p-2 rounded-xl transition-all cursor-pointer" type="button">
              <X size={16} />
            </button>

          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1 scrollbar-thin">

            <div className="grid grid-cols-3 gap-4">

              <div className="col-span-2">

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Paket Adı</label>
                <input type="text" required value={packageName} onChange={(e) => setPackageName(e.target.value)} placeholder="Örn: Başlangıç, Premium" className="w-full border border-gray-200 dark:border-slate-700 rounded-xl p-2.5 bg-gray-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-all"/>

              </div>

              <div>

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Paket İkonu</label>

                <select value={packageIcon} onChange={(e) => setPackageIcon(e.target.value)} className="w-full border border-gray-200 dark:border-slate-700 rounded-xl p-2.5 bg-gray-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:border-blue-500 focus:outline-none cursor-pointer font-medium">

                  <option value="home">🏠 Ev</option>
                  <option value="zap">⚡ Yıldırım</option>
                  <option value="shield">🛡️ Kalkan</option>

                </select>

              </div>

            </div>

            <div className="grid grid-cols-2 gap-4 bg-gray-50 dark:bg-slate-800/40 p-4 rounded-xl border border-gray-100 dark:border-slate-800/60">

              <div>

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Fiyat (₺)</label>
                <input type="number" min="0" value={packagePrice} onChange={(e) => setPackagePrice(e.target.value)} placeholder="0 yazarsanız Ücretsiz olur" className="w-full border border-gray-200 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:border-blue-500 focus:outline-none transition-all"/>

              </div>

              <div>

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Faturalandırma Dönemi</label>

                <select  disabled={packagePrice === '0' || packagePrice === ''} value={billingPeriod} onChange={(e) => setBillingPeriod(e.target.value)} className="w-full border border-gray-200 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:border-blue-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer font-medium">

                  <option value="Süresiz">Süresiz (Ücretsiz Paket)</option>
                  <option value="Aylık">Aylık</option>
                  <option value="Yıllık">Yıllık</option>

                </select>

              </div>

            </div>

            <div className="grid grid-cols-3 gap-4">

              <div>

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Maks. Ev (0 = sınırsız)</label>
                <input type="number" min="0" value={maxHomes} onChange={(e) => setMaxHomes(e.target.value)} className="w-full border border-gray-200 dark:border-slate-700 rounded-xl p-2.5 bg-gray-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none"/>

              </div>

              <div>

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Maks. Cihaz (0 = sınırsız)</label>
                <input type="number" min="0" value={maxDevices} onChange={(e) => setMaxDevices(e.target.value)} className="w-full border border-gray-200 dark:border-slate-700 rounded-xl p-2.5 bg-gray-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none"/>

              </div>

              <div>

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Yayın Durumu</label>

                <select value={packageStatus} onChange={(e) => setPackageStatus(e.target.value)} className="w-full border border-gray-200 dark:border-slate-700 rounded-xl p-2.5 bg-gray-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none cursor-pointer font-medium">

                  <option value="active">Aktif (Satışta)</option>
                  <option value="passive">Pasif (Gizli)</option>

                </select>

              </div>

            </div>

            <div className="border-t border-gray-100 dark:border-slate-800/80 pt-4 space-y-3">

              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">Paket Özellikleri Ayarı</label>

              <div className="flex gap-2 items-center bg-gray-50 dark:bg-slate-800/30 p-2 rounded-xl border border-gray-200/60 dark:border-slate-800/60">

                <input type="text" value={newFeatureName} onChange={(e) => setNewFeatureName(e.target.value)} placeholder="Örn: 7/24 Öncelikli Destek" className="flex-1 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none"/>

                <select value={newFeatureIncluded ? "true" : "false"} onChange={(e) => setNewFeatureIncluded(e.target.value === "true")} className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs rounded-lg p-2 text-slate-700 dark:text-white focus:outline-none cursor-pointer">

                  <option value="true">Dahil ✔</option>
                  <option value="false">Dahil Değil ❌</option>

                </select>

                <button type="button" onClick={handleAddFeature} className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors cursor-pointer">
                  <Plus size={16} />
                </button>

              </div>

              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">

                {features.map((feature, index) => ( <div key={index} className="flex items-center justify-between text-xs p-2 bg-white dark:bg-slate-800/50 rounded-lg border border-gray-100 dark:border-slate-800/40 hover:border-gray-200 dark:hover:border-slate-700 transition-colors">

                  <div className="flex items-center gap-2">

                    <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${feature.included ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400' : 'bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'}`}>{feature.included ? '✓' : '✕'}</span>
                    <span className="text-slate-700 dark:text-slate-300 font-medium">{feature.name}</span>

                  </div>

                  <button type="button" onClick={() => handleRemoveFeature(index)} className="text-slate-400 hover:text-rose-500 p-1 rounded transition-colors">
                    <Trash2 size={14} />
                  </button>

                </div> ))}

                {features.length === 0 && ( <p className="text-center text-xs text-slate-400 dark:text-slate-500 py-3 italic">Henüz bir kural/özellik eklenmedi.</p> )}

              </div>

            </div>

            <div className="pt-2">

              <label className="flex items-center gap-2 mb-4 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input type="checkbox" checked={packagePopular} onChange={(e) => setPackagePopular(e.target.checked)} className="w-4 h-4 accent-purple-600" />
                "En Çok Satan" rozeti göster
              </label>

              <button type="submit" disabled={saving} className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white py-3 rounded-xl font-bold transition-all shadow-lg shadow-blue-500/10 cursor-pointer text-sm disabled:opacity-60">
                {saving && <Loader2 size={16} className="animate-spin" />}
                {editingId ? 'Değişiklikleri Kaydet' : 'Paketi Kaydet'}
              </button>

            </div>

          </form>

        </div>

      </div> )}

    </div>
  );
};

export default AdminBilling;