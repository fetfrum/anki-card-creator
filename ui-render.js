// Cache CSS on module load
let cachedCSS = '';
let cssLoadPromise = fetch(chrome.runtime.getURL('ui-render.css'))
  .then(r => r.text())
  .then(css => {
    cachedCSS = css;
    return css;
  })
  .catch(() => '');

// Helper: wait for CSS to load and inject into root
async function injectCSS(root) {
  await cssLoadPromise;
  const styleElem = document.createElement('style');
  styleElem.textContent = cachedCSS;
  root.prepend(styleElem);
}

const TRANSLATE_LANGUAGES = [
  { code: '', name: '— Select language —' },
  { code: 'uk', name: 'Ukrainian' },
  { code: 'be', name: 'Belarusian' },
  { code: 'kk', name: 'Kazakh' },
];

const MAX_TRANSLATION_LENGTH = 300;
const LENGTH_WARNING_MESSAGE = `✕ Text is too long. Reduce to ${MAX_TRANSLATION_LENGTH} characters`;

// Format translation into HTML (copy from content.js)
function formatTranslation(text) {
  if (!text) return '';
  
  const lines = text.split('\n').map(l => l.trim()).filter(l => l);
  const sections = [];
  let currentSection = null;
  let currentSubsection = null;
  
  for (const line of lines) {
    const sectionMatch = line.match(/^([IVX]+)\s+(.+)$/);
    if (sectionMatch) {
      if (currentSection) sections.push(currentSection);
      currentSection = { pos: sectionMatch[2], subsections: [] };
      currentSubsection = null;
      continue;
    }
    
    const subsectionMatch = line.match(/^\d+\)\s+(.+)$/);
    if (subsectionMatch && currentSection) {
      currentSubsection = { meaning: subsectionMatch[1], examples: [] };
      currentSection.subsections.push(currentSubsection);
      continue;
    }
    
    const hasChinese = /[\u4e00-\u9fff]/.test(line);
    if (hasChinese && currentSubsection) {
      let lastChineseIndex = -1;
      for (let i = line.length - 1; i >= 0; i--) {
        if (/[\u4e00-\u9fff]/.test(line[i])) {
          lastChineseIndex = i;
          break;
        }
      }
      
      if (lastChineseIndex !== -1) {
        let firstRussianAfterChinese = -1;
        for (let i = lastChineseIndex + 1; i < line.length; i++) {
          if (/[а-яёіїєґ]/i.test(line[i])) {
            firstRussianAfterChinese = i;
            break;
          }
        }
        
        let splitIndex;
        if (firstRussianAfterChinese !== -1) {
          splitIndex = firstRussianAfterChinese;
        } else {
          splitIndex = line.length;
        }
        
        const chinesePart = line.substring(0, lastChineseIndex + 1).trim();
        const translationPart = line.substring(splitIndex).trim();
        
        if (chinesePart && translationPart) {
          currentSubsection.examples.push({ chinese: chinesePart, translation: translationPart });
        }
      }
      continue;
    }
    
    if (currentSection && !currentSubsection && !hasChinese) {
      currentSection.subsections.push({ meaning: line, examples: [] });
    }
  }
  
  if (currentSection) sections.push(currentSection);
  
  if (sections.length === 0) return text;
  
  const formatChineseWithPinyin = (text) => {
    return text.replace(/(\([^)]+\))/g, '<span style="color: darkgray;">$1</span>');
  };
  
  const formatChineseInRussianText = (text) => {
    return text.replace(/([\u4e00-\u9fff]+)/g, '<span translate="no" style="color: navy;">$1</span>');
  };
  
  let html = '<ol>\n';
  for (const section of sections) {
    html += `  <li><span style="color: darkgreen; font-style: italic;">${section.pos}</span>\n`;
    if (section.subsections.length > 0) {
      html += '    <ul>\n';
      for (const sub of section.subsections) {
        const formattedMeaning = formatChineseInRussianText(sub.meaning);
        html += `      <li>${formattedMeaning}\n`;
        if (sub.examples.length > 0) {
          html += '        <ul>\n';
          for (const ex of sub.examples) {
            const formattedChinese = formatChineseWithPinyin(ex.chinese);
            const formattedTranslation = formatChineseInRussianText(ex.translation);
            html += `          <li><span translate="no" style="color: navy;">${formattedChinese}</span>&nbsp;⸺&nbsp;${formattedTranslation}</li>\n`;
          }
          html += '        </ul>\n';
        }
        html += '      </li>\n';
      }
      html += '    </ul>\n';
    }
    html += '  </li>\n';
  }
  html += '</ol>';
  
  return html;
}

