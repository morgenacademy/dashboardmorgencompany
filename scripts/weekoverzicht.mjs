// Handmatig het Teams-weekoverzicht bekijken of versturen.
//   node scripts/weekoverzicht.mjs --dry    toont de kaart als tekst (leest Supabase, verstuurt niets)
//   TEAMS_WEBHOOK_URL=... node scripts/weekoverzicht.mjs --send
import { buildWeekoverzicht, loadWeekoverzichtData, sendWeekoverzicht } from '../lib/weekoverzicht.mjs';

if (process.argv.includes('--send')) {
  console.log(await sendWeekoverzicht(process.env));
} else {
  const card = buildWeekoverzicht(await loadWeekoverzichtData());
  for (const b of card.attachments[0].content.body) console.log(b.text);
}
