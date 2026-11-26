import { withSupabase } from "npm:@supabase/server@1";

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status });

export default {
  fetch: withSupabase(
    { auth: "user" },
    async (req, ctx) => {
      try {
        if (req.method !== "POST") {
          return jsonResponse({ success: false, error: "Método no permitido." }, 405);
        }

        const userId = ctx.userClaims?.id;
        if (!userId) {
          return jsonResponse({ success: false, error: "No autorizado." }, 401);
        }

        // El perfil del usuario autenticado se consulta en el servidor.
        const { data: callerProfile, error: callerError } = await ctx.supabaseAdmin
          .from("profiles")
          .select("id, role, is_suspended")
          .eq("id", userId)
          .maybeSingle();

        if (callerError || !callerProfile) {
          console.error("No se pudo verificar el perfil del solicitante:", callerError);
          return jsonResponse({ success: false, error: "No se pudo verificar tu perfil." }, 403);
        }

        if (callerProfile.is_suspended) {
          return jsonResponse({ success: false, error: "La cuenta está suspendida." }, 403);
        }

        if (!["ceo", "admin"].includes(callerProfile.role)) {
          return jsonResponse({ success: false, error: "No tenés permisos para esta operación." }, 403);
        }

        const body = await req.json().catch(() => ({}));
        const action = body?.action;

        if (action === "list_users") {
          const limit = Math.min(100, Math.max(1, Number.parseInt(body.limit, 10) || 50));
          const offset = Math.max(0, Number.parseInt(body.offset, 10) || 0);

          const { data: users, error, count } = await ctx.supabaseAdmin
            .from("profiles")
            .select("id, email, full_name, plan, premium_until, role, is_suspended, created_at", { count: "exact" })
            .order("created_at", { ascending: false })
            .range(offset, offset + limit - 1);

          if (error) {
            console.error("Error al listar usuarios:", error);
            return jsonResponse({ success: false, error: "No se pudo cargar la lista de usuarios." }, 500);
          }

          return jsonResponse({
            success: true,
            users: users ?? [],
            pagination: { limit, offset, total: count ?? 0 }
          });
        }

        if (action === "grant_premium_days") {
          if (callerProfile.role !== "ceo") {
            return jsonResponse({ success: false, error: "Solo el CEO puede conceder días Premium." }, 403);
          }

          const email = String(body.email ?? "").trim().toLowerCase();
          const days = Number(body.days);
          if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return jsonResponse({ success: false, error: "Ingresá un correo electrónico válido." }, 400);
          }
          if (!Number.isInteger(days) || days < 1 || days > 3650) {
            return jsonResponse({ success: false, error: "La cantidad de días debe ser un número entero entre 1 y 3650." }, 400);
          }

          const { data: targetProfile, error: targetError } = await ctx.supabaseAdmin
            .from("profiles")
            .select("id, email, full_name, role, plan, premium_until")
            .ilike("email", email)
            .maybeSingle();
          if (targetError || !targetProfile) {
            return jsonResponse({ success: false, error: "No se encontró una cuenta registrada con ese correo." }, 404);
          }
          if (targetProfile.role === "ceo") {
            return jsonResponse({ success: false, error: "No se pueden conceder días a la cuenta CEO." }, 403);
          }

          const { data: grant, error: grantError } = await ctx.supabaseAdmin.rpc("grant_premium_days", {
            p_actor_user_id: userId,
            p_target_user_id: targetProfile.id,
            p_days: days
          });
          if (grantError || !grant) {
            console.error("Error al conceder días Premium:", grantError);
            return jsonResponse({ success: false, error: grantError?.message || "No se pudo conceder Premium." }, 500);
          }

          return jsonResponse({ success: true, grant, target: targetProfile });
        }

        if (action === "remove_premium_days") {
          if (callerProfile.role !== "ceo") {
            return jsonResponse({ success: false, error: "Solo el CEO puede quitar días Premium." }, 403);
          }

          const email = String(body.email ?? "").trim().toLowerCase();
          const days = Number(body.days);
          if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return jsonResponse({ success: false, error: "Ingresá un correo electrónico válido." }, 400);
          }
          if (!Number.isInteger(days) || days < 1 || days > 3650) {
            return jsonResponse({ success: false, error: "La cantidad de días debe ser un número entero entre 1 y 3650." }, 400);
          }

          const { data: targetProfile, error: targetError } = await ctx.supabaseAdmin
            .from("profiles")
            .select("id, email, full_name, role, plan, premium_until")
            .ilike("email", email)
            .maybeSingle();
          if (targetError || !targetProfile) {
            return jsonResponse({ success: false, error: "No se encontró una cuenta registrada con ese correo." }, 404);
          }
          if (targetProfile.role === "ceo") {
            return jsonResponse({ success: false, error: "No se pueden modificar los días Premium de la cuenta CEO." }, 403);
          }
          if (targetProfile.plan !== "premium" || !targetProfile.premium_until || new Date(targetProfile.premium_until).getTime() <= Date.now()) {
            return jsonResponse({ success: false, error: "La cuenta seleccionada no tiene Premium vigente para descontar." }, 409);
          }

          const { data: adjustment, error: adjustmentError } = await ctx.supabaseAdmin.rpc("remove_premium_days", {
            p_actor_user_id: userId,
            p_target_user_id: targetProfile.id,
            p_days: days
          });
          if (adjustmentError || !adjustment) {
            console.error("Error al quitar días Premium:", adjustmentError);
            return jsonResponse({ success: false, error: adjustmentError?.message || "No se pudieron quitar los días Premium." }, 500);
          }

          const { error: auditError } = await ctx.supabaseAdmin
            .from("admin_audit_logs")
            .insert({
              actor_user_id: userId,
              target_user_id: targetProfile.id,
              action: "remove_premium_days",
              details: {
                days_removed: days,
                previous_premium_until: adjustment.previous_premium_until,
                new_premium_until: adjustment.premium_until,
                target_email: targetProfile.email
              }
            });

          return jsonResponse({
            success: true,
            adjustment,
            target: targetProfile,
            auditLogged: !auditError,
            warning: auditError ? "Los días se quitaron, pero no se pudo guardar el registro de auditoría." : undefined
          });
        }

        if (action === "list_premium_grants") {
          if (callerProfile.role !== "ceo") {
            return jsonResponse({ success: false, error: "Solo el CEO puede consultar las concesiones Premium." }, 403);
          }
          const limit = Math.min(100, Math.max(1, Number.parseInt(body.limit, 10) || 50));
          const offset = Math.max(0, Number.parseInt(body.offset, 10) || 0);
          const { data: grants, error, count } = await ctx.supabaseAdmin
            .from("premium_day_grants")
            .select("id, actor_user_id, target_user_id, days, previous_premium_until, starts_at, premium_until, created_at", { count: "exact" })
            .order("created_at", { ascending: false })
            .range(offset, offset + limit - 1);
          if (error) {
            console.error("Error consultando concesiones Premium:", error);
            return jsonResponse({ success: false, error: "No se pudo cargar el historial de concesiones." }, 500);
          }
          const ids = [...new Set((grants || []).flatMap((grant) => [grant.actor_user_id, grant.target_user_id]))];
          const { data: profiles, error: profilesError } = ids.length
            ? await ctx.supabaseAdmin.from("profiles").select("id, full_name, email").in("id", ids)
            : { data: [], error: null };
          if (profilesError) return jsonResponse({ success: false, error: "No se pudieron consultar los usuarios del historial." }, 500);
          const byId = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile]));
          return jsonResponse({
            success: true,
            grants: (grants || []).map((grant) => ({ ...grant, actor: byId[grant.actor_user_id] || null, target: byId[grant.target_user_id] || null })),
            pagination: { limit, offset, total: count ?? 0 }
          });
        }

        if (action === "stats") {
          if (callerProfile.role !== "ceo") {
            return jsonResponse({ success: false, error: "Solo el CEO puede consultar las estadísticas." }, 403);
          }

          const [totalResult, premiumResult, standardResult, adminsResult, qrResult] = await Promise.all([
            ctx.supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
            ctx.supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).eq("plan", "premium"),
            ctx.supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).eq("plan", "standard"),
            ctx.supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).in("role", ["ceo", "admin"]),
            ctx.supabaseAdmin.from("qr_history").select("id", { count: "exact", head: true })
          ]);

          const failed = [totalResult, premiumResult, standardResult, adminsResult, qrResult].find((result) => result.error);
          if (failed?.error) {
            console.error("Error al calcular estadísticas:", failed.error);
            return jsonResponse({ success: false, error: "No se pudieron cargar las estadísticas." }, 500);
          }

          return jsonResponse({
            success: true,
            stats: {
              totalUsers: totalResult.count ?? 0,
              premiumUsers: premiumResult.count ?? 0,
              standardUsers: standardResult.count ?? 0,
              totalAdmins: adminsResult.count ?? 0,
              totalQrs: qrResult.count ?? 0
            }
          });
        }

        if (action === "audit_logs") {
          if (callerProfile.role !== "ceo") {
            return jsonResponse({ success: false, error: "Solo el CEO puede consultar el registro de auditoría." }, 403);
          }

          const limit = Math.min(100, Math.max(1, Number.parseInt(body.limit, 10) || 25));
          const offset = Math.max(0, Number.parseInt(body.offset, 10) || 0);
          const { data: logs, error, count } = await ctx.supabaseAdmin
            .from("admin_audit_logs")
            .select("id, actor_user_id, target_user_id, action, details, created_at", { count: "exact" })
            .order("created_at", { ascending: false })
            .range(offset, offset + limit - 1);

          if (error) {
            console.error("Error consultando auditoría:", error);
            return jsonResponse({ success: false, error: "No se pudo consultar el registro de auditoría." }, 500);
          }

          const profileIds = [...new Set((logs || []).flatMap((log) => [log.actor_user_id, log.target_user_id]).filter(Boolean))];
          let profilesById: Record<string, { id: string; full_name: string | null; email: string | null }> = {};
          if (profileIds.length) {
            const { data: profiles, error: profilesError } = await ctx.supabaseAdmin
              .from("profiles")
              .select("id, full_name, email")
              .in("id", profileIds);
            if (profilesError) {
              console.error("Error consultando participantes de auditoría:", profilesError);
              return jsonResponse({ success: false, error: "No se pudieron consultar los usuarios del historial." }, 500);
            }
            profilesById = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile]));
          }

          const enrichedLogs = (logs || []).map((log) => ({
            ...log,
            actor: profilesById[log.actor_user_id] || null,
            target: profilesById[log.target_user_id] || null
          }));

          return jsonResponse({
            success: true,
            logs: enrichedLogs,
            pagination: { limit, offset, total: count ?? 0 }
          });
        }

        if (action === "set_suspension") {
          if (callerProfile.role !== "ceo") {
            return jsonResponse({ success: false, error: "Solo el CEO puede suspender o reactivar cuentas." }, 403);
          }

          const targetUserId = String(body.targetUserId ?? "");
          const suspend = body.suspend;
          if (!targetUserId || typeof suspend !== "boolean") {
            return jsonResponse({ success: false, error: "Solicitud de suspensión inválida." }, 400);
          }
          if (targetUserId === userId) {
            return jsonResponse({ success: false, error: "No podés suspender tu propia cuenta." }, 403);
          }

          const { data: targetProfile, error: targetError } = await ctx.supabaseAdmin
            .from("profiles")
            .select("id, role, is_suspended")
            .eq("id", targetUserId)
            .maybeSingle();

          if (targetError || !targetProfile) {
            return jsonResponse({ success: false, error: "No se encontró la cuenta seleccionada." }, 404);
          }
          if (targetProfile.role === "ceo") {
            return jsonResponse({ success: false, error: "La cuenta CEO está protegida y no puede modificarse." }, 403);
          }
          if (targetProfile.is_suspended === suspend) {
            return jsonResponse({ success: true, user: targetProfile, auditLogged: true, unchanged: true });
          }

          // Supabase Auth bloquea nuevos inicios de sesión y la renovación de sesiones.
          // La política RLS is_user_active() bloquea además el acceso a datos con JWT vigentes.
          const { data: authUpdate, error: authError } = await ctx.supabaseAdmin.auth.admin.updateUserById(
            targetUserId,
            { ban_duration: suspend ? "876000h" : "none" }
          );
          if (authError || !authUpdate?.user) {
            console.error("Error actualizando el estado de autenticación:", authError);
            return jsonResponse({ success: false, error: "No se pudo actualizar el acceso de la cuenta en Supabase Auth." }, 500);
          }

          const { data: updatedProfile, error: profileUpdateError } = await ctx.supabaseAdmin
            .from("profiles")
            .update({ is_suspended: suspend })
            .eq("id", targetUserId)
            .neq("role", "ceo")
            .select("id, role, is_suspended")
            .maybeSingle();

          if (profileUpdateError || !updatedProfile) {
            // Revertir Auth si no se pudo actualizar el perfil para evitar estados inconsistentes.
            const { error: rollbackError } = await ctx.supabaseAdmin.auth.admin.updateUserById(
              targetUserId,
              { ban_duration: suspend ? "none" : "876000h" }
            );
            if (rollbackError) console.error("También falló la reversión del estado Auth:", rollbackError);
            console.error("Error actualizando is_suspended:", profileUpdateError);
            return jsonResponse({ success: false, error: "No se pudo guardar el estado de suspensión de la cuenta." }, 500);
          }

          const { error: auditError } = await ctx.supabaseAdmin
            .from("admin_audit_logs")
            .insert({
              actor_user_id: userId,
              target_user_id: targetUserId,
              action: suspend ? "suspend_user" : "reactivate_user",
              details: { previous_is_suspended: targetProfile.is_suspended, new_is_suspended: suspend }
            });

          if (auditError) {
            console.error("Estado actualizado, pero falló el registro de auditoría:", auditError);
            return jsonResponse({
              success: true,
              user: updatedProfile,
              auditLogged: false,
              warning: "El estado se actualizó, pero no se pudo guardar el registro de auditoría."
            });
          }

          return jsonResponse({ success: true, user: updatedProfile, auditLogged: true });
        }

        if (action === "change_role") {
          if (callerProfile.role !== "ceo") {
            return jsonResponse({ success: false, error: "Solo el CEO puede modificar roles." }, 403);
          }

          const targetUserId = String(body.targetUserId ?? "");
          const newRole = body.newRole;

          if (!targetUserId || !["admin", "user"].includes(newRole)) {
            return jsonResponse({ success: false, error: "Solicitud de cambio de rol inválida." }, 400);
          }

          if (targetUserId === userId) {
            return jsonResponse({ success: false, error: "No podés modificar tu propio rol." }, 403);
          }

          const { data: targetProfile, error: targetError } = await ctx.supabaseAdmin
            .from("profiles")
            .select("id, role")
            .eq("id", targetUserId)
            .maybeSingle();

          if (targetError || !targetProfile) {
            return jsonResponse({ success: false, error: "No se encontró la cuenta seleccionada." }, 404);
          }

          if (targetProfile.role === "ceo") {
            return jsonResponse({ success: false, error: "La cuenta CEO está protegida y no puede modificarse." }, 403);
          }

          const { data: updatedProfile, error: updateError } = await ctx.supabaseAdmin
            .from("profiles")
            .update({ role: newRole })
            .eq("id", targetUserId)
            .neq("role", "ceo")
            .select("id, role")
            .maybeSingle();

          if (updateError || !updatedProfile) {
            console.error("Error al actualizar el rol:", updateError);
            return jsonResponse({ success: false, error: "No se pudo actualizar el rol de la cuenta." }, 500);
          }

          // Registrar la acción en la auditoría desde el servidor.
          // Los IDs provienen de la sesión autenticada y del perfil verificado.
          const auditAction = newRole === "admin" ? "promote_to_admin" : "remove_admin";
          const { error: auditError } = await ctx.supabaseAdmin
            .from("admin_audit_logs")
            .insert({
              actor_user_id: userId,
              target_user_id: targetUserId,
              action: auditAction,
              details: {
                previous_role: targetProfile.role,
                new_role: updatedProfile.role
              }
            });

          if (auditError) {
            // El cambio de rol ya se realizó; advertimos explícitamente que
            // no se pudo guardar su registro para no ocultar una falla de auditoría.
            console.error("El rol se actualizó, pero falló el registro de auditoría:", auditError);
            return jsonResponse({
              success: true,
              user: updatedProfile,
              auditLogged: false,
              warning: "El rol se actualizó, pero no se pudo guardar el registro de auditoría. Revisá los registros del servidor."
            });
          }

          return jsonResponse({ success: true, user: updatedProfile, auditLogged: true });
        }

        return jsonResponse({ success: false, error: "Acción no reconocida." }, 400);
      } catch (error) {
        console.error("Error inesperado en admin-users:", error);
        return jsonResponse({ success: false, error: "Ocurrió un error interno." }, 500);
      }
    }
  )
};
