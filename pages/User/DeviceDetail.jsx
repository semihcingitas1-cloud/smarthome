import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';

import { getMyDevices, toggleRelay, updateDevice, deleteDevice, getLatestFirmware, sendOtaUpdate, acknowledgeWaterAlarm, acknowledgeGasAlarm, setRelayTimer, cancelRelayTimer, valveCommand, curtainCommand, setThermostat } from '../../redux/devicesSlice';

import Sidebar from '../../layout/Sidebar';

import { ArrowLeft, Zap, Power, Timer, X, Check, Pencil, Trash2, Wifi, WifiOff, Clock, Settings, Loader2, Flame, Droplets, ShieldCheck, AlertTriangle, Thermometer, Snowflake, Leaf, Minus, Plus, ChevronUp, ChevronDown, Pause, Blinds, Download, CheckCircle2, Battery, Cpu, ToggleLeft, Hand, Unplug, Gauge, Activity } from 'lucide-react';

// ───────────────────────── ORTAK ─────────────────────────

const pad = (n) => String(n).padStart(2, '0');

const timeAgo = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const sec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (sec < 60) return 'az önce';
  if (sec < 3600) return `${Math.floor(sec / 60)} dk önce`;
  if (sec < 86400) return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const formatRemaining = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

const compareVersions = (a, b) => {
  const pa = String(a).replace(/^v/i, '').split('.').map(Number);
  const pb = String(b).replace(/^v/i, '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
};
const withV = (v) => (v ? `v${String(v).replace(/^v/i, '')}` : '—');

const ACCESS_DENIED_CODES = new Set(['ACCESS_DENIED', 'OUTSIDE_SCHEDULE', 'USAGE_LIMIT', 'NO_ACCESS', 'FORBIDDEN']);

// Komut sonucu: hata varsa kullanıcıya söyle
const reportResult = (result, okText) => {
  if (result.meta.requestStatus === 'fulfilled') {
    if (okText) toast.success(okText);
    return true;
  }
  const p = result.payload ?? {};
  const msg = typeof p === 'string' ? p : p.message;
  if (p.status === 404) toast.error('Sunucu bu komutu henüz desteklemiyor.');
  else if (ACCESS_DENIED_CODES.has(p.code)) toast.error(msg || 'Bu cihazı şu an kullanma iznin yok.');
  else toast.error(msg || 'Komut gönderilemedi. Tekrar dene.');
  return false;
};

const TYPE_META = {
  relay: { label: 'Akıllı röle', icon: Zap, color: '#3b82f6' },
  getaway: { label: 'Akıllı röle', icon: Zap, color: '#3b82f6' },
  boiler: { label: 'Kombi termostatı', icon: Flame, color: '#f97316' },
  thermostat: { label: 'Termostat', icon: Thermometer, color: '#f97316' },
  valve: { label: 'Su vanası', icon: Droplets, color: '#0ea5e9' },
  curtain: { label: 'Akıllı perde', icon: Blinds, color: '#8b5cf6' },
  gas_sensor: { label: 'Gaz sensörü', icon: Flame, color: '#ef4444' },
  water_sensor: { label: 'Su kaçağı sensörü', icon: Droplets, color: '#06b6d4' },
  temperature_sensor: { label: 'Sıcaklık sensörü', icon: Thermometer, color: '#10b981' },
  motion_sensor: { label: 'Hareket sensörü', icon: Activity, color: '#6366f1' },
};
const metaOf = (type) => TYPE_META[type] ?? { label: type || 'Cihaz', icon: Cpu, color: '#64748b' };

const Card = ({ title, icon: Icon, right, children, className = '' }) => (
  <section className={`bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl p-6 ${className}`}>
    {(title || right) && (
      <div className="flex items-center justify-between mb-4 gap-3">
        <h3 className="flex items-center gap-2 font-bold text-gray-900 dark:text-white">{Icon && <Icon size={18} className="text-gray-400 dark:text-slate-500" />}{title}</h3>
        {right}
      </div>
    )}
    {children}
  </section>
);

const Stat = ({ label, value, sub, color }) => (
  <div className="rounded-2xl bg-gray-50 dark:bg-slate-800/50 p-4">
    <p className="text-[11px] font-bold uppercase tracking-widest text-gray-500 dark:text-slate-500">{label}</p>
    <p className="text-2xl font-black mt-1" style={color ? { color } : undefined}><span className={color ? '' : 'text-gray-900 dark:text-white'}>{value}</span></p>
    {sub && <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{sub}</p>}
  </div>
);

const Switch = ({ value, onChange, disabled, color = 'bg-blue-600' }) => (
  <button type="button" role="switch" aria-checked={!!value} disabled={disabled} onClick={() => onChange(!value)} className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 disabled:opacity-50 ${value ? color : 'bg-gray-300 dark:bg-slate-700'}`}>
    <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${value ? 'translate-x-5' : ''}`} />
  </button>
);

