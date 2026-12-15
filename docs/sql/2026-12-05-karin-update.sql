-- Karin: Morgen-kosten en -omzet sinds 26-10-2026, uit haar Jortt-auditfile 2026 (export 4-12-2026).
-- Op 5-12-2026 in Supabase uitgevoerd en teruggelezen. Idempotent.
-- Indeling Morgen/eigen volgens Karins keuzes van 26-10 per leverancier.

begin;

-- 1. Nieuwe Morgen-kosten (amount = betaald incl. btw, vat_amount = te vorderen btw).
insert into finance_entries (id, date, type, description, amount, vat_amount, category, vendor,
  project_id, recurring, source, owner, entity, factuur_status, payment_status)
values
  ('fin_exp_karin_20261113_ns_ov', '2026-11-13', 'expense', 'NLOV6D5E8QLPEXDJ4L: www.ovpay.nl 13-11-2026 07:20 Pas: 8763 (Jortt Karin)', 12.00, 0.99, 'Overig', 'NS / OV', null, 'one_off', 'invoice', 'Karin', 'Karin', '✓ Factuur', 'verwacht'),
  ('fin_exp_karin_20261125_hostnet', '2026-11-25', 'expense', 'Hostnet B.V. factuur 9157144 (Jortt Karin)', 21.74, 3.77, 'Software/SaaS', 'Hostnet', null, 'one_off', 'invoice', 'Karin', 'Karin', '✓ Factuur', 'verwacht'),
  ('fin_exp_karin_20261130_ns_ov', '2026-11-30', 'expense', 'NLOVQX58LBEKLDV54M: www.ovpay.nl 30-11-2026 16:57 Pas: 8763 (Jortt Karin)', 12.00, 0.99, 'Overig', 'NS / OV', null, 'one_off', 'invoice', 'Karin', 'Karin', '✓ Factuur', 'verwacht'),
  ('fin_exp_karin_20261201_ns_ov', '2026-12-01', 'expense', 'NLOV8R5LKQPYRMRJM6: www.ovpay.nl 30-11-2026 23:42 Pas: 8763 (Jortt Karin)', 12.00, 0.99, 'Overig', 'NS / OV', null, 'one_off', 'invoice', 'Karin', 'Karin', '✓ Factuur', 'verwacht')
on conflict (id) do nothing;

-- 2. Nieuwe facturen (ex btw, status volgens Jortt per 4-12-2026).
insert into finance_entries (id, date, type, description, amount, vat_amount, category, vendor,
  project_id, recurring, source, owner, entity, factuur_status, payment_status)
values
  ('fin_acq_202611-042', '2026-11-02', 'income', 'Factuur 202611-042 — WebBasic', 4.95, null, '', 'Nieuwe kijk op werk', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'gefactureerd'),
  ('fin_acq_202611-043', '2026-11-04', 'income', 'Factuur 202611-043 — Sessie 9', 1587.30, null, '', 'AgriFood Capital B.V.', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'ontvangen'),
  ('fin_acq_202611-044', '2026-11-08', 'income', 'Factuur 202611-044 — AI licentie', 132.00, null, '', 'GB Maatwerk Interieur', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'gefactureerd'),
  ('fin_acq_202611-045', '2026-11-22', 'income', 'Factuur 202611-045 — Moderator 19 november 2026', 1250.00, null, '', 'Vereniging Logistiek Management', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'ontvangen'),
  ('fin_acq_202611-046', '2026-11-24', 'income', 'Factuur 202611-046 — Maatwerkworkshop AI & creativiteit', 1532.50, null, '', 'Stichting CiST', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'gefactureerd'),
  ('fin_acq_202611-047', '2026-11-25', 'income', 'Factuur 202611-047 — PE SEH 2026 - AI Expert Class', 800.00, null, '', 'Lindenhaeghe B.V.', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'gefactureerd'),
  ('fin_acq_202611-048', '2026-11-28', 'income', 'Factuur 202611-048 — Voorbereiding en contact', 2186.48, null, '', 'AgriFood Capital B.V.', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'gefactureerd'),
  ('fin_acq_202612-049', '2026-12-01', 'income', 'Factuur 202612-049 — PE SEH 2026 - AI in de adviespraktijk', 800.00, null, '', 'Lindenhaeghe B.V.', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'gefactureerd'),
  ('fin_acq_202612-050', '2026-12-02', 'income', 'Factuur 202612-050 — WebBasic', 4.95, null, '', 'Nieuwe kijk op werk', null, 'one_off', 'invoice', 'Karin', 'Morgen', '', 'gefactureerd')
on conflict (id) do update set
  date = excluded.date, amount = excluded.amount, vendor = excluded.vendor,
  owner = excluded.owner, payment_status = excluded.payment_status;

-- 3. 202610-035 (Lindenhaeghe, € 800) is volgens Jortt betaald op 3-11-2026.
update finance_entries set payment_status = 'ontvangen' where id = 'fin_acq_202610-035';

commit;
