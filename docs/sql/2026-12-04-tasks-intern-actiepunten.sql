-- Interne actiepunten (Doelen 2027): een taak hoeft niet meer aan een klantproject te hangen.
-- Een taak zonder project_id is intern; portfolio zegt bij welke portefeuille hij hoort.
alter table tasks alter column project_id drop not null;
alter table tasks add column if not exists portfolio text;