const Btn = ({ children, onClick, disabled, variant = 'soft', className = '', busy }) => {
  const styles = {
    primary: 'bg-blue-600 hover:bg-blue-500 text-white',
    danger: 'bg-red-600 hover:bg-red-500 text-white',
    soft: 'bg-gray-100 hover:bg-gray-200 text-gray-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200',
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled || busy} className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${styles[variant]} ${className}`}>
      {busy && <Loader2 size={15} className="animate-spin" />}{children}
    </button>
  );
};

// ───────────────────────── RÖLE ─────────────────────────

const TIMER_PRESETS = [5, 15, 30, 60, 120];
const MAX_TIMER_MINUTES = 24 * 60;
const INPUT_TYPES = [
  { id: 'toggle', label: 'Açık/kapalı anahtar', desc: 'Klasik duvar anahtarı. Konumu otomasyonda kullanılır.' },
  { id: 'momentary', label: 'Buton (basmalı)', desc: 'Yaylı buton. Tek, çift ve uzun basış ayrı otomasyon tetikler.' },
];
const INPUT_EVENT_LABELS = { single: 'Tek basış', double: 'Çift basış', long: 'Uzun basış' };
const inputTypeOf = (c) => (c?.inputType === 'momentary' ? 'momentary' : 'toggle');
const describeInput = (c) => {
  if (c?.detached !== true) return null;
  const ago = timeAgo(c.inputAt);
  if (inputTypeOf(c) === 'momentary') {
    const ev = INPUT_EVENT_LABELS[c.lastInputEvent ?? c.inputEvent];
    return ev ? `Son: ${ev.toLowerCase()}${ago ? ` · ${ago}` : ''}` : 'Buton henüz basılmadı';
  }
  if (c.input === 'on' || c.input === 'off') return `Anahtar ${c.input === 'on' ? 'açık' : 'kapalı'}${ago ? ` · ${ago}` : ''}`;
  return 'Anahtar durumu bekleniyor';
};

const RelayPanel = ({ device, offline }) => {

  const dispatch = useDispatch();

  // Tek kanallı eski cihazları da tek kanal gibi göster
  const channels = useMemo(() => {
    const list = device.data?.relayChannels ?? [];
    if (list.length) return [...list].sort((a, b) => a.index - b.index);
    return [{ index: 0, label: null, state: device.data?.relayState ?? 'off', legacy: true }];
  }, [device.data]);

  const label = (c) => c.label || (channels.length > 1 ? `Kanal ${c.index + 1}` : device.name);

  const [busyIndex, setBusyIndex] = useState(null);
  const [now, setNow] = useState(Date.now());

  // Zamanlayıcı formu
  const [timerChannel, setTimerChannel] = useState(channels[0]?.index ?? 0);
  const [target, setTarget] = useState('off');
  const [minutes, setMinutes] = useState(30);
  const [customText, setCustomText] = useState('');
  const [timerBusy, setTimerBusy] = useState(false);
  const [cancelling, setCancelling] = useState(null);

  // Kanal ayarları
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [drafts, setDrafts] = useState({});
  const [savingSettings, setSavingSettings] = useState(false);

  const activeTimers = channels
    .filter((c) => c.timer?.endsAt && new Date(c.timer.endsAt).getTime() > now)
    .map((c) => ({ channel: c, endsAt: new Date(c.timer.endsAt).getTime(), target: c.timer.target }));
  const hasActive = activeTimers.length > 0;

  useEffect(() => {
    if (!hasActive) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hasActive]);

  // Süre dolunca cihazın yeni durumunu çek
  const expiredKey = channels.filter((c) => c.timer?.endsAt && new Date(c.timer.endsAt).getTime() <= now).map((c) => c.index).join(',');
  useEffect(() => {
    if (!expiredKey) return undefined;
    const r = setTimeout(() => dispatch(getMyDevices({ silent: true })), 1500);
    return () => clearTimeout(r);
  }, [expiredKey, dispatch]);

  const toggle = async (c) => {
    setBusyIndex(c.index);
    const action = c.state === 'on' ? 'off' : 'on';
    const result = await dispatch(toggleRelay({ serialNumber: device.serialNumber, action, channel: c.legacy ? undefined : c.index }));
    setBusyIndex(null);
    reportResult(result);
  };

  // Basmalı (push) kanal: kısa süre aç, sonra kapat
  const push = async (c) => {
    setBusyIndex(c.index);
    const on = await dispatch(toggleRelay({ serialNumber: device.serialNumber, action: 'on', channel: c.index }));
    if (reportResult(on)) {
      await new Promise((r) => setTimeout(r, 600));
      await dispatch(toggleRelay({ serialNumber: device.serialNumber, action: 'off', channel: c.index }));
    }
    setBusyIndex(null);
  };

  const setAll = async (action) => {
    const targets = channels.filter((c) => c.buttonType !== 'push' && c.state !== action);
    if (!targets.length) return;
    setBusyIndex('all');
    const results = await Promise.all(targets.map((c) => dispatch(toggleRelay({ serialNumber: device.serialNumber, action, channel: c.legacy ? undefined : c.index }))));
    setBusyIndex(null);
    const failed = results.filter((r) => r.meta.requestStatus !== 'fulfilled');
    if (failed.length) reportResult(failed[0]);
  };

  const customMinutes = parseInt(customText, 10);
  const duration = customText ? customMinutes : minutes;
  const durationValid = Number.isFinite(duration) && duration >= 1 && duration <= MAX_TIMER_MINUTES;
  const timerTargetChannel = channels.find((c) => c.index === Number(timerChannel)) ?? channels[0];

  const startTimer = async () => {
    if (!durationValid || timerBusy) return;
    setTimerBusy(true);
    const result = await dispatch(setRelayTimer({ serialNumber: device.serialNumber, channel: timerTargetChannel.index, target, duration: duration * 60 }));
    setTimerBusy(false);
    if (reportResult(result, `${label(timerTargetChannel)} ${duration} dk sonra ${target === 'on' ? 'açılacak' : 'kapanacak'}.`)) {
      setCustomText('');
      setNow(Date.now());
    }
  };

  const cancelTimer = async (index) => {
    setCancelling(index);
    const result = await dispatch(cancelRelayTimer({ serialNumber: device.serialNumber, channel: index }));
    setCancelling(null);
    reportResult(result, 'Zamanlayıcı iptal edildi.');
  };

  const openSettings = () => {
    setDrafts(Object.fromEntries(channels.map((c) => [c.index, { label: c.label ?? '', buttonType: c.buttonType || 'switch', detached: c.detached === true, inputType: inputTypeOf(c) }])));
    setSettingsOpen(true);
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    const nextChannels = (device.data?.relayChannels ?? []).map((c) => {
      const d = drafts[c.index];
      if (!d) return c;
      return { ...c, label: d.label.trim() || null, buttonType: d.buttonType, detached: d.detached, inputType: d.inputType };
    });
    const result = await dispatch(updateDevice({ id: device._id, data: { ...device.data, relayChannels: nextChannels } }));
    setSavingSettings(false);
    if (!reportResult(result)) return;
    const saved = result.payload?.data?.relayChannels ?? result.payload?.device?.data?.relayChannels;
    const lost = saved && nextChannels.some((c) => c.detached && !saved.find((s) => s.index === c.index)?.detached);
    if (lost) toast.error('Sunucu ayrık mod ayarını kaydetmedi. Sunucudaki controls/device.js ve models/discriminators/relay.js güncel olmalı.');
    else toast.success('Kanal ayarları kaydedildi');
    setSettingsOpen(false);
  };

  const setDraft = (index, patch) => setDrafts((prev) => ({ ...prev, [index]: { ...prev[index], ...patch } }));
  const onCount = channels.filter((c) => c.state === 'on').length;

  return (
    <>
      <Card
        title={`Kanallar · ${onCount}/${channels.length} açık`}
        icon={Power}
        right={(
          <div className="flex gap-2">
            {channels.length > 1 && (
              <>
                <Btn onClick={() => setAll('on')} disabled={offline} busy={busyIndex === 'all'}>Hepsini aç</Btn>
                <Btn onClick={() => setAll('off')} disabled={offline}>Hepsini kapat</Btn>
              </>
            )}
            {!channels[0]?.legacy && <Btn onClick={openSettings}><Settings size={15} /> Ayarlar</Btn>}
          </div>
        )}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {channels.map((c) => {
            const on = c.state === 'on';
            const isPush = c.buttonType === 'push';
            const timer = activeTimers.find((t) => t.channel.index === c.index);
            const inputText = describeInput(c);
            return (
              <div key={c.index} className={`rounded-2xl border p-4 flex items-center gap-4 transition-all ${on ? 'border-blue-300 bg-blue-50 dark:border-blue-500/40 dark:bg-blue-500/10' : 'border-gray-200 bg-gray-50 dark:border-slate-800 dark:bg-slate-800/40'}`}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${on ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500 dark:bg-slate-800 dark:text-slate-500'}`}>
                  {isPush ? <Hand size={20} /> : <Zap size={20} />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-900 dark:text-white truncate">{label(c)}</p>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    {isPush ? 'Basmalı' : on ? 'Açık' : 'Kapalı'}
                    {timer && <span className="ml-1 font-bold text-amber-600 dark:text-amber-400">· {formatRemaining(timer.endsAt - now)} sonra {timer.target === 'on' ? 'açılacak' : 'kapanacak'}</span>}
                  </p>
                  {inputText && <p className="text-xs text-violet-600 dark:text-violet-400 mt-0.5 flex items-center gap-1"><Unplug size={11} /> Ayrık · {inputText}</p>}
                </div>
                {isPush ? (
                  <Btn onClick={() => push(c)} disabled={offline} busy={busyIndex === c.index} variant="primary">Bas</Btn>
                ) : (
                  <button type="button" onClick={() => toggle(c)} disabled={offline || busyIndex === c.index} className={`relative w-14 h-8 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-blue-600' : 'bg-gray-300 dark:bg-slate-700'}`} aria-label={on ? 'Kapat' : 'Aç'}>
                    <span className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow flex items-center justify-center transition-transform ${on ? 'translate-x-6' : ''}`}>
                      {busyIndex === c.index && <Loader2 size={12} className="animate-spin text-gray-500" />}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {device.data?.power != null && <p className="text-sm text-gray-500 dark:text-slate-400 mt-4">Anlık güç: <b className="text-gray-900 dark:text-white">{device.data.power} W</b></p>}
      </Card>

      {/* Zamanlayıcı */}
      {!channels[0]?.legacy && (
        <Card title="Geri sayım" icon={Timer}>
          {activeTimers.length > 0 && (
            <div className="space-y-2 mb-5">
              {activeTimers.map((t) => (
                <div key={t.channel.index} className="flex items-center gap-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-4 py-3">
                  <Clock size={18} className="text-amber-600 dark:text-amber-400" />
                  <span className="flex-1 text-sm text-gray-800 dark:text-slate-200"><b>{label(t.channel)}</b> {t.target === 'on' ? 'açılacak' : 'kapanacak'}</span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-300">{formatRemaining(t.endsAt - now)}</span>
                  <Btn onClick={() => cancelTimer(t.channel.index)} busy={cancelling === t.channel.index}>İptal</Btn>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {channels.length > 1 && (
              <label className="block">
                <span className="text-xs font-bold text-gray-500 dark:text-slate-400">Kanal</span>
                <select value={timerChannel} onChange={(e) => setTimerChannel(Number(e.target.value))} className="mt-1.5 w-full p-3 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-900 dark:text-white text-sm">
                  {channels.map((c) => <option key={c.index} value={c.index}>{label(c)}</option>)}
                </select>
              </label>
            )}
            <div>
              <span className="text-xs font-bold text-gray-500 dark:text-slate-400">Süre dolunca</span>
              <div className="mt-1.5 flex gap-2">
                {[['on', 'Aç'], ['off', 'Kapat']].map(([id, text]) => (
                  <button key={id} type="button" onClick={() => setTarget(id)} className={`flex-1 py-3 rounded-xl text-sm font-bold border transition-all ${target === id ? (id === 'on' ? 'bg-emerald-50 border-emerald-500 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-red-50 border-red-500 text-red-700 dark:bg-red-500/10 dark:text-red-400') : 'border-gray-200 text-gray-600 dark:border-slate-700 dark:text-slate-400'}`}>{text}</button>
                ))}
              </div>
            </div>
            <div className={channels.length > 1 ? '' : 'md:col-span-2'}>
              <span className="text-xs font-bold text-gray-500 dark:text-slate-400">Süre (dakika)</span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {TIMER_PRESETS.map((m) => (
                  <button key={m} type="button" onClick={() => { setMinutes(m); setCustomText(''); }} className={`px-3 py-2.5 rounded-xl text-sm font-bold border ${!customText && minutes === m ? 'bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' : 'border-gray-200 text-gray-600 dark:border-slate-700 dark:text-slate-400'}`}>{m < 60 ? `${m} dk` : `${m / 60} sa`}</button>
                ))}
                <input value={customText} onChange={(e) => setCustomText(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="Özel" className="w-20 px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-900 dark:text-white text-sm" />
              </div>
            </div>
          </div>
          {customText && !durationValid && <p className="text-xs text-red-600 dark:text-red-400 mt-2">Süre 1 dakika ile 24 saat arasında olmalı.</p>}
          <Btn variant="primary" className="mt-5" onClick={startTimer} disabled={!durationValid || offline} busy={timerBusy}><Timer size={15} /> Başlat</Btn>
          {offline && <p className="text-xs text-gray-500 dark:text-slate-400 mt-2">Cihaz çevrimdışıyken geri sayım kurulamaz.</p>}
        </Card>
      )}

      {/* Kanal ayarları */}
      {settingsOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 dark:bg-black/70 backdrop-blur-md" onClick={() => setSettingsOpen(false)} />
          <div className="relative bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 w-full max-w-2xl rounded-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 flex items-center justify-between border-b border-gray-200 dark:border-slate-800">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">Kanal ayarları</h3>
              <div className="flex gap-2">
                <Btn variant="primary" onClick={saveSettings} busy={savingSettings}><Check size={15} /> Kaydet</Btn>
                <button type="button" onClick={() => setSettingsOpen(false)} className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-800"><X size={20} /></button>
              </div>
            </div>
            <div className="overflow-y-auto p-6 space-y-4">
              {channels.map((c) => {
                const d = drafts[c.index] ?? {};
                return (
                  <div key={c.index} className="rounded-2xl bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700/60 p-4 space-y-4">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-gray-500 dark:text-slate-400 w-16">Kanal {c.index + 1}</span>
                      <input value={d.label ?? ''} onChange={(e) => setDraft(c.index, { label: e.target.value.slice(0, 30) })} placeholder={`Kanal ${c.index + 1}`} className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 text-gray-900 dark:text-white text-sm" />
                    </div>
                    <div className="flex gap-2">
                      {[['switch', 'Anahtar (aç/kapat)', ToggleLeft], ['push', 'Basmalı (kapı, zil)', Hand]].map(([id, text, Icon]) => (
                        <button key={id} type="button" onClick={() => setDraft(c.index, { buttonType: id })} className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold border ${d.buttonType === id ? 'bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' : 'border-gray-200 text-gray-600 dark:border-slate-700 dark:text-slate-400'}`}><Icon size={14} /> {text}</button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">Ayrık mod</p>
                        <p className="text-xs text-gray-500 dark:text-slate-400">{d.detached ? 'Duvar anahtarı röleyi sürmez, sadece otomasyon tetikler.' : 'Anahtar röleyi doğrudan açıp kapatır.'}</p>
                      </div>
                      <Switch value={d.detached} onChange={(v) => setDraft(c.index, { detached: v })} color="bg-violet-500" />
                    </div>
                    {d.detached && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {INPUT_TYPES.map((opt) => (
                          <button key={opt.id} type="button" onClick={() => setDraft(c.index, { inputType: opt.id })} className={`text-left p-3 rounded-xl border ${d.inputType === opt.id ? 'border-violet-500 bg-violet-50 dark:bg-violet-500/10' : 'border-gray-200 dark:border-slate-700'}`}>
                            <p className={`text-sm font-bold ${d.inputType === opt.id ? 'text-violet-700 dark:text-violet-300' : 'text-gray-800 dark:text-slate-200'}`}>{opt.label}</p>
                            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{opt.desc}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// ───────────────────────── KOMBİ / TERMOSTAT ─────────────────────────

const MODES = [
  { id: 'off', label: 'Kapalı', icon: Snowflake, color: '#64748b' },
  { id: 'heat', label: 'Isıtma', icon: Flame, color: '#f97316' },
  { id: 'eco', label: 'Eko', icon: Leaf, color: '#10b981' },
];

const NumberStepper = ({ label, value, min, max, step, unit, onCommit, disabled }) => {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? value;
  const change = (delta) => {
    const next = Math.round(Math.min(max, Math.max(min, (Number(shown) || 0) + delta)) * 10) / 10;
    setDraft(next);
  };
  // Kullanıcı tıklamayı bırakınca bir kere gönder
  useEffect(() => {
    if (draft == null || draft === value) return undefined;
    const t = setTimeout(() => { onCommit(draft); setDraft(null); }, 700);
    return () => clearTimeout(t);
  }, [draft, value, onCommit]);
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-gray-700 dark:text-slate-300">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => change(-step)} disabled={disabled} className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 flex items-center justify-center disabled:opacity-50"><Minus size={16} /></button>
        <span className="w-20 text-center font-bold text-gray-900 dark:text-white">{shown ?? '—'}{unit}</span>
        <button type="button" onClick={() => change(step)} disabled={disabled} className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 flex items-center justify-center disabled:opacity-50"><Plus size={16} /></button>
      </div>
    </div>
  );
};

const BoilerPanel = ({ device, offline }) => {

  const dispatch = useDispatch();
  const d = device.data ?? {};
  const [busyMode, setBusyMode] = useState(null);

  const send = useCallback(async (patch) => {
    const result = await dispatch(setThermostat({ id: device._id, ...patch }));
    reportResult(result);
    dispatch(getMyDevices({ silent: true }));
  }, [dispatch, device._id]);

  const setMode = async (mode) => {
    setBusyMode(mode);
    await send({ mode });
    setBusyMode(null);
  };

  const current = d.temperature ?? d.currentTemp;
  const heating = d.heating === true || d.relayState === 'on';
  const sensors = (d.temperatureSensors ?? []).filter((s) => s.value != null || s.error);
  const target = d.mode === 'eco' ? d.ecoTemp : d.targetTemp;

  return (
    <>
      <Card title="Sıcaklık" icon={Thermometer}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Ortam" value={current != null ? `${Number(current).toFixed(1)}°` : '—'} sub={d.humidity != null ? `Nem %${Math.round(d.humidity)}` : null} />
          <Stat label="Hedef" value={target != null ? `${target}°` : '—'} sub={d.mode === 'eco' ? 'Eko modu' : null} />
          <Stat label="Kombi" value={heating ? 'Yanıyor' : 'Beklemede'} color={heating ? '#f97316' : undefined} />
          <Stat label="Bugün ısıtma" value={d.heatingTodayMinutes != null ? `${Math.floor(d.heatingTodayMinutes / 60)}sa ${d.heatingTodayMinutes % 60}dk` : '—'} />
        </div>
        {sensors.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-4">
            {sensors.map((s) => (
              <span key={s.index} className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${s.error ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400' : 'bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                {s.label || `Sensör ${s.index + 1}`}: {s.error ? 'hata' : `${Number(s.value).toFixed(1)}°`}
              </span>
            ))}
          </div>
        )}
      </Card>

      <Card title="Mod" icon={Flame}>
        <div className="grid grid-cols-3 gap-3">
          {MODES.map((m) => {
            const active = d.mode === m.id;
            const Icon = m.icon;
            return (
              <button key={m.id} type="button" onClick={() => !active && setMode(m.id)} disabled={offline || !!busyMode} className={`py-4 rounded-2xl border-2 flex flex-col items-center gap-2 font-bold text-sm transition-all disabled:opacity-60 ${active ? '' : 'border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-400'}`} style={active ? { borderColor: m.color, color: m.color, backgroundColor: `${m.color}14` } : undefined}>
                {busyMode === m.id ? <Loader2 size={22} className="animate-spin" /> : <Icon size={22} />}{m.label}
              </button>
            );
          })}
        </div>
        <div className="mt-5 divide-y divide-gray-100 dark:divide-slate-800">
          <NumberStepper label="Konfor sıcaklığı" value={d.targetTemp} min={5} max={30} step={0.5} unit="°" onCommit={(v) => send({ targetTemp: v })} disabled={offline} />
          <NumberStepper label="Eko sıcaklığı" value={d.ecoTemp} min={5} max={25} step={0.5} unit="°" onCommit={(v) => send({ ecoTemp: v })} disabled={offline} />
          <NumberStepper label="Histerezis" value={d.hysteresis} min={0.1} max={2} step={0.1} unit="°" onCommit={(v) => send({ hysteresis: v })} disabled={offline} />
          <NumberStepper label="Sensör düzeltmesi" value={d.tempOffset} min={-5} max={5} step={0.5} unit="°" onCommit={(v) => send({ tempOffset: v })} disabled={offline} />
        </div>
      </Card>
    </>
  );
};

// ───────────────────────── VANA ─────────────────────────

const ValvePanel = ({ device, offline }) => {

  const dispatch = useDispatch();
  const d = device.data ?? {};
  const [busy, setBusy] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const state = d.valveState ?? 'unknown'; // open | closed | opening | closing
  const moving = state === 'opening' || state === 'closing';
  const leak = d.leak?.active === true;

  const run = async (command, extra = {}) => {
    setBusy(command);
    const result = await dispatch(valveCommand({ id: device._id, command, ...extra }));
    setBusy(null);
    reportResult(result);
    dispatch(getMyDevices({ silent: true }));
  };

  const open = () => (leak ? setConfirmOpen(true) : run('open'));

  const stateText = { open: 'Açık', closed: 'Kapalı', opening: 'Açılıyor…', closing: 'Kapanıyor…' }[state] ?? 'Bilinmiyor';

  return (
    <>
      {leak && (
        <div className="rounded-3xl p-5 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 flex items-start gap-3">
          <AlertTriangle className="text-red-600 dark:text-red-400 flex-shrink-0" />
          <div>
            <p className="font-bold text-red-700 dark:text-red-300">Su kaçağı algılandı</p>
            <p className="text-sm text-red-700/80 dark:text-red-300/80">Vana güvenlik için kapatıldı. Kaçağı kontrol etmeden açma.</p>
          </div>
        </div>
      )}

      <Card title="Vana" icon={Droplets}>
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className={`w-32 h-32 rounded-full flex flex-col items-center justify-center border-8 ${state === 'open' ? 'border-sky-400 text-sky-600 dark:text-sky-400' : 'border-gray-300 dark:border-slate-700 text-gray-600 dark:text-slate-400'}`}>
            {moving ? <Loader2 className="animate-spin" /> : <Droplets size={30} />}
            <span className="font-black mt-1">{stateText}</span>
          </div>
          <div className="flex-1 w-full space-y-3">
            <div className="flex gap-3">
              <Btn className="flex-1 h-14" variant={state === 'open' ? 'primary' : 'soft'} onClick={open} disabled={offline || (state === 'open' && !moving)} busy={busy === 'open'}><ChevronUp size={18} /> Aç</Btn>
              <Btn className="flex-1 h-14" variant="soft" onClick={() => run('close')} disabled={offline || (state === 'closed' && !moving)} busy={busy === 'close'}><ChevronDown size={18} /> Kapat</Btn>
            </div>
            {d.lastAction?.type && <p className="text-xs text-gray-500 dark:text-slate-400">Son işlem: {d.lastAction.type}{d.lastAction.at ? ` · ${timeAgo(d.lastAction.at)}` : ''}</p>}
            {d.fault && <p className="text-xs text-red-600 dark:text-red-400">Arıza: {String(d.fault)}</p>}
          </div>
        </div>

        {(d.hasFlowMeter || d.flowRate != null || d.todayLiters != null) && (
          <div className="grid grid-cols-2 gap-3 mt-6">
            <Stat label="Anlık akış" value={d.flowRate != null ? `${d.flowRate} L/dk` : '—'} />
            <Stat label="Bugün" value={d.todayLiters != null ? `${Math.round(d.todayLiters)} L` : '—'} />
          </div>
        )}

        <div className="flex items-center justify-between gap-3 mt-6 pt-4 border-t border-gray-100 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-white">Kaçakta otomatik kapat</p>
            <p className="text-xs text-gray-500 dark:text-slate-400">Bağlı su sensörü kaçak bildirince vana kapanır{d.linkedSensors?.length ? ` (${d.linkedSensors.length} sensör bağlı)` : ''}.</p>
          </div>
          <Switch value={d.autoCloseOnLeak !== false} onChange={async (v) => reportResult(await dispatch(updateDevice({ id: device._id, data: { ...d, autoCloseOnLeak: v } })))} />
        </div>
      </Card>

      {confirmOpen && (
        <ConfirmBox
          title="Kaçak varken vanayı aç?"
          text="Su kaçağı hâlâ aktif görünüyor. Kaçağı kontrol ettiysen vanayı açabilirsin."
          confirmText="Kontrol ettim, aç"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => { setConfirmOpen(false); run('open', { ackLeak: true }); }}
        />
      )}
    </>
  );
};

// ───────────────────────── PERDE ─────────────────────────

const CurtainPanel = ({ device, offline }) => {

  const dispatch = useDispatch();
  const d = device.data ?? {};
  const [busy, setBusy] = useState(null);

  // position: 0 = tamamen açık, 100 = tamamen kapalı (mobil ile aynı)
  const position = Math.max(0, Math.min(100, Number(d.position) || 0));
  const target = d.targetPosition;
  const moving = d.moving; // 'opening' | 'closing' | false
  const calibrated = d.calibrated !== false;

  const move = async (command, pos) => {
    setBusy(command === 'position' ? `p${pos}` : command);
    const result = await dispatch(curtainCommand({ id: device._id, command, ...(pos != null ? { position: pos } : {}) }));
    setBusy(null);
    reportResult(result);
    dispatch(getMyDevices({ silent: true }));
  };

  const openPct = 100 - position;

  return (
    <Card title="Perde" icon={Blinds}>
      {!calibrated && (
        <div className="mb-5 rounded-2xl p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-sm text-amber-800 dark:text-amber-300">
          Perde henüz kalibre edilmedi. Kalibrasyonu mobil uygulamadaki perde ekranından yap; o zamana kadar yalnızca "Dur" çalışır.
        </div>
      )}
      <div className="flex flex-col md:flex-row gap-8 items-center">
        {/* Görsel */}
        <div className="relative w-44 h-56 rounded-2xl border-4 border-gray-300 dark:border-slate-700 bg-sky-100 dark:bg-sky-900/30 overflow-hidden">
          <div className="absolute inset-x-0 top-0 bg-violet-400/80 dark:bg-violet-500/60 transition-all duration-700" style={{ height: `${position}%` }}>
            <div className="h-full w-full" style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,.25) 0 2px, transparent 2px 14px)' }} />
          </div>
          {target != null && moving && <div className="absolute inset-x-0 border-t-2 border-dashed border-violet-700" style={{ top: `${target}%` }} />}
          <span className="absolute bottom-2 inset-x-0 text-center text-sm font-black text-gray-800 dark:text-white">%{openPct} açık</span>
        </div>

        <div className="flex-1 w-full space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Btn className="h-14" onClick={() => move('open')} disabled={offline || !calibrated || (position === 0 && !moving)} busy={busy === 'open'} variant={moving === 'opening' ? 'primary' : 'soft'}><ChevronUp size={18} /> Aç</Btn>
            <Btn className="h-14" onClick={() => move('stop')} disabled={offline} busy={busy === 'stop'}><Pause size={18} /> Dur</Btn>
            <Btn className="h-14" onClick={() => move('close')} disabled={offline || !calibrated || (position === 100 && !moving)} busy={busy === 'close'} variant={moving === 'closing' ? 'primary' : 'soft'}><ChevronDown size={18} /> Kapat</Btn>
          </div>
          <div>
            <p className="text-xs font-bold text-gray-500 dark:text-slate-400 mb-2">Açıklık</p>
            <div className="grid grid-cols-5 gap-2">
              {[0, 25, 50, 75, 100].map((o) => {
                const active = openPct === o && !moving;
                return (
                  <button key={o} type="button" onClick={() => move('position', 100 - o)} disabled={offline || !calibrated || active} className={`py-2.5 rounded-xl text-sm font-bold border disabled:opacity-60 ${active ? 'border-violet-400 bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300' : 'border-gray-200 text-gray-600 dark:border-slate-700 dark:text-slate-400'}`}>
                    {busy === `p${100 - o}` ? <Loader2 size={14} className="animate-spin mx-auto" /> : `%${o}`}
                  </button>
                );
              })}
            </div>
          </div>
          {moving && <p className="text-sm text-violet-600 dark:text-violet-400 font-semibold">{moving === 'opening' ? 'Açılıyor…' : 'Kapanıyor…'}</p>}
          {d.lastMovedAt && <p className="text-xs text-gray-500 dark:text-slate-400">Son hareket: {timeAgo(d.lastMovedAt)}</p>}
          {d.fault && <p className="text-xs text-red-600 dark:text-red-400">Arıza: {String(d.fault)}</p>}
        </div>
      </div>
    </Card>
  );
};

// ───────────────────────── SENSÖRLER (GAZ / SU) ─────────────────────────

const AlarmSensorPanel = ({ device, kind }) => {

  const dispatch = useDispatch();
  const d = device.data ?? {};
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isGas = kind === 'gas';
  const detected = isGas ? d.gas === true : d.water === true;
  const level = isGas ? (d.gasLevel ?? d.ppm) : null;
  const Icon = isGas ? Flame : Droplets;
  const name = isGas ? (d.gasType ? `${d.gasType} gazı` : 'Gaz') : 'Su';

  const acknowledge = async () => {
    setConfirmOpen(false);
    setBusy(true);
    const result = await dispatch(isGas ? acknowledgeGasAlarm(device._id) : acknowledgeWaterAlarm(device._id));
    setBusy(false);
    reportResult(result, 'Onay komutu cihaza iletildi. Cihaz birkaç saniye içinde normale dönecek.');
  };

  return (
    <>
      <Card>
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className={`w-28 h-28 rounded-3xl flex items-center justify-center ${detected ? 'bg-red-600 text-white animate-pulse' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'}`}>
            {detected ? <Icon size={44} /> : <ShieldCheck size={44} />}
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className={`text-2xl font-black ${detected ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-white'}`}>{detected ? `${name} tespit edildi!` : 'Her şey normal'}</p>
            <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
              {detected ? (isGas ? 'Ortamı havalandır, kıvılcım çıkaracak şeyleri kullanma. Kontrol ettikten sonra alarmı onayla.' : 'Kaçağın kaynağını kontrol et. Sorun giderilince alarmı onayla.') : `${isGas ? 'Gaz' : 'Su kaçağı'} algılanmadı.`}
            </p>
            {detected && (d.gasSource || d.waterSource) && <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Kaynak: {d.gasSource || d.waterSource}</p>}
            {detected && <Btn variant="danger" className="mt-4" onClick={() => setConfirmOpen(true)} busy={busy}><CheckCircle2 size={16} /> Alarmı onayla</Btn>}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {isGas && <Stat label="Seviye" value={level != null ? `${Math.round(level)} ppm` : '—'} color={detected ? '#ef4444' : undefined} />}
        <Stat label="Pil" value={d.battery != null ? `%${Math.round(d.battery)}` : '—'} color={d.battery != null && d.battery < 20 ? '#ef4444' : undefined} />
        <Stat label="Son alarm" value={timeAgo(d.lastAlertAt) ?? '—'} />
        <Stat label="Son onay" value={timeAgo(d.lastClearedAt) ?? '—'} />
      </div>

      {confirmOpen && (
        <ConfirmBox
          title="Alarm onaylansın mı?"
          text={`${isGas ? 'Gaz kaçağının' : 'Su kaçağının'} giderildiğinden emin ol. Onaylayınca cihaz normale döner.`}
          confirmText="Onayla"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={acknowledge}
        />
      )}
    </>
  );
};

// Diğer tipler: cihazın bildirdiği değerleri olduğu gibi göster
const GenericPanel = ({ device }) => {
  const SKIP = new Set(['status', 'signal', 'lastSeen', 'lastHeartbeat', 'ota']);
  const entries = Object.entries(device.data ?? {}).filter(([k, v]) => !SKIP.has(k) && v != null && typeof v !== 'object');
  return (
    <Card title="Cihaz verileri" icon={Gauge}>
      {entries.length === 0 ? <p className="text-sm text-gray-500 dark:text-slate-400">Cihaz henüz veri göndermedi.</p> : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {entries.map(([k, v]) => <Stat key={k} label={k} value={typeof v === 'boolean' ? (v ? 'Evet' : 'Hayır') : String(v)} />)}
        </div>
      )}
    </Card>
  );
};

// ───────────────────────── PENCERELER / YAZILIM ─────────────────────────

const ConfirmBox = ({ title, text, confirmText, onCancel, onConfirm, danger = true }) => (
  <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
    <div className="absolute inset-0 bg-black/40 dark:bg-black/70 backdrop-blur-sm" onClick={onCancel} />
    <div className="relative bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white">{title}</h3>
      <p className="text-sm text-gray-600 dark:text-slate-400 mt-2">{text}</p>
      <div className="flex gap-3 mt-6">
        <Btn className="flex-1" onClick={onCancel}>Vazgeç</Btn>
        <Btn className="flex-1" variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmText}</Btn>
      </div>
    </div>
  </div>
);

