import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';

import { getMySupportMessagesApi, sendMySupportMessageApi, apiMessage } from '../services/adminApi';

import { X, Send, Loader2, MessageCircle, Check, CheckCheck } from 'lucide-react';

// Kullanıcının destek ekibiyle yazıştığı pencere (admin tarafı: /admin/message)
const POLL_MS = 5000;

const formatTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '');

const SupportChat = ({ open, onClose }) => {

  const { isAuth } = useSelector((s) => s.user);

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setMessages(await getMySupportMessagesApi());
      setError(null);
    } catch (e) {
      setError(apiMessage(e, 'Mesajlar alınamadı.'));
    }
  }, []);

  useEffect(() => {
    if (!open || !isAuth) return undefined;
    setLoading(true);
    load().finally(() => setLoading(false));
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [open, isAuth, load]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length, open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    try {
      const saved = await sendMySupportMessageApi(t);
      setMessages((prev) => [...prev, saved]);
      setText('');
    } catch (e) {
      setError(apiMessage(e, 'Mesaj gönderilemedi.'));
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed z-[300] inset-x-3 bottom-3 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[380px] h-[70vh] max-h-[560px] flex flex-col bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden">

      <div className="flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white">
        <MessageCircle size={20} />
        <div className="flex-1">
          <p className="font-bold leading-tight">Canlı Destek</p>
          <p className="text-xs text-white/80">Ekibimiz genellikle birkaç dakika içinde yanıtlar.</p>
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15" aria-label="Kapat"><X size={18} /></button>
      </div>

      {!isAuth ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <p className="text-sm text-gray-600 dark:text-slate-400">Destek ekibine yazmak için giriş yapmalısın.</p>
          <Link to="/auth" onClick={onClose} className="mt-4 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold">Giriş yap</Link>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-gray-50 dark:bg-slate-950/50">
            {loading && messages.length === 0 && <div className="flex justify-center py-8"><Loader2 className="animate-spin text-blue-500" /></div>}
            {!loading && messages.length === 0 && (
              <div className="text-center text-sm text-gray-500 dark:text-slate-400 py-8 px-4">Merhaba! Sorunu yaz, destek ekibimiz buradan yanıtlasın.</div>
            )}
            {messages.map((m) => {
              const mine = m.from === 'user';
              return (
                <div key={m._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-sm ${mine ? 'bg-blue-600 text-white rounded-br-md' : 'bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 border border-gray-200 dark:border-slate-700 rounded-bl-md'}`}>
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                    <p className={`text-[10px] mt-1 flex items-center gap-1 justify-end ${mine ? 'text-white/70' : 'text-gray-400 dark:text-slate-500'}`}>
                      {formatTime(m.createdAt)}
                      {mine && (m.seen ? <CheckCheck size={12} /> : <Check size={12} />)}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {error && <p className="px-4 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10">{error}</p>}

          <div className="p-3 border-t border-gray-200 dark:border-slate-800 flex items-end gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 2000))}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              rows={1}
              placeholder="Mesajını yaz..."
              className="flex-1 resize-none max-h-28 px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-slate-800 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <button type="button" onClick={send} disabled={!text.trim() || sending} className="w-11 h-11 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center disabled:opacity-50">
              {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default SupportChat;
