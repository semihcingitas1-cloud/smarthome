import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import axios from 'axios';

import {
  getMyTicketsApi, createMyTicketApi, getMyTicketApi, sendMyTicketMessageApi, apiMessage, isMissingEndpoint,
} from '../services/adminApi';

import { X, Send, Loader2, LifeBuoy, Plus, ChevronLeft, Inbox, Package, CheckCircle2 } from 'lucide-react';

// Kullanıcının destek talepleri (editör tarafı: /editor/support)
const BASE_URL = "https://ornekciceksitesi.com";
const THREAD_POLL_MS = 8000;

const STATUS_META = {
  open:     { label: 'Açık',          cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' },
  pending:  { label: 'Yanıtlandı',    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' },
  resolved: { label: 'Çözüldü',       cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' },
};

const fmt = (d) => {
  if (!d) return '';
  const date = new Date(d);
  const hm = date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString() ? hm : `${date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} ${hm}`;
};

const inputCls = 'w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-blue-500';

const Badge = ({ status }) => {
  const m = STATUS_META[status] ?? STATUS_META.open;
  return <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${m.cls}`}>{m.label}</span>;
};

const SupportTickets = ({ open, onClose, initialTicket = null }) => {

  const { isAuth } = useSelector((s) => s.user);

  const [view, setView] = useState('list'); // list | new | thread
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState(null);
  const [currentId, setCurrentId] = useState(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState({ subject: '', orderNumber: '', message: '' });
  const bottomRef = useRef(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMyTicketsApi();
      setTickets(data.tickets ?? []);
      setError('');
    } catch (e) {
      setError(isMissingEndpoint(e) ? 'Destek talepleri şu an kullanılamıyor. Canlı sohbetten yazabilirsiniz.' : apiMessage(e, 'Talepler alınamadı.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !isAuth) return;
    if (initialTicket) { setCurrentId(String(initialTicket)); setView('thread'); } else setView('list');
    loadList();
  }, [open, isAuth, initialTicket, loadList]);

  // Talep detayı + yeni yanıtları kontrol
  useEffect(() => {
    if (!open || !isAuth || view !== 'thread' || !currentId) return undefined;
    let alive = true;
    const fetchOne = () => getMyTicketApi(currentId)
      .then((t) => { if (alive) { setCurrent(t); setError(''); } })
      .catch((e) => { if (alive) setError(apiMessage(e, 'Talep açılamadı.')); });
    fetchOne();
    const t = setInterval(() => { if (!document.hidden) fetchOne(); }, THREAD_POLL_MS);
    return () => { alive = false; clearInterval(t); };
  }, [open, isAuth, view, currentId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [current?.messages?.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const startNew = async () => {
    setForm({ subject: '', orderNumber: '', message: '' });
    setError('');
    setView('new');
    if (orders.length) return;
    try {
      const token = localStorage.getItem('token');
      const { data } = await axios.get(`${BASE_URL}/orders/my-orders`, { params: { limit: 20 }, headers: token ? { Authorization: `Bearer ${token}` } : {} });
      setOrders((data.orders ?? []).map((o) => ({ no: o.orderNumber, date: o.createdAt })));
    } catch (_) { /* sipariş listesi olmadan da talep açılabilir */ }
  };

  const openTicket = (id) => {
    setCurrent(null);
    setCurrentId(id);
    setText('');
    setView('thread');
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, unread: false } : t)));
  };

  const create = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const t = await createMyTicketApi(form);
      setTickets((prev) => [t, ...prev]);
      setCurrent(t);
      setCurrentId(t.id);
      setView('thread');
    } catch (err) {
      setError(apiMessage(err, 'Talep oluşturulamadı.'));
    } finally {
      setSending(false);
    }
  };

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    try {
      const updated = await sendMyTicketMessageApi(currentId, t);
      setCurrent(updated);
      setText('');
      setTickets((prev) => prev.map((x) => (x.id === updated.id ? { ...x, status: updated.status, lastMessageAt: updated.lastMessageAt } : x)));
    } catch (e) {
      setError(apiMessage(e, 'Mesaj gönderilemedi.'));
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-6 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xl h-[80vh] max-h-[680px] flex flex-col bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden text-gray-900 dark:text-white">

        <div className="flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white">
          {view !== 'list' && isAuth ? (
            <button type="button" onClick={() => { setView('list'); setError(''); loadList(); }} className="p-1.5 rounded-lg hover:bg-white/15" aria-label="Geri"><ChevronLeft size={18} /></button>
          ) : <LifeBuoy size={20} />}
          <div className="flex-1 min-w-0">
            <p className="font-bold leading-tight truncate">
              {view === 'new' ? 'Yeni Destek Talebi' : view === 'thread' ? (current ? `${current.id} • ${current.subject}` : 'Talep') : 'Destek Taleplerim'}
            </p>
            <p className="text-xs text-white/80">Yanıt geldiğinde bildirim alırsınız.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15" aria-label="Kapat"><X size={18} /></button>
        </div>

        {!isAuth ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-sm text-gray-600 dark:text-slate-400">Destek talebi açmak için giriş yapmalısın.</p>
            <Link to="/auth" onClick={onClose} className="mt-4 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold">Giriş yap</Link>
          </div>
        ) : view === 'list' ? (
          <>
            <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-slate-800">
              {loading && !tickets.length && <div className="flex justify-center py-12"><Loader2 className="animate-spin text-blue-500" /></div>}
              {!loading && !tickets.length && !error && (
                <div className="flex flex-col items-center gap-3 py-14 px-6 text-center text-gray-500 dark:text-slate-400">
                  <Inbox size={36} className="stroke-[1.2]" />
                  <p className="text-sm">Henüz destek talebin yok. Sorununu yaz, ekibimiz yanıtlasın.</p>
                </div>
              )}
              {tickets.map((t) => (
                <button key={t.id} type="button" onClick={() => openTicket(t.id)} className="w-full text-left px-5 py-4 hover:bg-gray-50 dark:hover:bg-slate-800/50 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm truncate flex items-center gap-1.5">
                      {t.unread && <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />}
                      {t.subject}
                    </span>
                    <Badge status={t.status} />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
                    <span className="font-mono">{t.id}</span>
                    {t.order && <span className="flex items-center gap-1"><Package size={11} /> {t.order}</span>}
                    <span className="ml-auto">{fmt(t.lastMessageAt)}</span>
                  </div>
                  {t.lastText && <p className="text-xs text-gray-500 dark:text-slate-400 truncate">{t.lastFrom === 'editor' ? 'Destek: ' : ''}{t.lastText}</p>}
                </button>
              ))}
            </div>
            {error && <p className="px-5 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10">{error}</p>}
            <div className="p-4 border-t border-gray-200 dark:border-slate-800">
              <button type="button" onClick={startNew} className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-bold text-sm flex items-center justify-center gap-2">
                <Plus size={16} /> Yeni Talep Oluştur
              </button>
            </div>
          </>
        ) : view === 'new' ? (
          <form onSubmit={create} className="flex-1 overflow-y-auto p-5 space-y-4">
            <label className="block text-xs font-bold text-gray-500 dark:text-slate-400">Konu
              <input required minLength={3} maxLength={160} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Örn. Röle cihazı uygulamada görünmüyor" className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-xs font-bold text-gray-500 dark:text-slate-400">İlgili sipariş (isteğe bağlı)
              <select value={form.orderNumber} onChange={(e) => setForm({ ...form, orderNumber: e.target.value })} className={`${inputCls} mt-1`}>
                <option value="">Siparişle ilgili değil</option>
                {orders.map((o) => <option key={o.no} value={o.no}>{o.no} • {new Date(o.date).toLocaleDateString('tr-TR')}</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold text-gray-500 dark:text-slate-400">Açıklama
              <textarea required minLength={5} maxLength={4000} rows={7} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Sorunu, cihazın modelini ve ne zaman başladığını yazın..." className={`${inputCls} mt-1 resize-none`} />
            </label>
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <button type="submit" disabled={sending} className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Talebi Gönder
            </button>
          </form>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-gray-50 dark:bg-slate-950/50">
              {!current && <div className="flex justify-center py-10"><Loader2 className="animate-spin text-blue-500" /></div>}
              {current && (
                <div className="flex items-center justify-center gap-2 pb-2 text-xs text-gray-500 dark:text-slate-400">
                  <Badge status={current.status} />
                  {current.order && <span className="flex items-center gap-1"><Package size={11} /> {current.order}</span>}
                </div>
              )}
              {current?.messages.map((m) => {
                const mine = m.from === 'customer';
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-sm ${mine ? 'bg-blue-600 text-white rounded-br-md' : 'bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 border border-gray-200 dark:border-slate-700 rounded-bl-md'}`}>
                      {!mine && <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400 mb-0.5">Destek Ekibi</p>}
                      <p className="whitespace-pre-wrap break-words">{m.text}</p>
                      <p className={`text-[10px] mt-1 text-right ${mine ? 'text-white/70' : 'text-gray-400 dark:text-slate-500'}`}>{fmt(m.createdAt)}</p>
                    </div>
                  </div>
                );
              })}
              {current?.status === 'resolved' && (
                <p className="flex items-center justify-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 pt-2"><CheckCircle2 size={13} /> Bu talep çözüldü. Yazarsanız yeniden açılır.</p>
              )}
              <div ref={bottomRef} />
            </div>
            {error && <p className="px-4 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10">{error}</p>}
            <div className="p-3 border-t border-gray-200 dark:border-slate-800 flex items-end gap-2">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 4000))}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                rows={1}
                disabled={!current}
                placeholder="Yanıtını yaz..."
                className="flex-1 resize-none max-h-28 px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-slate-800 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              <button type="button" onClick={send} disabled={!text.trim() || sending || !current} className="w-11 h-11 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center disabled:opacity-50">
                {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SupportTickets;
