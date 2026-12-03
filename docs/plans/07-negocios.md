# 07 · Plan para negocios: carpetas, exportar todo y varios usuarios

## Fase actual (MVP): carpetas + exportar todo
- **Modelo:** tabla `qr_folders` (tope técnico de 50 por usuario, gratis, sin relación con `PLAN_LIMITS`) y columna `folder_id` en `qr_history`, `dynamic_qrs` y `short_links`. FK compuesta `(folder_id, user_id)`: la carpeta siempre es del mismo dueño. Borrar una carpeta deja los QR sin carpeta.
- **RLS:** carpetas solo del dueño; mover a carpeta = `UPDATE` de la única columna `folder_id` (no se pueden tocar destino, slug ni contadores). `qr_history` ya tenía política UPDATE (verificado en producción).
- **Borrado de cuenta:** `qr_folders.user_id` borra en cascada al eliminar el usuario de `auth`; `delete_account_and_anonymize` no necesita cambios.
- **Exportar todo:** en el navegador (`src/lib/exportAll.js`, carga diferida): CSV con escape de fórmulas + ZIP de QR con tope de filas y progreso. Dinámicos y enlaces exportan la URL pública (`/d/:slug`, `/s/:slug`), nunca el destino.
- **Migración:** `20261203003000_carpetas_qr.sql` (NO aplicada a producción; requiere permiso).

## Varios usuarios (solo diseño; NO implementado)
- Tablas `organizations`, `organization_members(role owner|admin|member)`, `organization_invitations` (solo hash del token; alta por Edge Function con `service_role`), `organization_id` en carpetas y recursos.
- RLS con funciones `security definer` (`is_org_member`, `org_role_at_least`, `search_path=''`) para evitar recursión. Cupos: el sujeto de cobro es el owner; `PLAN_LIMITS` no cambia.
- Feature flag del lado del servidor (`feature_flags` + `feature_enabled('orgs')`); `VITE_FEATURE_ORGS` solo oculta la interfaz.
- Un owner con miembros no puede borrar la cuenta sin transferir antes.

## Riesgos
1. Políticas de `qr_history` verificadas (SELECT/INSERT/UPDATE/DELETE propias); `dynamic_qrs` y `short_links` no tenían UPDATE, se agrega acotado a `folder_id`.
2. `HistoryPage` hoy carga con `.limit(10)`; paginar.
3. ZIP grande en memoria del navegador: tope y aviso.
4. Multiusuario: recursión de RLS, fuga entre organizaciones y cobro doble del cupo al owner (por eso queda detrás de flag y fuera de este PR).
