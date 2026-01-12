// Command to AnkiConnect (POST JSON-RPC)
async function callAnkiConnect(action, params = {}, opts = {}) {
  const { timeoutMs = 5000, retries = 2, retryDelayMs = 500 } = opts;
  const body = JSON.stringify({ action, version: 6, params });

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch('http://127.0.0.1:8765/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const result = await response.json();
      if (result.error) throw new Error(result.error);
      return result.result;
    } catch (err) {
      clearTimeout(timeoutId);
      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, retryDelayMs));
      } else {
        throw err;
      }
    }
  }
}

let currentData = null;

// Language code mapping for Google Translate
const GOOGLE_LANG_CODES = {
  'uk': 'uk', // Ukrainian
  'be': 'be', // Belarusian
  'kk': 'kk'  // Kazakh
};

// Translate text using Google Translate GTX API
async function translateWithGoogleTranslateGTX(text, targetLang) {
  if (!text || !targetLang) {
    throw new Error('Text and target language are required');
  }

  const langCode = GOOGLE_LANG_CODES[targetLang];
  if (!langCode) {
    throw new Error(`Unsupported language: ${targetLang}`);
  }

  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'auto',
    tl: langCode,
    dt: 't',
    q: text
  });

  const url = `https://translate.googleapis.com/translate_a/single?${params.toString()}`;
  
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  });

  if (!response.ok) {
    throw new Error(`Translation API error: ${response.status}`);
  }

  const data = await response.json();
  
  // Google Translate GTX returns array: [[[translated_text, original_text, ...], ...], ...]
  if (Array.isArray(data) && Array.isArray(data[0])) {
    const translations = data[0].map(item => item[0]).join('');
    return translations;
  }

  throw new Error('Invalid translation response format');
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === "addNote") {
    const note = message.note;

    (async () => {
      try {
        const result = await callAnkiConnect('addNote', { note });
        sendResponse({ success: true, result });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message && message.type === "getDecksAndModels") {
    (async () => {
      try {
        const decks = await callAnkiConnect('deckNames');
        const models = await callAnkiConnect('modelNames');
        sendResponse({ decks: decks || [], models: models || [] });
      } catch (err) {
        sendResponse({ decks: [], models: [] });
      }
    })();
    return true;
  }

  if (message && message.type === "translate") {
    const { text, targetLang } = message;
    (async () => {
      try {
        const translatedText = await translateWithGoogleTranslateGTX(text, targetLang);
        sendResponse({ translatedText });
      } catch (err) {
        sendResponse({ error: err.message });
      }
    })();
    return true;
  }

  // Any other message is data from content.js
  if (message) {
    currentData = message;
    sendResponse({ ok: true });
  }
});

// Create context menu item for selected text
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'createAnkiCard',
    title: 'Create Anki card',
    contexts: ['selection']
  });
});

// Open BKRS with word in active tab
chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'createAnkiCard' && info.selectionText) {
    const word = info.selectionText.trim();
    if (!word) return;
    const url = `https://bkrs.info/slovo.php?ch=${encodeURIComponent(word)}`;
    chrome.tabs.create({ url, active: true });
  }
});

// LibreTranslate handlers removed
