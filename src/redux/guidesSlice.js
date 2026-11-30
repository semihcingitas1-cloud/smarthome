import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import axios from 'axios';

import { DEFAULT_GUIDES_CONTENT, GUIDE_SECTIONS } from '../data/guidesContent';

const BASE_URL = "https://ornekciceksitesi.com";

// Backend: routes/guide.js, controls/guide.js, models/guide.js (ayrıntı: GUIDES_API.md)
//   GET    /guides                         → herkese açık, sadece yayındaki içerik
//   GET    /admin/guides                   → editör+, taslaklar dahil
//   POST   /admin/guides/:section          → yeni kayıt   (section: catalogs | installs | videos)
//   PUT    /admin/guides/:section/:id      → güncelle (sadece gönderilen alanlar)
//   DELETE /admin/guides/:section/:id      → sil
//   POST   /admin/guides/catalogs/upload   → PDF yükle { file: dataURL, name } → { url, publicId }

const authConfig = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const errMsg = (error, fallback) => error?.response?.data?.message || fallback;

const pickSections = (data) => {

  const src = data?.data ?? data ?? {};
  return GUIDE_SECTIONS.reduce((acc, s) => ({ ...acc, [s]: Array.isArray(src[s]) ? src[s] : [] }), {});
};

const idOf = (item) => item?._id ?? item?.id;

export const fetchGuides = createAsyncThunk('guides/fetchPublic', async (_, { rejectWithValue }) => {

  try {
    const { data } = await axios.get(`${BASE_URL}/guides`, { timeout: 10000 });
    return pickSections(data);
  } catch (error) {
    return rejectWithValue(errMsg(error, 'Rehber içeriği alınamadı.'));
  }
});

export const fetchEditorGuides = createAsyncThunk('guides/fetchEditor', async (_, { rejectWithValue }) => {

  try {
    const { data } = await axios.get(`${BASE_URL}/admin/guides`, { ...authConfig(), timeout: 10000 });
    return pickSections(data);
  } catch (error) {
    return rejectWithValue(errMsg(error, 'Rehber içeriği sunucudan alınamadı.'));
  }
});

export const createGuideItem = createAsyncThunk('guides/create', async ({ section, item }, { rejectWithValue }) => {

  try {
    const { data } = await axios.post(`${BASE_URL}/admin/guides/${section}`, item, authConfig());
    return { section, item: data?.data ?? data };
  } catch (error) {
    return rejectWithValue(errMsg(error, 'Kayıt eklenemedi.'));
  }
});

export const updateGuideItem = createAsyncThunk('guides/update', async ({ section, id, item }, { rejectWithValue }) => {

  try {
    const { data } = await axios.put(`${BASE_URL}/admin/guides/${section}/${id}`, item, authConfig());
    return { section, id, item: data?.data ?? data };
  } catch (error) {
    return rejectWithValue(errMsg(error, 'Kayıt güncellenemedi.'));
  }
});

export const deleteGuideItem = createAsyncThunk('guides/delete', async ({ section, id }, { rejectWithValue }) => {

  try {
    await axios.delete(`${BASE_URL}/admin/guides/${section}/${id}`, authConfig());
    return { section, id };
  } catch (error) {
    return rejectWithValue(errMsg(error, 'Kayıt silinemedi.'));
  }
});

export const uploadCatalogFile = createAsyncThunk('guides/uploadCatalog', async (file, { rejectWithValue }) => {

  try {
    if (file.type !== 'application/pdf') return rejectWithValue('Sadece PDF dosyası yüklenebilir.');
    if (file.size > 20 * 1024 * 1024) return rejectWithValue('PDF en fazla 20 MB olabilir.');

    // Ürün görselleri gibi base64 olarak gönderilir
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

    const { data } = await axios.post(`${BASE_URL}/admin/guides/catalogs/upload`, { file: dataUrl, name: file.name }, { ...authConfig(), timeout: 120000 });
    return { url: data.url, publicId: data.publicId };
  } catch (error) {
    return rejectWithValue(errMsg(error, 'Dosya yüklenemedi.'));
  }
});

