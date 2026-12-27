-- Etapa 6, tep plánovače. Jen čte.
-- Prázdný výsledek = sweep ještě nikdy úspěšně nedoběhl.

select
  last_success_at                                   as posledni_uspesny_beh,
  now() - last_success_at                           as jak_davno,
  (now() - last_success_at) < interval '20 minutes' as pod_prahem_hlidky
from public.integration_sweep_heartbeat;