// Simple common UI: displays data and provides Close/Save buttons
async function createCardUI(data, { onClose, onSend } = {}) {
  const root = document.createElement('div');

  root.innerHTML = `
    <div class="card-wrapper">
      <div class="card-header">
        <button class="close-btn" data-close title="Close">✕</button>
      </div>
      <div class="card-body">
        <div class="form-group">
          <label class="form-label">Chinese</label>
          <div class="form-field" data-field="chinese"></div>
        </div>
        <div class="form-group">
          <label class="form-label">Pinyin</label>
          <div class="form-field" data-field="pinyin"></div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="deck-select">Deck</label>
            <select id="deck-select" data-field="deck">
              <option value="">— Select deck —</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="model-select">Card Model</label>
            <select id="model-select" data-field="model">
              <option value="">— Select model —</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="audio-input">Audio</label>
          <div class="audio-group">
            <div class="audio-input-wrapper">
              <input type="text" id="audio-input" class="form-input" data-audio-input placeholder="Audio file URL">
            </div>
            <button class="play-btn" data-play-btn title="Play">▶</button>
          </div>
          <div class="clear-audio" data-clear-audio>Clear</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="translation-textarea">Translation</label>
          <div id="translation-editor" class="form-textarea" data-translation-editor contenteditable="true"></div>
        </div>
        <div class="form-group">
          <label class="form-label">Translate Value</label>
          <div class="translate-controls">
            <select data-translate-lang>
              ${TRANSLATE_LANGUAGES.map(l => `<option value="${l.code}">${l.name}</option>`).join('')}
            </select>
            <label class="translate-auto">
              <input type="checkbox" data-translate-auto>
              <span>Auto-translate</span>
            </label>
          </div>
          <button class="translate-btn" data-translate-btn title="Translate">Translate</button>
        </div>
        <div class="status" data-status></div>
      </div>
      <div class="card-footer">
        <button data-close>Close</button>
        <button class="primary" data-send>Save</button>
      </div>
    </div>
  `;

  let audioElement = null;
  let translateLangSelect = null;
  let translateAutoCheckbox = null;
  let originalTranslation = null; // Store original translation text
  let translatedText = null; // Store translated text
  let isShowingTranslation = false; // Track current state
  let rawTranslationText = null; // Store raw translation for sending to translator
  let lastNonLengthStatus = null; // Remember last non-length status to restore after warning

  const setData = (d) => {
    root.querySelector('[data-field="chinese"]').textContent = d.chinese || '';
    root.querySelector('[data-field="pinyin"]').textContent = d.pinyin || '';

    const audioInput = root.querySelector('[data-audio-input]');
    const playBtn = root.querySelector('[data-play-btn]');
    const clearAudio = root.querySelector('[data-clear-audio]');
    const translationEditor = root.querySelector('[data-translation-editor]');
    translateLangSelect = root.querySelector('[data-translate-lang]');
    translateAutoCheckbox = root.querySelector('[data-translate-auto]');

    audioInput.value = d.audio || '';
    translationEditor.innerHTML = d.translation || '';
    
    // Store raw translation for translator
    if (d.rawTranslation) {
      rawTranslationText = d.rawTranslation;
    }

    // Listen for changes in translation editor
    translationEditor.addEventListener('input', updateTranslationLengthStatus);
    translationEditor.addEventListener('paste', () => {
      setTimeout(updateTranslationLengthStatus, 0);
    });

    // Initial check
    updateTranslationLengthStatus();

    chrome.storage.sync.get(['translateLang', 'translateAuto'], (stored) => {
      const lang = stored.translateLang || '';
      const auto = !!stored.translateAuto;
      const translateBtn = root.querySelector('[data-translate-btn]');
      translateLangSelect.value = lang;
      translateAutoCheckbox.checked = auto && !!lang;
      translateAutoCheckbox.disabled = !lang;
      translateBtn.disabled = !lang;

      // Auto-translate new cards if auto-translate is enabled
      if (auto && lang && rawTranslationText) {
        const text = rawTranslationText;
        const translationEditor = root.querySelector('[data-translation-editor]');
        
        setStatus('⏳ Translating...', '#2563eb');
        translateBtn.disabled = true;

        // Save original translation HTML before translating
        originalTranslation = translationEditor.innerHTML.trim();

        chrome.runtime.sendMessage(
          { type: 'translate', text, targetLang: lang },
          (response) => {
            try {
              const btn = root.querySelector('[data-translate-btn]');
              if (btn) btn.disabled = false;

              if (chrome.runtime.lastError) {
                setStatus('✕ Translation error: ' + chrome.runtime.lastError.message, '#b91c1c');
                return;
              }

              if (response && response.translatedText) {
                const ed = root.querySelector('[data-translation-editor]');
                if (ed) {
                  // Format translated text same way as original translation
                  translatedText = formatTranslation(response.translatedText);
                  ed.innerHTML = translatedText;
                  isShowingTranslation = true;
                  if (btn) {
                    btn.textContent = 'Show original';
                    btn.title = 'Show original';
                  }
                }
                setStatus('✓ Translated', '#16a34a');
                updateTranslationLengthStatus();
              } else if (response && response.error) {
                setStatus('✕ Translation error: ' + response.error, '#b91c1c');
              } else {
                setStatus('✕ Translation error: no response', '#b91c1c');
              }
            } catch (err) {
              setStatus('✕ Error: ' + err.message, '#b91c1c');
            }
          }
        );
      }
    });

    translateLangSelect.addEventListener('change', () => {
      try {
        const lang = translateLangSelect.value;
        const auto = translateAutoCheckbox.checked;
        const translateBtn = root.querySelector('[data-translate-btn]');
        translateAutoCheckbox.disabled = !lang;
        translateBtn.disabled = !lang;
        if (!lang) {
          translateAutoCheckbox.checked = false;
        }
        chrome.storage.sync.set({ translateLang: lang, translateAuto: lang ? auto : false }, () => {
          if (chrome.runtime.lastError) {
            return;
          }
        });
      } catch (err) {
        return;
      }
    });

    translateAutoCheckbox.addEventListener('change', async () => {
      try {
        const lang = translateLangSelect.value;
        const auto = translateAutoCheckbox.checked && !!lang;
        translateAutoCheckbox.checked = auto;
        chrome.storage.sync.set({ translateLang: lang, translateAuto: auto }, () => {
          if (chrome.runtime.lastError) {
            return;
          }
        });

        // If auto-translate is enabled and translation not yet done, perform translation
        if (auto && !translatedText) {
          const text = rawTranslationText || translationEditor.innerText.trim();
          if (text && lang) {
            const translateBtn = root.querySelector('[data-translate-btn]');
            setStatus('⏳ Translating...', '#2563eb');
            translateBtn.disabled = true;

            // Save original translation HTML before translating
            originalTranslation = translationEditor.innerHTML.trim();

            chrome.runtime.sendMessage(
              { type: 'translate', text, targetLang: lang },
              (response) => {
                try {
                  const btn = root.querySelector('[data-translate-btn]');
                  if (btn) btn.disabled = false;

                  if (chrome.runtime.lastError) {
                    setStatus('✕ Translation error: ' + chrome.runtime.lastError.message, '#b91c1c');
                    return;
                  }

                  if (response && response.translatedText) {
                    // Format translated text same way as original translation
                    translatedText = formatTranslation(response.translatedText);
                    translationEditor.innerHTML = translatedText;
                    isShowingTranslation = true;
                    btn.textContent = 'Show original';
                    btn.title = 'Show original';
                    setStatus('✓ Translated', '#16a34a');
                    updateTranslationLengthStatus();
                  } else if (response && response.error) {
                    setStatus('✕ Translation error: ' + response.error, '#b91c1c');
                  } else {
                    setStatus('✕ Translation error: no response', '#b91c1c');
                  }
                } catch (err) {
                  setStatus('✕ Error: ' + err.message, '#b91c1c');
                }
              }
            );
          }
        }
      } catch (err) {
        return;
      }
    });

    const updatePlayButton = () => {
      const audioUrl = audioInput.value.trim();
      playBtn.disabled = !audioUrl;

      if (audioElement) {
        audioElement.pause();
        audioElement = null;
      }
      playBtn.textContent = '▶';
    };

    audioInput.addEventListener('input', updatePlayButton);

    clearAudio.onclick = () => {
      audioInput.value = '';
      updatePlayButton();
    };

    playBtn.onclick = (e) => {
      e.preventDefault();
      const audioUrl = audioInput.value.trim();

      if (!audioUrl) return;

      if (!audioElement || audioElement.src !== audioUrl) {
        if (audioElement) {
          audioElement.pause();
        }
        audioElement = new Audio(audioUrl);

        audioElement.onended = () => {
          playBtn.textContent = '▶';
        };

        audioElement.onerror = () => {
          playBtn.textContent = '▶';
          setStatus('✕ Failed to load audio', '#b91c1c');
        };
      }

      if (audioElement.paused) {
        audioElement.play().catch(() => {
          setStatus('✕ Playback error', '#b91c1c');
        });
        playBtn.textContent = '⏸';
      } else {
        audioElement.pause();
        playBtn.textContent = '▶';
      }
    };

    updatePlayButton();
  };

  const setStatus = (msg, color = '#2563eb', options = {}) => {
    const el = root.querySelector('[data-status]');
    if (!el) return;

    const { skipRemember } = options;

    if (!msg) {
      el.classList.remove('show');
      el.textContent = '';
      if (!skipRemember) {
        lastNonLengthStatus = null;
      }
      return;
    }

    if (!skipRemember) {
      lastNonLengthStatus = { msg, color };
    }

    el.textContent = msg;
    el.style.color = color;
    el.classList.add('show');
  };

  const updateTranslationLengthStatus = () => {
    const translationEditor = root.querySelector('[data-translation-editor]');
    if (!translationEditor) return;

    const textLength = translationEditor.innerText.trim().length;
    const sendBtn = root.querySelector('[data-send]');

    if (sendBtn) {
      const overLimit = textLength > MAX_TRANSLATION_LENGTH;
      sendBtn.disabled = overLimit;
      sendBtn.title = overLimit ? `✕ Text must not exceed ${MAX_TRANSLATION_LENGTH} characters` : '';
    }

    if (textLength > MAX_TRANSLATION_LENGTH) {
      setStatus(LENGTH_WARNING_MESSAGE, '#b91c1c', { skipRemember: true });
      return;
    }

    const statusEl = root.querySelector('[data-status]');
    if (statusEl && statusEl.textContent === LENGTH_WARNING_MESSAGE) {
      if (lastNonLengthStatus) {
        setStatus(lastNonLengthStatus.msg, lastNonLengthStatus.color, { skipRemember: true });
      } else {
        setStatus('', '#2563eb', { skipRemember: true });
      }
    }
  };

  const setBusy = (busy) => {
    const sendBtn = root.querySelector('[data-send]');
    const editor = root.querySelector('[data-translation-editor]');
    const textLength = editor ? editor.innerText.trim().length : 0;
    
    if (busy) {
      sendBtn.disabled = true;
    } else {
      // Re-enable only if text is within limit
      sendBtn.disabled = textLength > MAX_TRANSLATION_LENGTH;
      updateTranslationLengthStatus();
    }
    
    root.querySelectorAll('[data-close]').forEach(btn => btn.disabled = busy);
    root.querySelectorAll('select').forEach(s => s.disabled = busy);
    root.querySelector('[data-audio-input]').disabled = busy;
    if (editor) editor.contentEditable = busy ? 'false' : 'true';
    if (translateLangSelect) translateLangSelect.disabled = busy;
    if (translateAutoCheckbox) translateAutoCheckbox.disabled = busy || !translateLangSelect.value;
    const translateBtn = root.querySelector('[data-translate-btn]');
    if (translateBtn) translateBtn.disabled = busy || !translateLangSelect.value;
    const playBtn = root.querySelector('[data-play-btn]');
    if (busy) playBtn.disabled = true;
  };

  const loadDecksAndModels = async () => {
    try {
      chrome.runtime.sendMessage({ type: 'getDecksAndModels' }, async (resp) => {
        if (chrome.runtime.lastError) {
          return;
        }
        if (resp && resp.decks && resp.models) {
          populateSelect(root.querySelector('#deck-select'), resp.decks);
          populateSelect(root.querySelector('#model-select'), resp.models);
          await loadDefaultValues();
        }
      });
    } catch (err) {
      return;
    }
  };

  const loadDefaultValues = () => {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['defaultDeck', 'defaultModel'], (stored) => {
        const deckSelect = root.querySelector('#deck-select');
        const modelSelect = root.querySelector('#model-select');
        
        if (stored.defaultDeck) deckSelect.value = stored.defaultDeck;
        if (stored.defaultModel) modelSelect.value = stored.defaultModel;
        
        resolve();
      });
    });
  };

  const populateSelect = (selectEl, options) => {
    if (!options || options.length === 0) return;
    options.forEach(opt => {
      const el = document.createElement('option');
      el.value = opt;
      el.textContent = opt;
      selectEl.appendChild(el);
    });
  };

  const saveDefaultValues = (deck, model) => {
    chrome.storage.sync.set({ defaultDeck: deck, defaultModel: model });
  };

  const getFormData = () => {
    const deck = root.querySelector('#deck-select').value;
    const model = root.querySelector('#model-select').value;
    
    if (deck) saveDefaultValues(deck, model);
    
    return {
      deck,
      model,
      audio: root.querySelector('[data-audio-input]').value.trim() || null,
      translation: root.querySelector('[data-translation-editor]').innerHTML.trim(),
      translateLang: translateLangSelect.value,
      translateAuto: translateAutoCheckbox.checked && !!translateLangSelect.value
    };
  };

  setData(data);
  loadDecksAndModels();

  root.querySelectorAll('[data-close]').forEach(btn => {
    btn.onclick = () => {
      if (audioElement) {
        audioElement.pause();
        audioElement = null;
      }
      onClose && onClose();
    };
  });

  root.querySelector('[data-send]').onclick = () => {
    const formData = getFormData();
    onSend && onSend({ setBusy, setStatus, data: { ...data, ...formData } });
  };

  root.querySelector('[data-translate-btn]').onclick = async (e) => {
    e.preventDefault();
    try {
      const lang = translateLangSelect.value;
      if (!lang) {
        setStatus('⚠ Please select a language', '#f59e0b');
        return;
      }

      const editor = root.querySelector('[data-translation-editor]');
      const translateBtn = root.querySelector('[data-translate-btn]');

      // If showing translation, switch back to original
      if (isShowingTranslation && originalTranslation) {
        editor.innerHTML = originalTranslation;
        translateBtn.textContent = 'Translate';
        translateBtn.title = 'Translate';
        isShowingTranslation = false;
        setStatus('Original shown', '#2563eb');
        updateTranslationLengthStatus();
        return;
      }

      // If we have cached translation, show it
      if (translatedText && !isShowingTranslation) {
        editor.innerHTML = translatedText;
        translateBtn.textContent = 'Show original';
        translateBtn.title = 'Show original';
        isShowingTranslation = true;
        setStatus('✓ Translated', '#16a34a');
        updateTranslationLengthStatus();
        return;
      }

      // Otherwise, perform translation
      const text = rawTranslationText || editor.innerText.trim();
      if (!text) {
        setStatus('⚠ No text to translate', '#f59e0b');
        return;
      }

      setStatus('⏳ Translating...', '#2563eb');
      translateBtn.disabled = true;

      // Save original translation HTML before translating
      originalTranslation = editor.innerHTML.trim();

      chrome.runtime.sendMessage(
        { type: 'translate', text, targetLang: lang },
        (response) => {
          try {
            const btn = root.querySelector('[data-translate-btn]');
            if (btn) btn.disabled = false;
            
            if (chrome.runtime.lastError) {
              setStatus('✕ Translation error: ' + chrome.runtime.lastError.message, '#b91c1c');
              return;
            }
            
            if (response && response.translatedText) {
              const ed = root.querySelector('[data-translation-editor]');
              if (ed) {
                // Format translated text same way as original translation
                translatedText = formatTranslation(response.translatedText);
                ed.innerHTML = translatedText;
                isShowingTranslation = true;
                btn.textContent = 'Show original';
                btn.title = 'Show original';
              }
              setStatus('✓ Translated', '#16a34a');
              updateTranslationLengthStatus();
            } else if (response && response.error) {
              setStatus('✕ Translation error: ' + response.error, '#b91c1c');
            } else {
              setStatus('✕ Translation error: no response', '#b91c1c');
            }
          } catch (err) {
            setStatus('✕ Error: ' + err.message, '#b91c1c');
          }
        }
      );
    } catch (err) {
      const translateBtn = root.querySelector('[data-translate-btn]');
      if (translateBtn) translateBtn.disabled = false;
      setStatus('✕ Error', '#b91c1c');
    }
  };

  await injectCSS(root);
  return { root, setData, setStatus, setBusy };
}

async function createSuccessNotification({ onClose } = {}) {
  const root = document.createElement('div');
  
  root.innerHTML = `
    <div class="notification-wrapper notification-success">
      <button class="close-btn" data-close title="Close">✕</button>
      <div class="notification-icon">✓</div>
      <div class="notification-text">Anki card added</div>
    </div>
  `;
  
  root.querySelector('[data-close]').onclick = () => onClose && onClose();
  await injectCSS(root);
  
  return { root };
}

async function createDuplicateNotification({ onClose } = {}) {
  const root = document.createElement('div');
  
  root.innerHTML = `
    <div class="notification-wrapper notification-duplicate">
      <button class="close-btn" data-close title="Close">✕</button>
      <div class="notification-icon">⚠</div>
      <div class="notification-text">Unable to add duplicate card</div>
    </div>
  `;
  
  root.querySelector('[data-close]').onclick = () => onClose && onClose();
  await injectCSS(root);
  
  return { root };
}