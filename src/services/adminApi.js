import axios from 'axios';

// Admin paneli + destek sohbeti + site içeriği (sunucu: routes/adminPanel.js)
const BASE_URL = "https://ornekciceksitesi.com";

const request = async (method, path, { body, params } = {}) => {
  const token = localStorage.getItem('token');
  const { data } = await axios({
    method,
    url: `${BASE_URL}${path}`,
    data: body,
    params,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    timeout: 20000,
  });
  return data;
};

export const apiMessage = (e, fallback) => e?.response?.data?.message ?? fallback;
// 404: sunucuya yeni dosyalar henüz yüklenmemiş
export const isMissingEndpoint = (e) => e?.response?.status === 404 && /bulunamadı/i.test(e?.response?.data?.message ?? 'bulunamadı');

// ── Admin ──
export const getAdminDevicesApi = (params) => request('get', '/admin/devices', { params });
export const getAdminStatsApi = () => request('get', '/admin/stats');

// ── Destek (admin/editör) ──
export const getSupportConversationsApi = async () => (await request('get', '/admin/support/conversations')).conversations ?? [];
export const getSupportConversationApi = (userId) => request('get', `/admin/support/${userId}`);
export const replySupportApi = async (userId, text) => (await request('post', `/admin/support/${userId}`, { body: { text } })).message;
export const deleteSupportConversationApi = (userId) => request('delete', `/admin/support/${userId}`);

// ── Destek (kullanıcı) ──
export const getMySupportMessagesApi = async () => (await request('get', '/support/messages')).messages ?? [];
export const sendMySupportMessageApi = async (text) => (await request('post', '/support/messages', { body: { text } })).message;
export const getMySupportUnreadApi = async () => (await request('get', '/support/unread-count')).unread ?? 0;

// ── Paketler ──
export const getPublicPlansApi = async () => (await request('get', '/plans')).plans ?? [];
export const getAdminPlansApi = () => request('get', '/admin/plans');
export const createPlanApi = async (plan) => (await request('post', '/admin/plans', { body: plan })).plan;
export const updatePlanApi = async (id, plan) => (await request('put', `/admin/plans/${id}`, { body: plan })).plan;
export const deletePlanApi = (id) => request('delete', `/admin/plans/${id}`);

// ── Site içeriği ──
export const getSiteSettingsApi = async () => (await request('get', '/site-settings')).settings ?? {};
export const updateSiteSettingsApi = async (settings) => (await request('put', '/admin/site-settings', { body: settings })).settings;