const FirmwareCard = ({ device }) => {

  const dispatch = useDispatch();
  const type = device.type;
  const latest = useSelector((s) => s.devices.latestFirmwareByType?.[type]);
  const ota = useSelector((s) => s.devices.otaBySerial?.[device.serialNumber]);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => { if (type) dispatch(getLatestFirmware({ type })); }, [dispatch, type]);

  const current = device.firmwareVersion || device.version || null;
  const updateAvailable = !!(latest?.version && current && compareVersions(latest.version, current) > 0);
  const busy = ota?.loading || ota?.status === 'downloading';

  // Güncelleme sürerken durumu takip et
  useEffect(() => {
    if (!busy) return undefined;
    const t = setInterval(() => dispatch(getMyDevices({ silent: true })), 5000);
    return () => clearInterval(t);
  }, [busy, dispatch]);

  const statusText = busy ? 'Güncelleniyor… cihaz yeniden başlayacak.'
    : ota?.status === 'success' ? 'Güncelleme tamamlandı.'
    : ota?.status === 'failed' ? (ota.error || 'Güncelleme başarısız oldu.')
    : latest?.loading ? 'Kontrol ediliyor…'
    : latest?.notFound ? 'Bu cihaz için yayınlanmış yazılım yok.'
    : updateAvailable ? `Yeni sürüm var: ${withV(latest.version)}`
    : 'Cihaz güncel.';

  return (
    <Card title="Yazılım" icon={Download}>
      <p className="text-sm text-gray-700 dark:text-slate-300">Mevcut sürüm: <b>{withV(current)}</b></p>
      <p className={`text-sm mt-1 ${ota?.status === 'failed' ? 'text-red-600 dark:text-red-400' : updateAvailable ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-gray-500 dark:text-slate-400'}`}>{statusText}</p>
      {latest?.releaseNotes && updateAvailable && <p className="text-xs text-gray-500 dark:text-slate-400 mt-2 whitespace-pre-line">{latest.releaseNotes}</p>}
      {updateAvailable && <Btn variant="primary" className="mt-4" onClick={() => setConfirmOpen(true)} busy={busy}><Download size={15} /> Güncelle</Btn>}
      {confirmOpen && (
        <ConfirmBox
          danger={false}
          title="Yazılım güncellensin mi?"
          text={`Cihaz ${withV(latest?.version)} sürümüne güncellenecek ve işlem sırasında yeniden başlayacak. Bu sırada kısa süre yanıt vermeyebilir.`}
          confirmText="Güncelle"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => { setConfirmOpen(false); dispatch(sendOtaUpdate({ serialNumber: device.serialNumber, firmwareUrl: latest.url })); }}
        />
      )}
    </Card>
  );
};

