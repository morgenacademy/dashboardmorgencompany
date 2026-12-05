import { getAgenda } from '../../lib/agenda.mjs';

// Agenda-feed (iCalendar). Beveiligd met ?token=, niet met de wachtwoord-gate:
// een agenda-app kan geen wachtwoordpagina invullen. Zie gate.js.
export const handler = async (event) => {
  const q = event.queryStringParameters || {};
  const res = await getAgenda({ token: q.token || '', wie: q.wie || '' });
  return { statusCode: res.status, headers: res.headers, body: res.body };
};
