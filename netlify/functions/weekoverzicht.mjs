import { sendWeekoverzicht } from '../../lib/weekoverzicht.mjs';

// Gepland: elke maandag 07:00 UTC (08:00 in de winter, 09:00 in de zomer).
// Doet niets zolang TEAMS_WEBHOOK_URL niet in Netlify staat.
export default async () => {
  const res = await sendWeekoverzicht(process.env);
  console.log('weekoverzicht', JSON.stringify(res));
  return new Response(JSON.stringify(res), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

export const config = { schedule: '0 7 * * 1' };
