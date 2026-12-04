import { handleTeams } from '../../lib/teamsbot.mjs';

// Uitgaande Teams-webhook (@Morgen in het kanaal). Beveiligd met de HMAC-
// handtekening van Teams, niet met de wachtwoord-gate. Zie lib/teamsbot.mjs.
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Alleen POST' };
  const rawBody = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '');
  const auth = event.headers?.authorization || event.headers?.Authorization || '';
  const res = await handleTeams({ rawBody, auth });
  return { statusCode: res.status, headers: res.headers, body: res.body };
};