// ───────────────────────── SAYFA ─────────────────────────

const DeviceDetail = () => {

  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { devices = [], loading } = useSelector((s) => s.devices);
  const device = devices.find((d) => d._id === id);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    dispatch(getMyDevices()).finally(() => setLoaded(true));
    // Mobil gibi: durumu birkaç saniyede bir tazele
    const t = setInterval(() => dispatch(getMyDevices({ silent: true })), 5000);
    return () => clearInterval(t);
  }, [dispatch]);

  if (!device) {
    return (
      <div className="flex bg-gray-50 dark:bg-slate-950 min-h-screen">
        <Sidebar />
        <main className="flex-1 p-6 flex flex-col items-center justify-center text-center">
          {loading || !loaded ? <Loader2 className="animate-spin text-blue-500" /> : (
            <>
              <p className="text-lg font-bold text-gray-900 dark:text-white">Cihaz bulunamadı</p>
              <Link to="/user/devices" className="mt-3 text-blue-600 dark:text-blue-400 font-semibold">Cihazlara dön</Link>
            </>
          )}
        </main>
      </div>
    );
  }

  const meta = metaOf(device.type);
  const TypeIcon = meta.icon;
  const offline = device.data?.status === 'offline';
  const lastSeen = device.data?.lastSeen ?? device.data?.lastHeartbeat;
  const roomName = device.roomId?.name ?? null;

  const saveName = async () => {
    const trimmed = nameDraft.trim();
    if (!trimmed || trimmed === device.name) { setEditingName(false); return; }
    const result = await dispatch(updateDevice({ id: device._id, name: trimmed }));
    if (reportResult(result, 'Cihaz adı güncellendi')) setEditingName(false);
  };

  const remove = async () => {
    setConfirmDelete(false);
    const result = await dispatch(deleteDevice(device._id));
    if (reportResult(result, 'Cihaz silindi')) navigate('/user/devices');
  };

  const renderPanel = () => {
    switch (device.type) {
      case 'relay':
      case 'getaway': return <RelayPanel device={device} offline={offline} />;
      case 'boiler':
      case 'thermostat': return <BoilerPanel device={device} offline={offline} />;
      case 'valve': return <ValvePanel device={device} offline={offline} />;
      case 'curtain': return <CurtainPanel device={device} offline={offline} />;
      case 'gas_sensor': return <AlarmSensorPanel device={device} kind="gas" />;
      case 'water_sensor': return <AlarmSensorPanel device={device} kind="water" />;
      default: return <GenericPanel device={device} />;
    }
  };

  return (
    <div className="flex bg-gray-50 dark:bg-slate-950 min-h-screen">

      <Sidebar />

      <main className="flex-1 overflow-x-hidden pb-24 lg:pb-0">
        <div className="p-6 space-y-6 max-w-5xl mx-auto">

          <Link to="/user/devices" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-gray-900 dark:text-slate-400 dark:hover:text-white"><ArrowLeft size={16} /> Cihazlar</Link>

          {/* BAŞLIK */}
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${meta.color}1A`, color: meta.color }}>
              {device.image ? <img src={device.image} alt="" className="w-16 h-16 rounded-2xl object-cover" /> : <TypeIcon size={30} />}
            </div>
            <div className="flex-1 min-w-0">
              {editingName ? (
                <div className="flex items-center gap-2">
                  <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value.slice(0, 40))} onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditingName(false); }} autoFocus className="flex-1 px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-900 dark:text-white text-lg font-bold" />
                  <button type="button" onClick={saveName} className="p-2 rounded-xl bg-blue-600 text-white"><Check size={18} /></button>
                  <button type="button" onClick={() => setEditingName(false)} className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800"><X size={18} /></button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white truncate">{device.name}</h1>
                  <button type="button" onClick={() => { setNameDraft(device.name ?? ''); setEditingName(true); }} title="Adı değiştir" className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 dark:hover:text-white dark:hover:bg-slate-800"><Pencil size={15} /></button>
                </div>
              )}
              <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">{meta.label}{roomName ? ` · ${roomName}` : ''} · <span className="font-mono">{device.serialNumber}</span></p>
            </div>
            <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${offline ? 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-400' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'}`}>
                {offline ? <WifiOff size={13} /> : <Wifi size={13} />}{offline ? 'Çevrimdışı' : 'Çevrimiçi'}
              </span>
              {lastSeen && <span className="text-xs text-gray-500 dark:text-slate-500 flex items-center gap-1"><Clock size={12} /> {timeAgo(lastSeen)}</span>}
              {device.data?.signal != null && <span className="text-xs text-gray-500 dark:text-slate-500">Sinyal: {device.data.signal} dBm</span>}
              {device.data?.battery != null && !['gas_sensor', 'water_sensor'].includes(device.type) && <span className="text-xs text-gray-500 dark:text-slate-500 flex items-center gap-1"><Battery size={12} /> %{device.data.battery}</span>}
            </div>
          </div>

          {offline && (
            <div className="rounded-2xl p-4 bg-gray-100 dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-sm text-gray-600 dark:text-slate-400">
              Cihaz şu an çevrimdışı. Elektrik ve Wi-Fi bağlantısını kontrol et; komutlar cihaz bağlanınca çalışır.
            </div>
          )}

          {renderPanel()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FirmwareCard device={device} />
            <Card title="Cihazı kaldır" icon={Trash2}>
              <p className="text-sm text-gray-500 dark:text-slate-400">Cihaz hesabından ve bu evden kaldırılır. Tekrar kullanmak için yeniden eşleştirmen gerekir.</p>
              <Btn variant="danger" className="mt-4" onClick={() => setConfirmDelete(true)}><Trash2 size={15} /> Cihazı sil</Btn>
            </Card>
          </div>
        </div>
      </main>

      {confirmDelete && (
        <ConfirmBox title="Cihaz silinsin mi?" text={`"${device.name}" hesabından kaldırılacak. Bu işlem geri alınamaz.`} confirmText="Sil" onCancel={() => setConfirmDelete(false)} onConfirm={remove} />
      )}
    </div>
  );
};

export default DeviceDetail;
