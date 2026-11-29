// Uitbesteding: wat hebben we uitbesteed, aan wie, wat rekenden wij de klant,
// wat betaalden wij de onderaannemer, en wat hielden we over.
//
// Pure rekenkern (uitbestedingModel) + render, zoals analyse.js en afsluiting.js.
// Dek rekenregels af in scripts/test-uitbesteding.mjs; bouw geen tweede
// uitbestedingslogica in app.js.
//
// Grondslag:
// - Een uitbestede kost is een finance_entries-regel met category 'Uitbesteding',
//   vendor = de onderaannemer en project_id = het klantproject. Geen aparte tabel,
//   zodat de kost ook gewoon in Finance en in de Afsluiting meetelt.
// - Alles ex btw. Omzet (income) staat al ex btw; bij kosten gaat vat_amount eraf
//   (ontbreekt het veld, dan telt de post als zonder NL-btw, bv. verlegde btw).
// - Prognose-templates (manual + monthly) zijn een run-rate, geen werkelijke
//   inkoop, en tellen niet mee — dezelfde regel als in finance-model.js.
// - payment_status van kosten staat per conventie altijd op 'verwacht' en zegt
//   hier dus niets; alleen de omzetstatus komt in beeld.

import { isExpenseForecastTemplate } from '../finance-model.js';

export const UITBESTEED_CATEGORY = 'Uitbesteding';

// Zwaarste status die op de omzetregels van een project voorkomt.
const STATUS_RANK = { ontvangen: 3, gefactureerd: 2, verwacht: 1 };

const num = (v) => Number(v || 0);
const round2 = (v) => Math.round(v * 100) / 100;

function isUitbesteed(entry) {
  return entry.type === 'expense'
    && entry.category === UITBESTEED_CATEGORY
    && !isExpenseForecastTemplate(entry);
}

// Kosten staan inclusief btw in amount, met het NL-btw-deel in vat_amount.
function kostenExBtw(entry) {
  return num(entry.amount) - num(entry.vat_amount);
}

function zwaarsteStatus(entries) {
  let best = '';
  for (const entry of entries) {
    const status = entry.payment_status || '';
    if ((STATUS_RANK[status] || 0) > (STATUS_RANK[best] || 0)) best = status;
  }
  return best;
}

export function uitbestedingModel(db) {
  const finance = db?.finance || [];
  const projectsById = Object.fromEntries((db?.projects || []).map((p) => [p.id, p]));
  const customersById = Object.fromEntries((db?.customers || []).map((c) => [c.id, c]));

  const uitbesteed = finance.filter(isUitbesteed);
  const ongekoppeld = uitbesteed
    .filter((entry) => !entry.project_id)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const regelsPerProject = new Map();
  for (const entry of uitbesteed) {
    if (!entry.project_id) continue;
    if (!regelsPerProject.has(entry.project_id)) regelsPerProject.set(entry.project_id, []);
    regelsPerProject.get(entry.project_id).push(entry);
  }

  const rows = [];
  for (const [projectId, regels] of regelsPerProject) {
    const project = projectsById[projectId] || null;
    const customer = project ? (customersById[project.customer_id] || null) : null;
    const omzetRegels = finance.filter((f) => f.type === 'income' && f.project_id === projectId);
    const omzet = round2(omzetRegels.reduce((sum, f) => sum + num(f.amount), 0));
    const kosten = round2(regels.reduce((sum, e) => sum + kostenExBtw(e), 0));
    const marge = round2(omzet - kosten);
    rows.push({
      projectId,
      project,
      customer,
      leveranciers: [...new Set(regels.map((e) => e.vendor).filter(Boolean))],
      regels: regels.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))),
      omzet,
      kosten,
      marge,
      margePct: omzet ? marge / omzet : 0,
      omzetStatus: zwaarsteStatus(omzetRegels),
    });
  }
  rows.sort((a, b) => b.kosten - a.kosten);

  const omzet = round2(rows.reduce((sum, r) => sum + r.omzet, 0));
  const kosten = round2(rows.reduce((sum, r) => sum + r.kosten, 0));
  const marge = round2(omzet - kosten);

  return {
    rows,
    ongekoppeld,
    totals: { omzet, kosten, marge, margePct: omzet ? marge / omzet : 0 },
  };
}
