// epg-matcher.js - Módulo independiente para parsear y buscar IDs de EPG

class EpgCatalog {
  constructor() {
    // Lista de objetos: { id: 'Espn4.mx', sourceUrl: 'https://...', sourceLabel: 'epg-mx.xml', norm: 'espn4mx' }
    this.entries = [];
    this.sources = new Set();
  }

  // Normaliza nombres para facilitar coincidencias (quita acentos, símbolos, HD/FHD/SD, etc.)
  static normalize(str = '') {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // quita tildes
      .replace(/\b(4k|uhd|fhd|hd|sd|latino|latin|castellano|espana|mexico)\b/gi, ' ')
      .replace(/[^a-z0-9]/g, ''); // deja solo letras y números
  }

  // Lee el contenido completo de lista_todos_los_ids.txt
  loadFromText(rawText) {
    this.entries = [];
    this.sources.clear();

    const lines = rawText.split(/\r?\n/);
    let currentSourceUrl = 'Desconocida';
    let currentSourceLabel = 'General';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // Detectar encabezado de fuente: "Fuente 1: https://..."
      const sourceMatch = line.match(/^Fuente\s+\d+\s*:\s*(https?:\/\/\S+)/i);
      if (sourceMatch) {
        currentSourceUrl = sourceMatch[1].trim();
        const fileName = currentSourceUrl.split('/').pop().split('?')[0];
        currentSourceLabel = fileName || currentSourceUrl;
        this.sources.add(currentSourceUrl);
        continue;
      }

      // Ignorar líneas de reporte, separadores o totales
      if (
        line.startsWith('REPORTE') ||
        line.startsWith('===') ||
        line.startsWith('---') ||
        /^Total\s+canales/i.test(line)
      ) {
        continue;
      }

      // Extraer ID antes de " (iptv-epg)" y limpiar guiones sueltos
      const cleanLine = line
        .replace(/\s*\(iptv-epg\)\s*$/i, '')
        .replace(/^-\s*|\s*-$/g, '')
        .trim();

      if (!cleanLine) continue;

      // Separar país/sufijo si existe (ej. "Espn4.mx" -> base "espn4")
      const basePart = cleanLine.split('.')[0];

      this.entries.push({
        id: cleanLine,
        sourceUrl: currentSourceUrl,
        sourceLabel: currentSourceLabel,
        normFull: EpgCatalog.normalize(cleanLine),
        normBase: EpgCatalog.normalize(basePart)
      });
    }

    return {
      totalIds: this.entries.length,
      totalSources: this.sources.size
    };
  }

  // Busca sugerencias según lo que escriba el usuario o el nombre del canal M3U
  search(query, limit = 15, preferredCountryCodes = ['mx', 'us', 'ar', 'co', 'cl', 'es']) {
    const qNorm = EpgCatalog.normalize(query);
    if (!qNorm) return [];

    const scored = [];

    for (const item of this.entries) {
      let score = 0;

      if (item.normFull === qNorm) score = 100;
      else if (item.normBase === qNorm) score = 90;
      else if (item.normBase.startsWith(qNorm)) score = 75;
      else if (item.normFull.includes(qNorm)) score = 60;
      else if (item.normBase.includes(qNorm)) score = 50;

      if (score > 0) {
        // Pequeño bonus por prioridad de país/fuente
        const lowerId = item.id.toLowerCase();
        const prefIndex = preferredCountryCodes.findIndex(
          (code) => lowerId.endsWith(`.${code}`) || item.sourceLabel.toLowerCase().includes(`-${code}.`)
        );
        if (prefIndex !== -1) {
          score += Math.max(1, 10 - prefIndex);
        }

        scored.push({ ...item, score });
      }
    }

    return scored
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, limit);
  }

  // Devuelve solo las URLs de fuentes que corresponden a una lista de tvg-id asignados
  getUsedSourcesForIds(assignedIds = []) {
    const idSet = new Set(assignedIds.map((id) => (id || '').trim()).filter(Boolean));
    const usedUrls = new Set();

    for (const entry of this.entries) {
      if (idSet.has(entry.id) && entry.sourceUrl && entry.sourceUrl !== 'Desconocida') {
        usedUrls.add(entry.sourceUrl);
      }
    }

    return Array.from(usedUrls);
  }
}

// Instancia global lista para usar en otras páginas o scripts
window.epgCatalog = new EpgCatalog();
