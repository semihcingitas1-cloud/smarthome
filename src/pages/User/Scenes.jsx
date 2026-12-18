import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';

import { getMyDevices } from '../../redux/devicesSlice';
import { getScenesApi, createSceneApi, updateSceneApi, deleteSceneApi, runSceneApi, undoSceneApi, apiError } from '../../services/homeApi';
import { selectDevices, useHomeId } from './automationShared';

import Sidebar from '../../layout/Sidebar';

import { Sparkles, Film, Moon, Sun, Coffee, BedDouble, Tv, Lightbulb, BookOpen, Utensils, DoorOpen, PartyPopper, Power, Plus, RotateCcw, Pencil, Trash2, Check, X, Loader2, Play, Users, Lock, RefreshCw } from 'lucide-react';

// ───────────────────────── SABİTLER (mobil constants/sceneOptions.js ile aynı) ─────────────────────────

const SCENE_ICONS = {
  sparkles: Sparkles, film: Film, moon: Moon, sun: Sun, coffee: Coffee, bed: BedDouble, tv: Tv,
  lightbulb: Lightbulb, book: BookOpen, utensils: Utensils, door: DoorOpen, party: PartyPopper, power: Power,
};
// "power" yalnızca hazır "Hepsini kapat" sahnesi için
const PICKABLE_ICONS = Object.keys(SCENE_ICONS).filter((k) => k !== 'power');
const SCENE_COLORS = ['#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#f59e0b', '#10b981', '#14b8a6', '#6366f1'];
const iconFor = (name) => SCENE_ICONS[name] ?? Sparkles;

const getId = (v) => (v && typeof v === 'object' ? v._id : v);
const keyOf = (deviceId, channel) => `${deviceId}:${channel ?? 'x'}`;

const formatLeft = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const skippedText = (skipped) => skipped.map((s) => `• ${s.name}: ${s.reason}`).join('\n');

// ───────────────────────── DÜZENLEYİCİ ─────────────────────────