// Sunucudaki içerik boşken varsayılan içeriği sırayla gönderir
export const seedDefaultGuides = createAsyncThunk('guides/seed', async (_, { dispatch, rejectWithValue }) => {

  try {
    for (const section of GUIDE_SECTIONS) {
      for (const { _id, ...item } of DEFAULT_GUIDES_CONTENT[section]) {
        await dispatch(createGuideItem({ section, item })).unwrap();
      }
    }
    return true;
  } catch (error) {
    return rejectWithValue(typeof error === 'string' ? error : 'Varsayılan içerik yüklenemedi.');
  }
});

const initialState = {
  // Herkese açık sayfa: sunucuya ulaşılamazsa varsayılan içerik kullanılır (source: 'default')
  content: DEFAULT_GUIDES_CONTENT,
  source: 'default',
  loading: false,

  // Editör paneli
  editor: { catalogs: [], installs: [], videos: [] },
  editorLoaded: false,
  editorLoading: false,
  editorError: null,
  saving: false,
  saveError: null,
};

const guidesSlice = createSlice({

  name: 'guides',
  initialState,
  reducers: {
    clearGuidesError: (state) => {
      state.editorError = null;
      state.saveError = null;
    },
  },
  extraReducers: (builder) => {

    builder
      .addCase(fetchGuides.pending, (state) => { state.loading = true; })
      .addCase(fetchGuides.fulfilled, (state, action) => {
        state.loading = false;
        // Sunucuda henüz hiç içerik yoksa site boş kalmasın
        const empty = GUIDE_SECTIONS.every((k) => !action.payload[k].length);
        state.content = empty ? DEFAULT_GUIDES_CONTENT : action.payload;
        state.source = empty ? 'default' : 'api';
      })
      .addCase(fetchGuides.rejected, (state) => {
        state.loading = false;
        state.content = DEFAULT_GUIDES_CONTENT;
        state.source = 'default';
      })

      .addCase(fetchEditorGuides.pending, (state) => { state.editorLoading = true; state.editorError = null; })
      .addCase(fetchEditorGuides.fulfilled, (state, action) => {
        state.editorLoading = false;
        state.editorLoaded = true;
        state.editor = action.payload;
      })
      .addCase(fetchEditorGuides.rejected, (state, action) => {
        state.editorLoading = false;
        state.editorLoaded = false;
        state.editorError = action.payload;
      })

      .addCase(createGuideItem.fulfilled, (state, action) => {
        const { section, item } = action.payload;
        if (item && typeof item === 'object') state.editor[section].push(item);
      })
      .addCase(updateGuideItem.fulfilled, (state, action) => {
        const { section, id, item } = action.payload;
        state.editor[section] = state.editor[section].map((x) => (String(idOf(x)) === String(id) ? { ...x, ...item } : x));
      })
      .addCase(deleteGuideItem.fulfilled, (state, action) => {
        const { section, id } = action.payload;
        state.editor[section] = state.editor[section].filter((x) => String(idOf(x)) !== String(id));
      })

      // Kaydetme durumları (ekle / güncelle / sil / yükle)
      .addMatcher(
        (a) => /^guides\/(create|update|delete|uploadCatalog|seed)\/pending$/.test(a.type),
        (state) => { state.saving = true; state.saveError = null; }
      )
      .addMatcher(
        (a) => /^guides\/(create|update|delete|uploadCatalog|seed)\/fulfilled$/.test(a.type),
        (state) => { state.saving = false; }
      )
      .addMatcher(
        (a) => /^guides\/(create|update|delete|uploadCatalog|seed)\/rejected$/.test(a.type),
        (state, action) => { state.saving = false; state.saveError = action.payload ?? 'İşlem başarısız.'; }
      );
  },
});

export const { clearGuidesError } = guidesSlice.actions;
export default guidesSlice.reducer;
