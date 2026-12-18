// 状态管理：单一状态对象 + 订阅通知 + localStorage 轻设置持久化
const LS = {
  activeSubjectId: 'fr_active_subject_id',
  llmConfig: 'fr_llm_config',
  llmUsage: 'fr_llm_usage'
};

export const DEFAULT_LLM_CONFIG = {
  enabled: false,
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  dailyLimit: 20,
  maxChars: 6000
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function readString(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function persistedLlmUsage() {
  const saved = readJson(LS.llmUsage, null);
  if (saved && saved.date === today()) return { date: today(), count: Number(saved.count) || 0 };
  return { date: today(), count: 0 };
}

let state = {
  initialized: false,
  loading: false,
  error: null,
  activeSubjectId: readString(LS.activeSubjectId, 'subj_calculus1'),
  route: { path: '/', params: {}, query: {} },
  llmConfig: { ...DEFAULT_LLM_CONFIG, ...readJson(LS.llmConfig, {}) },
  llmUsage: persistedLlmUsage(),
  ui: { toast: null, offline: typeof navigator !== 'undefined' && navigator.onLine === false }
};

const listeners = new Set();
let toastTimer = null;

function persist(next) {
  try {
    localStorage.setItem(LS.activeSubjectId, next.activeSubjectId);
    localStorage.setItem(LS.llmConfig, JSON.stringify(next.llmConfig));
    localStorage.setItem(LS.llmUsage, JSON.stringify(next.llmUsage));
  } catch {
    /* localStorage 不可用时忽略 */
  }
}

export const store = {
  getState() {
    return state;
  },

  setState(patch) {
    const next = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
    state = next;
    persist(next);
    listeners.forEach((listener) => listener(state));
  },

  /** 订阅；selector 变化时才触发（简化比较用 JSON 字符串） */
  subscribe(listener, selector) {
    let last = selector ? JSON.stringify(selector(state)) : null;
    const wrapped = (s) => {
      if (selector) {
        const cur = JSON.stringify(selector(s));
        if (cur === last) return;
        last = cur;
      }
      listener(s);
    };
    listeners.add(wrapped);
    return () => listeners.delete(wrapped);
  },

  showToast(message, type = 'info') {
    store.setState({ ui: { ...state.ui, toast: { id: Date.now(), type, message } } });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => store.clearToast(), 2600);
  },

  clearToast() {
    store.setState({ ui: { ...state.ui, toast: null } });
  },

  resetSettings() {
    try {
      localStorage.removeItem(LS.llmConfig);
      localStorage.removeItem(LS.llmUsage);
    } catch { /* ignore */ }
    state = {
      ...state,
      llmConfig: { ...DEFAULT_LLM_CONFIG },
      llmUsage: { date: today(), count: 0 }
    };
    persist(state);
    listeners.forEach((listener) => listener(state));
  },

  /** 记录一次成功调用后的使用量 */
  bumpLlmUsage() {
    const usage = state.llmUsage.date === today()
      ? { date: today(), count: state.llmUsage.count + 1 }
      : { date: today(), count: 1 };
    store.setState({ llmUsage: usage });
  }
};
