// Format translation into HTML
function formatTranslation(text) {
  if (!text) return '';
  
  const lines = text.split('\n').map(l => l.trim()).filter(l => l);
  const sections = [];
  let currentSection = null;
  let currentSubsection = null;
  
  for (const line of lines) {
    // Check for section (Roman numeral + part of speech)
    const sectionMatch = line.match(/^([IVX]+)\s+(.+)$/);
    if (sectionMatch) {
      if (currentSection) sections.push(currentSection);
      currentSection = { pos: sectionMatch[2], subsections: [] };
      currentSubsection = null;
      continue;
    }
    
    // Check for subsection (number + parenthesis)
    const subsectionMatch = line.match(/^\d+\)\s+(.+)$/);
    if (subsectionMatch && currentSection) {
      currentSubsection = { meaning: subsectionMatch[1], examples: [] };
      currentSection.subsections.push(currentSubsection);
      continue;
    }
    
    // Check for example (contains Chinese characters)
    const hasChinese = /[\u4e00-\u9fff]/.test(line);
    if (hasChinese && currentSubsection) {
      // Separate Chinese text and translation
      // Find last character and first Russian symbol after it
      let lastChineseIndex = -1;
      for (let i = line.length - 1; i >= 0; i--) {
        if (/[\u4e00-\u9fff]/.test(line[i])) {
          lastChineseIndex = i;
          break;
        }
      }
      
      if (lastChineseIndex !== -1) {
        // Look for first Russian symbol after last character
        let firstRussianAfterChinese = -1;
        for (let i = lastChineseIndex + 1; i < line.length; i++) {
          if (/[а-яё]/i.test(line[i])) {
            firstRussianAfterChinese = i;
            break;
          }
        }
        
        let splitIndex;
        if (firstRussianAfterChinese !== -1) {
          // Split by first Russian symbol at its position
          splitIndex = firstRussianAfterChinese;
        } else {
          // If no Russian text, take everything to the end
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
    
    // If text without subsection, add as section text
    if (currentSection && !currentSubsection && !hasChinese) {
      currentSection.subsections.push({ meaning: line, examples: [] });
    }
  }
  
  if (currentSection) sections.push(currentSection);
  
  // Generate HTML
  if (sections.length === 0) return text;
  
  // Function to process pinyin in parentheses
  const formatChineseWithPinyin = (text) => {
    return text.replace(/(\([^)]+\))/g, '<span style="color: darkgray;">$1</span>');
  };
  
  // Function to process Chinese characters in Russian text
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

function extractBKRS() {
  const chineseEl = document.querySelector('#ch');
  const pyEl = document.querySelector('.py');
  const ruEl = document.querySelector('.ru');
  const audioEl = document.querySelector('.py img.audioplay');

  if (!chineseEl || !pyEl || !ruEl) {
    throw new Error('Not a BKRS word page');
  }

  const chinese = chineseEl.innerText.trim();
  const pinyin = pyEl.childNodes[0].textContent.trim(); 
  const rawTranslation = ruEl.innerText.trim();
  const translation = formatTranslation(rawTranslation);
  const audio = audioEl
    ? 'https://bkrs.info/' + audioEl.dataset.path
    : null;

  return {
    chinese,
    pinyin,
    audio,
    translation,
    rawTranslation
  };
}

// Build Anki note
function buildNote(data, deck = 'Default', model = 'Basic') {
  const note = {
    deckName: deck,
    modelName: model,
    fields: {
      Front: data.chinese,
      Back: `${data.pinyin}<br>${data.translation}`
    },
    options: { allowDuplicate: false },
    tags: []
  };
  if (data.audio) {
    note.audio = [{
      url: data.audio,
      filename: `${data.chinese}.mp3`,
      fields: ["Back"]
    }];
  }
  return note;
}

// Get saved default deck/model
function getDefaults() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['defaultDeck', 'defaultModel'], (stored) => {
      resolve({
        deck: stored.defaultDeck || 'Default',
        model: stored.defaultModel || 'Basic'
      });
    });
  });
}

