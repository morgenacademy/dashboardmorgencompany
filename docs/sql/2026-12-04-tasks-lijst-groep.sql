-- Lijsten: lange checklists (zoals Overzetting BV) als taken met een lijstnaam en
-- een groep (stap). Het dashboard klapt ze in per lijst; het Teams-weekoverzicht
-- geeft één samenvattende regel per lijst. Toegepast als migratie tasks_lijst_groep.
alter table public.tasks add column if not exists lijst text;
alter table public.tasks add column if not exists groep text;
