// epg-ui.js - Interfaz modular para cargar lista_todos_los_ids.txt y buscar tvg-id

(function () {
  const STORAGE_KEY = 'm3u_epg_catalog_raw_v1';

  class EpgHelperUI {
    constructor(catalog) {
      this.catalog = catalog;
      this.activeInput = null;
      this.initStyles();
      this.initDOM();
      this.bindEvents();
      this.restoreFromStorage();
    }

    initStyles() {
      if (document.getElementById('epg-helper-styles')) return;
      const style = document.createElement('style');
      style.id = 'epg-helper-styles';
      style.textContent = `
        #epg-helper-bar {
          position: fixed;
          bottom: 14px;
          right: 14px;
          z-index: 9999;
          background: #111827;
          color: #f9fafb;
          border: 1px solid #374151;
          border-radius: 10px;
          padding: 10px 12px;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 12px;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.45);
          max-width: 360px;
          width: calc(100vw - 28px);
        }
        #epg-helper-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 8px;
        }
        #epg-helper-status {
          color: #9ca3af;
          font-size: 11px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .epg-btn {
          background: #2563eb;
          color: #fff;
          border: none;
          border-radius: 6px;
          padding: 5px 9px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .epg-btn:hover { background: #1d4ed8; }
        .epg-btn-secondary {
          background: #374151;
          color: #e5e7eb;
        }
        .epg-btn-secondary:hover { background: #4b5563; }
        #epg-search-input {
          width: 100%;
          box-sizing: border-box;
          background: #1f2937;
          color: #f9fafb;
          border: 1px solid #4b5563;
          border-radius: 6px;
          padding: 6px 8px;
          font-size: 12px;
          outline: none;
        }
        #epg-search-input:focus { border-color: #3b82f6; }
        #epg-results {
          margin-top: 8px;
          max-height: 210px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .epg-result-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          background: #1f2937;
          border: 1px solid #374151;
          border-radius: 6px;
          padding: 6px 8px;
        }
        .epg-result-id {
          font-weight: 700;
          color: #60a5fa;
          word-break: break-all;
        }
        .epg-result-src {
          font-size: 10px;
          color: #9ca3af;
        }
        .epg-body.collapsed { display: none; }
      `;
      document.head.appendChild(style);
    }

    initDOM() {
      const container = document.createElement('div');
      container.id = 'epg-helper-bar';
      container.innerHTML = `
        <div id="epg-helper-header">
          <div>
            <strong>EPG Catalog</strong>
            <div id="epg-helper-status">Sin cargar</div>
          </div>
          <div style="display:flex; gap:5px;">
            <button type="button" class="epg-btn" id="epg-load-btn">Cargar .txt</button>
            <button type="button" class="epg-btn epg-btn-secondary" id="epg-toggle-btn">_</button>
          </div>
          <input type="file" id="epg-file-input" accept=".txt,text/plain" style="display:none;" />
        </div>
        <div class="epg-body" id="epg-helper-body">
          <input type="text" id="epg-search-input" placeholder="Buscar canal o tvg-id (ej. ESPN, Discovery)..." />
          <div id="epg-results"></div>
        </div>
      `;
      document.body.appendChild(container);
    }

    bindEvents() {
      const loadBtn = document.getElementById('epg-load-btn');
      const fileInput = document.getElementById('epg-file-input');
      const toggleBtn = document.getElementById('epg-toggle-btn');
      const body = document.getElementById('epg-helper-body');
      const searchInput = document.getElementById('epg-search-input');

      loadBtn.addEventListener('click', () => fileInput.click());

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const text = ev.target?.result || '';
          this.applyCatalogText(text, true);
        };
        reader.readAsText(file, 'utf-8');
        fileInput.value = '';
      });

      toggleBtn.addEventListener('click', () => {
        const isCollapsed = body.classList.toggle('collapsed');
        toggleBtn.textContent = isCollapsed ? '+' : '_';
      });

      searchInput.addEventListener('input', () => {
        this.renderResults(searchInput.value);
      });

      // Detectar si el usuario enfoca algún input relacionado con tvg-id
      document.addEventListener('focusin', (e) => {
        const el = e.target;
        if (el && el.tagName === 'INPUT') {
          const hint = `${el.id || ''} ${el.name || ''} ${el.placeholder || ''} ${el.dataset?.field || ''}`.toLowerCase();
          if (hint.includes('tvg-id') || hint.includes('tvgid') || hint.includes('epg')) {
            this.activeInput = el;
          }
        }
      });
    }

    restoreFromStorage() {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          this.applyCatalogText(saved, false);
        }
      } catch (_) {}
    }

    applyCatalogText(rawText, saveToStorage) {
      const info = this.catalog.loadFromText(rawText);
      const statusEl = document.getElementById('epg-helper-status');

      if (!info.totalIds) {
        statusEl.textContent = 'No se encontraron IDs válidos';
        return;
      }

      if (saveToStorage) {
        try {
          localStorage.setItem(STORAGE_KEY, rawText);
        } catch (_) {}
      }

      statusEl.textContent = `${info.totalIds} IDs en ${info.totalSources} fuentes`;
      const q = document.getElementById('epg-search-input').value;
      if (q) this.renderResults(q);
    }

    renderResults(query) {
      const resultsEl = document.getElementById('epg-results');
      const matches = this.catalog.search(query, 20);

      if (!query.trim()) {
        resultsEl.innerHTML = '';
        return;
      }

      if (!matches.length) {
        resultsEl.innerHTML = `<div class="epg-result-src">Sin coincidencias para "${query}"</div>`;
        return;
      }

      resultsEl.innerHTML = matches
        .map(
          (m) => `
          <div class="epg-result-item">
            <div>
              <div class="epg-result-id">${this.escapeHtml(m.id)}</div>
              <div class="epg-result-src">${this.escapeHtml(m.sourceLabel)}</div>
            </div>
            <button type="button" class="epg-btn epg-use-btn" data-id="${this.escapeAttr(m.id)}">
              ${this.activeInput ? 'Usar' : 'Copiar'}
            </button>
          </div>
        `
        )
        .join('');

      resultsEl.querySelectorAll('.epg-use-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chosenId = btn.getAttribute('data-id');
          if (this.activeInput) {
            this.activeInput.value = chosenId;
            this.activeInput.dispatchEvent(new Event('input', { bubbles: true }));
            this.activeInput.dispatchEvent(new Event('change', { bubbles: true }));
            btn.textContent = 'Listo ✓';
          } else if (navigator.clipboard) {
            navigator.clipboard.writeText(chosenId).then(() => {
              btn.textContent = 'Copiado ✓';
            });
          }
        });
      });
    }

    escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    escapeAttr(str) {
      return this.escapeHtml(str).replace(/"/g, '&quot;');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (window.epgCatalog) {
      window.epgHelperUI = new EpgHelperUI(window.epgCatalog);
    }
  });
})();