// Render overlay with card
async function renderOverlay(data) {
  const existing = document.getElementById('anki-overlay-host');
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = 'anki-overlay-host';
  Object.assign(host.style, { position: 'fixed', top: '16px', right: '16px', zIndex: 2147483647 });
  const shadow = host.attachShadow({ mode: 'open' });

  const ui = await createCardUI(data, {
    onClose: () => {
      const wrapper = shadow.querySelector('.card-wrapper');
      if (wrapper) {
        wrapper.classList.add('fade-out');
        setTimeout(() => host.remove(), 150);
      } else {
        host.remove();
      }
    },
    onSend: async ({ setBusy, setStatus, data: formData }) => {
      setBusy(true);
      setStatus('Sending to Anki...');
      try {
        const note = buildNote(formData, formData.deck, formData.model);
        await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ type: 'addNote', note }, (resp) => {
            if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
            if (!resp || !resp.success) return reject(new Error(resp?.error || 'Add error'));
            resolve(resp);
          });
        });
        const wrapper = shadow.querySelector('.card-wrapper');
        if (wrapper) {
          wrapper.classList.add('fade-out');
          setTimeout(() => {
            host.remove();
            showSuccessNotification();
          }, 150);
        } else {
          host.remove();
          showSuccessNotification();
        }
      } catch (err) {
        const isDuplicate = err.message && err.message.toLowerCase().includes('duplicate');
        if (isDuplicate) {
          const wrapper = shadow.querySelector('.card-wrapper');
          if (wrapper) {
            wrapper.classList.add('fade-out');
            setTimeout(() => {
              host.remove();
              showDuplicateNotification();
            }, 150);
          } else {
            host.remove();
            showDuplicateNotification();
          }
        } else {
          setStatus('✕ ' + (err.message || 'Ошибка'), '#b91c1c');
          setBusy(false);
        }
      }
    }
  });

  shadow.appendChild(ui.root);
  document.body.appendChild(host);
}

// Show success notification
async function showSuccessNotification() {
  const existing = document.getElementById('anki-success-host');
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = 'anki-success-host';
  Object.assign(host.style, { position: 'fixed', top: '16px', right: '16px', zIndex: 2147483647 });
  const shadow = host.attachShadow({ mode: 'open' });

  const ui = await createSuccessNotification({
    onClose: () => {
      const wrapper = shadow.querySelector('.notification-wrapper');
      if (wrapper) {
        wrapper.classList.add('fade-out');
        setTimeout(() => host.remove(), 200);
      } else {
        host.remove();
      }
    }
  });

  shadow.appendChild(ui.root);
  document.body.appendChild(host);

  setTimeout(() => {
    const wrapper = shadow.querySelector('.notification-wrapper');
    if (wrapper) {
      wrapper.classList.add('fade-out');
      setTimeout(() => host.remove(), 200);
    }
  }, 3000);
}

// Show duplicate error notification
async function showDuplicateNotification() {
  const existing = document.getElementById('anki-duplicate-host');
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = 'anki-duplicate-host';
  Object.assign(host.style, { position: 'fixed', top: '16px', right: '16px', zIndex: 2147483647 });
  const shadow = host.attachShadow({ mode: 'open' });

  const ui = await createDuplicateNotification({
    onClose: () => {
      const wrapper = shadow.querySelector('.notification-wrapper');
      if (wrapper) {
        wrapper.classList.add('fade-out');
        setTimeout(() => host.remove(), 200);
      } else {
        host.remove();
      }
    }
  });

  shadow.appendChild(ui.root);
  document.body.appendChild(host);

  setTimeout(() => {
    const wrapper = shadow.querySelector('.notification-wrapper');
    if (wrapper) {
      wrapper.classList.add('fade-out');
      setTimeout(() => host.remove(), 200);
    }
  }, 5000);
}

// IIFE — extract data and show overlay
(async function() {
  try {
    const data = extractBKRS();
    if (data && data.chinese) {
      await renderOverlay(data);
    }
  } catch (err) {
    // Extraction failed
  }
})();