const Choice = ({ label, active, color, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-3 py-1.5 rounded-lg text-xs font-bold border-[1.5px] transition-all ${active ? '' : 'bg-white dark:bg-slate-900 border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'}`}
    style={active ? { backgroundColor: `${color}20`, borderColor: color, color } : undefined}
  >
    {label}
  </button>
);

const ChannelRow = ({ label, value, onChange }) => (
  <div className="flex items-center justify-between py-2 gap-2">
    <span className="flex-1 truncate text-sm text-gray-700 dark:text-slate-300">{label}</span>
    <div className="flex gap-1.5">
      <Choice label="—" color="#6b7280" active={!value} onClick={() => onChange(undefined)} />
      <Choice label="Aç" color="#10b981" active={value === 'on'} onClick={() => onChange('on')} />
      <Choice label="Kapat" color="#ef4444" active={value === 'off'} onClick={() => onChange('off')} />
    </div>
  </div>
);

const SceneEditor = ({ homeId, relays, existing, onClose, onSaved }) => {

  const isEdit = !!existing;

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? 'sparkles');
  const [color, setColor] = useState(existing?.color ?? SCENE_COLORS[0]);
  const [shared, setShared] = useState(existing?.shared ?? true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // "cihazId:kanal" → 'on' | 'off'
  const [selection, setSelection] = useState(() => Object.fromEntries(
    (existing?.items ?? []).map((i) => [keyOf(getId(i.deviceId), i.channel), i.command])
  ));

  const selectedCount = Object.keys(selection).length;
  const canSave = name.trim().length > 0 && selectedCount > 0 && !saving;

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setItem = (key, command) => setSelection((prev) => {
    const next = { ...prev };
    if (command) next[key] = command;
    else delete next[key];
    return next;
  });

  // Evin şu anki hali: durumu bilinen bütün kanallar
  const fillFromCurrent = () => {
    const next = {};
    relays.forEach((d) => (d.data?.relayChannels ?? []).forEach((ch) => {
      if (ch.state === 'on' || ch.state === 'off') next[keyOf(d._id, ch.index)] = ch.state;
    }));
    if (!Object.keys(next).length) {
      toast.error('Cihazların şu anki durumu bilinmiyor. Kanalları elle seçebilirsin.');
      return;
    }
    setSelection(next);
  };

  const save = async () => {
    if (!canSave) return;
    const items = Object.entries(selection).map(([key, command]) => {
      const [deviceId, ch] = key.split(':');
      return { deviceId, channel: ch === 'x' ? null : Number(ch), command };
    });
    const payload = { name: name.trim(), icon, color, shared, items };
    setSaving(true);
    try {
      if (isEdit) await updateSceneApi(homeId, existing._id, payload);
      else await createSceneApi(homeId, payload);
      toast.success(isEdit ? 'Sahne güncellendi' : 'Sahne oluşturuldu');
      onSaved();
    } catch (e) {
      toast.error(apiError(e, 'Kaydedilemedi. Tekrar dene.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await deleteSceneApi(homeId, existing._id);
      toast.success('Sahne silindi');
      onSaved();
    } catch (e) {
      toast.error(apiError(e, 'Silinemedi. Tekrar dene.'));
    }
  };

  const PreviewIcon = iconFor(icon);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 dark:bg-black/70 backdrop-blur-md" onClick={onClose} />

      <div className="relative bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 w-full max-w-2xl rounded-3xl max-h-[90vh] flex flex-col overflow-hidden">

        {/* Başlık */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-gray-200 dark:border-slate-800">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">{isEdit ? 'Sahneyi düzenle' : 'Yeni sahne'}</h3>
          <div className="flex items-center gap-2">
            <button type="button" onClick={save} disabled={!canSave} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed">
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Kaydet
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-800"><X size={20} /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-6">

          {/* Ad ve önizleme */}
          <div className="flex items-center gap-3 mt-5">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ backgroundColor: color }}>
              <PreviewIcon size={24} />
            </div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 40))}
              placeholder="Örn: Film gecesi"
              autoFocus={!isEdit}
              className="flex-1 px-4 py-3 rounded-2xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>

          <p className="text-xs font-bold text-gray-500 dark:text-slate-400 mb-2 mt-5">Simge</p>
          <div className="flex flex-wrap gap-2">
            {PICKABLE_ICONS.map((key) => {
              const Icon = SCENE_ICONS[key];
              const active = icon === key;
              return (
                <button key={key} type="button" onClick={() => setIcon(key)} className="w-11 h-11 rounded-xl flex items-center justify-center transition-all" style={{ backgroundColor: active ? color : `${color}14`, color: active ? '#fff' : color }}>
                  <Icon size={18} />
                </button>
              );
            })}
          </div>

          <p className="text-xs font-bold text-gray-500 dark:text-slate-400 mb-2 mt-5">Renk</p>
          <div className="flex flex-wrap gap-3">
            {SCENE_COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} className="w-9 h-9 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: c }} aria-label={c}>
                {color === c ? <Check size={16} strokeWidth={3} /> : null}
              </button>
            ))}
          </div>

          <label className="flex items-center justify-between mt-5 bg-gray-50 dark:bg-slate-800/60 rounded-2xl px-4 py-3 cursor-pointer">
            <span>
              <span className="block text-sm font-semibold text-gray-900 dark:text-white">Ailedeki herkes görsün</span>
              <span className="block text-xs text-gray-500 dark:text-slate-400 mt-0.5">Kapalıysa bu sahneyi yalnızca sen görürsün.</span>
            </span>
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="w-5 h-5 accent-blue-600" />
          </label>

          {/* Cihazlar */}
          <div className="flex items-center justify-between mt-6 mb-2">
            <p className="text-xs font-bold text-gray-500 dark:text-slate-400">Cihazlar · {selectedCount} kanal seçildi</p>
            <div className="flex gap-3">
              <button type="button" onClick={fillFromCurrent} className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">Şu anki durumu al</button>
              {selectedCount > 0 && <button type="button" onClick={() => setSelection({})} className="text-xs font-bold text-gray-500 dark:text-slate-400 hover:underline">Temizle</button>}
            </div>
          </div>
          <p className="text-xs text-gray-500 dark:text-slate-500 mb-3">Sahne çalışınca seçtiğin kanallar burada belirttiğin duruma geçer. "—" olan kanallara dokunulmaz.</p>

          {relays.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-slate-400">Bu evde röle bulunamadı.</p>
          ) : relays.map((d) => {
            const channels = d.data?.relayChannels ?? [];
            return (
              <div key={d._id} className="bg-gray-50 dark:bg-slate-800/60 rounded-2xl px-4 py-2 mb-3">
                <p className="font-bold text-gray-900 dark:text-white pt-1">{d.name}</p>
                {channels.length === 0 ? (
                  <ChannelRow label="Röle" value={selection[keyOf(d._id, null)]} onChange={(v) => setItem(keyOf(d._id, null), v)} />
                ) : channels.map((ch) => (
                  <ChannelRow key={ch.index} label={ch.label || `Kanal ${ch.index}`} value={selection[keyOf(d._id, ch.index)]} onChange={(v) => setItem(keyOf(d._id, ch.index), v)} />
                ))}
              </div>
            );
          })}

          {isEdit && (
            confirmDelete ? (
              <div className="mt-4 rounded-2xl p-4 border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-900/20">
                <p className="text-sm text-red-700 dark:text-red-300">"{existing.name}" silinsin mi? Bu sahneyi kullanan otomasyonlar varsa o adım çalışmaz.</p>
                <div className="flex gap-2 mt-3">
                  <button type="button" onClick={remove} className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold">Sil</button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="flex-1 py-2.5 rounded-xl bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-300 text-sm font-bold">Vazgeç</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="mt-4 w-full rounded-2xl py-3.5 flex items-center justify-center gap-2 border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm font-bold">
                <Trash2 size={16} /> Sahneyi sil
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
};

// ───────────────────────── SAYFA ─────────────────────────

const Scenes = () => {

  const dispatch = useDispatch();
  const devices = useSelector(selectDevices);
  const homeId = useHomeId(devices);

  const [scenes, setScenes] = useState([]);
  const [canCreate, setCanCreate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [runningId, setRunningId] = useState(null);
  const [undo, setUndo] = useState(null); // { runId, name, until }
  const [now, setNow] = useState(Date.now());
  const [editor, setEditor] = useState(null); // { scene } | { scene: null }

  useEffect(() => { dispatch(getMyDevices()); }, [dispatch]);

  const relays = useMemo(() => devices.filter((d) =>
    d.type === 'relay' && (!d.homeId || String(getId(d.homeId)) === String(homeId))
  ), [devices, homeId]);

  const load = useCallback(async () => {
    if (!homeId) { setLoading(false); return; }
    try {
      const data = await getScenesApi(homeId);
      setScenes(data.scenes ?? []);
      setCanCreate(!!data.canCreate);
      setLoadError(null);
    } catch (e) {
      setLoadError(apiError(e, 'Sahneler yüklenemedi.'));
    } finally {
      setLoading(false);
    }
  }, [homeId]);

  useEffect(() => { load(); }, [load]);

  // Geri alma süresi sayacı
  useEffect(() => {
    if (!undo) return undefined;
    const timer = setInterval(() => {
      if (Date.now() >= undo.until) setUndo(null);
      else setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [undo]);

  // Cihazlar yeni durumunu bildirdikten sonra "aktif" halkası güncellensin
  const refreshSoon = () => setTimeout(() => { load(); dispatch(getMyDevices()); }, 1500);

  const run = async (scene) => {
    setRunningId(scene._id);
    try {
      const result = await runSceneApi(homeId, scene._id);
      if (result.skipped?.length) toast(`${scene.name} kısmen çalıştı\n${skippedText(result.skipped)}`, { icon: '⚠️', duration: 6000, style: { whiteSpace: 'pre-line' } });
      else toast.success(`${scene.name} çalıştı`);
      setUndo(result.runId ? { runId: result.runId, name: scene.name, until: new Date(result.undoUntil).getTime() } : null);
      setNow(Date.now());
      refreshSoon();
    } catch (e) {
      toast.error(apiError(e, 'Sahne çalıştırılamadı. Tekrar dene.'));
    } finally {
      setRunningId(null);
    }
  };

  const undoLast = async () => {
    if (!undo) return;
    const { runId } = undo;
    setUndo(null);
    try {
      const result = await undoSceneApi(homeId, runId);
      if (result.skipped?.length) toast(`Kısmen geri alındı\n${skippedText(result.skipped)}`, { icon: '⚠️', duration: 6000, style: { whiteSpace: 'pre-line' } });
      else toast.success('Geri alındı');
      refreshSoon();
    } catch (e) {
      toast.error(apiError(e, 'Geri alınamadı. Tekrar dene.'));
    }
  };

  const edit = (scene) => {
    if (scene.builtIn) {
      toast('Evdeki bütün röleleri kapatan hazır sahne. Sonradan eklenen cihazları da kapsar; düzenlenemez.');
      return;
    }
    if (!scene.canEdit) {
      toast('Bu sahneyi yalnızca oluşturan kişi ya da ev yöneticileri düzenleyebilir.');
      return;
    }
    setEditor({ scene });
  };

  return (
    <div className="flex bg-gray-50 dark:bg-slate-950 min-h-screen">

      <Sidebar />

      <main className="flex-1 overflow-x-hidden pb-24 lg:pb-0">
        <div className="p-6 space-y-6 max-w-6xl mx-auto">

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">Sahneler</h2>
              <p className="text-gray-600 dark:text-slate-400">Tek dokunuşla birden çok cihazı istediğin duruma getir.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setLoading(true); load(); }} title="Yenile" className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800">
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              </button>
              {canCreate && (
                <button type="button" onClick={() => setEditor({ scene: null })} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-xl font-bold">
                  <Plus size={18} /> Yeni sahne
                </button>
              )}
            </div>
          </div>

          {!homeId ? (
            <p className="text-sm text-gray-500 dark:text-slate-400">Sahneler için hesabına bağlı bir ev olmalı.</p>
          ) : loading && !scenes.length ? (
            <div className="flex justify-center py-16"><Loader2 className="animate-spin text-blue-500" /></div>
          ) : loadError && !scenes.length ? (
            <button type="button" onClick={load} className="text-sm text-red-600 dark:text-red-400">{loadError} · Tekrar denemek için tıkla</button>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {scenes.map((scene) => {
                const Icon = iconFor(scene.icon);
                const running = runningId === scene._id;
                const itemCount = scene.items?.length ?? 0;
                return (
                  <div key={scene._id} className="group relative bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl p-5 transition-all hover:shadow-lg" style={{ borderColor: scene.active ? scene.color : undefined }}>
                    {!scene.builtIn && scene.canEdit && (
                      <button type="button" onClick={() => edit(scene)} title="Düzenle" className="absolute top-3 right-3 p-2 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 dark:hover:text-white dark:hover:bg-slate-800 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                        <Pencil size={15} />
                      </button>
                    )}
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-sm" style={{ backgroundColor: scene.color }}>
                      {running ? <Loader2 size={24} className="animate-spin" /> : <Icon size={24} />}
                    </div>
                    <p className={`mt-4 truncate ${scene.active ? 'font-bold text-gray-900 dark:text-white' : 'font-semibold text-gray-700 dark:text-slate-300'}`}>{scene.name}</p>
                    <p className="text-xs text-gray-500 dark:text-slate-500 mt-0.5 flex items-center gap-1.5">
                      {scene.builtIn ? 'Hazır sahne' : `${itemCount} kanal`}
                      {!scene.builtIn && (scene.shared === false ? <Lock size={11} /> : <Users size={11} />)}
                      {scene.active && <span className="font-bold" style={{ color: scene.color }}>· Aktif</span>}
                    </p>
                    <button type="button" onClick={() => run(scene)} disabled={running} className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-60" style={{ backgroundColor: `${scene.color}1A`, color: scene.color }}>
                      <Play size={14} /> Çalıştır
                    </button>
                  </div>
                );
              })}

              {canCreate && (
                <button type="button" onClick={() => setEditor({ scene: null })} className="rounded-3xl p-5 border-2 border-dashed border-gray-300 dark:border-slate-700 text-blue-600 dark:text-blue-400 flex flex-col items-center justify-center gap-2 min-h-[200px] hover:bg-white dark:hover:bg-slate-900 transition-all">
                  <Plus size={28} strokeWidth={2.5} />
                  <span className="text-sm font-bold">Sahne ekle</span>
                </button>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Geri al */}
      {undo && (
        <div className="fixed bottom-24 lg:bottom-8 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-4 px-5 py-3 rounded-2xl bg-gray-900 dark:bg-slate-800 text-white shadow-2xl">
          <span className="text-sm truncate max-w-[50vw]">{undo.name} çalıştı</span>
          <button type="button" onClick={undoLast} className="flex items-center gap-1.5 text-sm font-bold text-blue-300 hover:text-blue-200 whitespace-nowrap">
            <RotateCcw size={15} /> Geri al · {formatLeft(undo.until - now)}
          </button>
        </div>
      )}

      {editor && (
        <SceneEditor
          homeId={homeId}
          relays={relays}
          existing={editor.scene}
          onClose={() => setEditor(null)}
          onSaved={() => { setEditor(null); load(); }}
        />
      )}
    </div>
  );
};

export default Scenes;
