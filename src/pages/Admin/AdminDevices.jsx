import React, { useCallback, useEffect, useState } from 'react';

import AdminSidebar from '../../layout/AdminSidebar';
import { getAdminDevicesApi, apiMessage } from '../../services/adminApi';

import { RefreshCw, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

const PAGE_SIZE = 50;

const TYPE_LABELS = {
  relay: 'Röle',
  getaway: 'Röle',
  boiler: 'Kombi',
  thermostat: 'Termostat',
  valve: 'Vana',
  curtain: 'Perde',
  gas_sensor: 'Gaz sensörü',
  water_sensor: 'Su sensörü',
  temperature_sensor: 'Sıcaklık sensörü',
  motion_sensor: 'Hareket sensörü',
  gateway: 'Ağ geçidi',
  sensor: 'Sensör',
  IR_controller: 'IR kumanda',
};

const STATUS_VIEW = {
  online: { label: 'Online', badge: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500 animate-pulse' },
  offline: { label: 'Offline', badge: 'bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-gray-400', dot: 'bg-gray-400' },
  warning: { label: 'Uyarı', badge: 'bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400', dot: 'bg-amber-500' },
  alert: { label: 'Alarm', badge: 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400', dot: 'bg-rose-500 animate-bounce' },
};

const pad = (n) => String(n).padStart(2, '0');
const lastSeenText = (value, status) => {
  if (status === 'online') return 'Şimdi';
  if (!value) return '—';
  const d = new Date(value);
  const sec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (sec < 60) return 'Az önce';
  if (sec < 3600) return `${Math.floor(sec / 60)} dk önce`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} saat önce`;
  if (sec < 7 * 86400) return `${Math.floor(sec / 86400)} gün önce`;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};

const AdminDevices = () => {

  const [devices, setDevices] = useState([]);
  const [counts, setCounts] = useState({ total: 0, online: 0, offline: 0, problem: 0 });
  const [types, setTypes] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAdminDevicesApi({
        page,
        limit: PAGE_SIZE,
        ...(search ? { search } : {}),
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
        ...(typeFilter ? { type: typeFilter } : {}),
      });
      setDevices(data.devices ?? []);
      setCounts(data.counts ?? { total: 0, online: 0, offline: 0, problem: 0 });
      setTypes(data.types ?? []);
      setTotal(data.total ?? 0);
      setError(null);
    } catch (e) {
      setError(e?.response?.status === 404 ? 'Sunucuda /admin/devices adresi yok. Güncel sunucu dosyalarını (routes/adminPanel.js) yükleyip yeniden başlat.' : apiMessage(e, 'Cihazlar alınamadı.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, typeFilter]);

  useEffect(() => { load(); }, [load]);

  // Arama: yazmayı bırakınca
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (

    <div className="flex h-screen bg-gray-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden font-sans">

      <AdminSidebar />

      <div className="flex-1 overflow-y-auto p-6 md:p-8 pb-28 lg:pb-8 transition-colors duration-200">

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 mb-8 border-b border-gray-200 dark:border-slate-800 pb-6">

          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Şirket Yönetim Paneli</div>
            <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white mt-1 tracking-tight">Sistemdeki Tüm Cihazlar</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Platformunuza kayıtlı tüm kullanıcı cihazlarını ve anlık bağlantı durumlarını buradan izleyin.</p>
          </div>

          <div className="grid grid-cols-3 gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm">
            <div className="px-2">
              <span className="text-xs text-gray-400 dark:text-gray-500 block font-medium">Toplam</span>
              <span className="text-xl font-bold text-indigo-600 dark:text-indigo-400">{counts.total}</span>
            </div>
            <div className="px-2 border-l border-gray-200 dark:border-slate-800">
              <span className="text-xs text-emerald-500 block font-medium">Online</span>
              <span className="text-xl font-bold text-emerald-500">{counts.online}</span>
            </div>
            <div className="px-2 border-l border-gray-200 dark:border-slate-800">
              <span className="text-xs text-rose-500 block font-medium">Sorunlu</span>
              <span className="text-xl font-bold text-rose-500">{counts.problem}</span>
            </div>
          </div>

        </div>

        <div className="flex flex-col sm:flex-row gap-4 mb-6">

          <input type="text" placeholder="Cihaz adı, seri no veya kullanıcı adı / e-posta ile ara..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="flex-1 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"/>

          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer font-medium">
            <option value="all">Tüm Durumlar</option>
            <option value="online">Online (Aktif) · {counts.online}</option>
            <option value="offline">Offline (Bağlantı Yok) · {counts.offline}</option>
            <option value="problem">Uyarı / Alarm · {counts.problem}</option>
          </select>

          <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer font-medium">
            <option value="">Tüm Tipler</option>
            {types.map((t) => <option key={t} value={t}>{TYPE_LABELS[t] ?? t}</option>)}
          </select>

          <button type="button" onClick={load} title="Yenile" className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800">
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>

        </div>

        {error && <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-sm text-red-700 dark:text-red-300">{error}</div>}

        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">

          <div className="overflow-x-auto">

            <table className="w-full text-left border-collapse">

              <thead>
                <tr className="bg-gray-100 dark:bg-slate-800/50 text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wider border-b border-gray-200 dark:border-slate-800">
                  <th className="p-4 font-bold">Seri No</th>
                  <th className="p-4 font-bold">Cihaz Adı</th>
                  <th className="p-4 font-bold">Tip</th>
                  <th className="p-4 font-bold">Cihaz Sahibi</th>
                  <th className="p-4 font-bold">Ev</th>
                  <th className="p-4 font-bold">Yazılım</th>
                  <th className="p-4 font-bold">Son Görülme</th>
                  <th className="p-4 font-bold text-center">Durum</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100 dark:divide-slate-800 text-sm">

                {devices.map((device) => {
                  const st = STATUS_VIEW[device.status] ?? STATUS_VIEW.offline;
                  return (
                    <tr key={device._id} className="hover:bg-gray-50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="p-4 font-mono text-xs text-indigo-600 dark:text-indigo-400 font-bold">{device.serialNumber || '—'}</td>
                      <td className="p-4 font-semibold text-gray-950 dark:text-white">{device.name}</td>
                      <td className="p-4"><span className="px-2.5 py-1 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-medium rounded-md">{TYPE_LABELS[device.type] ?? device.type}</span></td>
                      <td className="p-4">
                        <p className="text-gray-700 dark:text-gray-200 font-medium">{device.owner?.name ?? '—'}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500">{device.owner?.email ?? ''}</p>
                      </td>
                      <td className="p-4 text-gray-500 dark:text-gray-400">{device.home?.name ?? '—'}</td>
                      <td className="p-4 text-xs font-mono text-gray-500 dark:text-gray-400">{device.firmwareVersion ?? '—'}</td>
                      <td className="p-4 text-xs font-mono text-gray-400 dark:text-gray-500">{lastSeenText(device.lastSeen, device.status)}</td>
                      <td className="p-4 text-center">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${st.badge}`}><span className={`w-2 h-2 rounded-full ${st.dot}`} />{st.label}</span>
                      </td>
                    </tr>
                  );
                })}

              </tbody>

            </table>

          </div>

          {loading && devices.length === 0 && <div className="flex justify-center py-12"><Loader2 className="animate-spin text-indigo-500" /></div>}
          {!loading && !error && devices.length === 0 && ( <div className="text-center py-12 text-gray-400 dark:text-gray-500 font-medium">Sistemde aranan kriterlere uygun cihaz kaydı bulunamadı.</div> )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 dark:border-slate-800 text-sm">
              <span className="text-gray-500 dark:text-slate-400">{total} cihaz · Sayfa {page}/{totalPages}</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="p-2 rounded-lg border border-gray-200 dark:border-slate-700 disabled:opacity-40"><ChevronLeft size={16} /></button>
                <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="p-2 rounded-lg border border-gray-200 dark:border-slate-700 disabled:opacity-40"><ChevronRight size={16} /></button>
              </div>
            </div>
          )}

        </div>

      </div>

    </div>
  );
};

export default AdminDevices;
