import { useCallback, useEffect, useRef, useState } from "react";

import QRCodeStyling from "qr-code-styling";
import { supabase } from "./lib/supabase";
import ShortenerPage from "./components/ShortenerPage";

import {

  QrCode,

  Download,

  Link,

  MessageCircle,

  Crown,

  Zap,

  LoaderCircle,

  Sun,

  Moon,

  Monitor,

  ImagePlus,

  X,

  Menu,
  User,
  UserRound,
  Mail,
  Lock,
  LogOut,
  History,
  Trash2,
  RotateCcw,
  ShieldCheck,
  Users,
  Search,
  RefreshCw,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  ClipboardList,
  SlidersHorizontal
} from "lucide-react";

import "./styles/global.css";

const dotStyles = [

  { id: "square", name: "Cuadrados" },

  { id: "rounded", name: "Redondeados" },

  { id: "dots", name: "Circulares" },

  { id: "small-dots", name: "Circulares pequeños" },

  { id: "extra-rounded", name: "Extra redondeados" },

  { id: "classy", name: "Classy" },

  { id: "classy-rounded", name: "Classy suave" }

];

const cornerSquareStyles = [

  { id: "square", name: "Cuadradas" },

  { id: "extra-rounded", name: "Redondeadas" },

  { id: "dot", name: "Circulares" }

];

const cornerDotStyles = [

  { id: "square", name: "Cuadrados" },

  { id: "extra-rounded", name: "Cuadrados suaves" },

  { id: "dot", name: "Circulares" }

];

function StyleSample({ category, value }) {

  if (category === "dots") {

    const sampleCells = [1, 1, 0, 1, 1, 1, 0, 1, 1];

    return (

      <div className={`dot-sample dot-sample-${value}`}>

        {sampleCells.map((active, index) => (

          <span

            key={index}

            className={active ? "sample-cell active" : "sample-cell"}

          />

        ))}

      </div>

    );

  }

  if (category === "corner-square") {

    return (

      <div className={`eye-sample eye-sample-${value}`}>

        <span className="eye-sample-inner" />

      </div>

    );

  }

  return (

    <div className={`inner-dot-sample inner-dot-sample-${value}`}>

      <span />

    </div>

  );

}

function StyleSelector({ title, description, category, options, value, onChange }) {

  return (

    <div className="style-group">

      <div className="style-group-heading">

        <label>{title}</label>

        <span>{description}</span>

      </div>

      <div className="style-card-grid">

        {options.map((option) => {

          const selected = value === option.id;

          return (

            <button

              key={option.id}

              type="button"

              className={`style-card ${selected ? "selected" : ""}`}

              onClick={() => onChange(option.id)}

              aria-pressed={selected}

            >

              <span className="style-card-preview">

                <StyleSample category={category} value={option.id} />

              </span>

              <span className="style-card-name">{option.name}</span>

              {selected && <span className="style-card-check">✓</span>}

            </button>

          );

        })}

      </div>

    </div>

  );

}

function ColorSwatch({ id, label, value, onChange }) {
  return (
    <label className="color-swatch-field" htmlFor={id}>
      <span className="color-swatch-label">{label}</span>
      <span className="color-swatch-bar">
        <span
          className="color-swatch-fill"
          style={{ backgroundColor: value }}
          aria-hidden="true"
        />
        <span className="color-swatch-value">{value.toUpperCase()}</span>
        <input
          id={id}
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`Elegir ${label.toLowerCase()}`}
        />
      </span>
    </label>
  );
}

function ColorEditor({
  id,
  title,
  mode,
  onModeChange,
  solidColor,
  onSolidColorChange,
  gradientType,
  onGradientTypeChange,
  gradientColor1,
  onGradientColor1Change,
  gradientColor2,
  onGradientColor2Change,
  rotation,
  onRotationChange,
  onReset,
  isPremiumActive,
  onPremiumClick
}) {
  const gradientPreview =
    gradientType === "linear"
      ? `linear-gradient(${rotation}deg, ${gradientColor1}, ${gradientColor2})`
      : `radial-gradient(circle, ${gradientColor1}, ${gradientColor2})`;

  return (
    <div className="color-settings">
      <div className="color-settings-heading">
        <label>{title}</label>
        <button type="button" className="reset-color" onClick={onReset}>
          Restablecer
        </button>
      </div>

      <div className="paint-mode-switch" role="group" aria-label={`Modo de ${title.toLowerCase()}`}>
        <button
          type="button"
          className={mode === "solid" ? "active" : ""}
          onClick={() => onModeChange("solid")}
          aria-pressed={mode === "solid"}
        >
          Color sólido
        </button>
        <button
          type="button"
          className={`${mode === "gradient" ? "active" : ""} ${!isPremiumActive ? "premium-feature-locked" : ""}`}
          onClick={() => isPremiumActive ? onModeChange("gradient") : onPremiumClick?.()}
          aria-pressed={mode === "gradient"}
          aria-label={isPremiumActive ? "Usar degradado" : "Degradado, función Premium"}
        >
          Degradado
          {!isPremiumActive && <Crown size={13} aria-hidden="true" />}
        </button>
      </div>

      {mode === "solid" ? (
        <div className="solid-color-control">
          <ColorSwatch
            id={`${id}-solid`}
            label="Color elegido"
            value={solidColor}
            onChange={onSolidColorChange}
          />
        </div>
      ) : (
        <div className="gradient-controls">
          <div className="gradient-preview-large" style={{ background: gradientPreview }}>
            <span>Vista previa del degradado</span>
          </div>

          <div className="gradient-color-row">
            <ColorSwatch
              id={`${id}-color1`}
              label="Color inicial"
              value={gradientColor1}
              onChange={onGradientColor1Change}
            />
            <ColorSwatch
              id={`${id}-color2`}
              label="Color final"
              value={gradientColor2}
              onChange={onGradientColor2Change}
            />
          </div>

          <label className="gradient-field-label" htmlFor={`${id}-type`}>
            Tipo de degradado
          </label>
          <select
            id={`${id}-type`}
            className="gradient-select"
            value={gradientType}
            onChange={(event) => onGradientTypeChange(event.target.value)}
          >
            <option value="linear">Lineal</option>
            <option value="radial">Radial</option>
          </select>

          {gradientType === "linear" && (
            <>
              <label className="gradient-field-label" htmlFor={`${id}-rotation`}>
                Dirección del degradado
              </label>
              <select
                id={`${id}-rotation`}
                className="gradient-select"
                value={rotation}
                onChange={(event) => onRotationChange(event.target.value)}
              >
                <option value="0">Horizontal</option>
                <option value="45">Diagonal</option>
                <option value="90">Vertical</option>
                <option value="135">Diagonal inversa</option>
              </select>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function App() {

  const [notifications, setNotifications] = useState([]);
  const notify = useCallback((message, type = "info", duration = 4200) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setNotifications((items) => [...items, { id, message, type }].slice(-4));
    if (duration > 0) window.setTimeout(() => {
      setNotifications((items) => items.filter((item) => item.id !== id));
    }, duration);
    return id;
  }, []);
  const dismissNotification = (id) => setNotifications((items) => items.filter((item) => item.id !== id));

  const [navigationOpen, setNavigationOpen] = useState(false);
  const [navigationClosing, setNavigationClosing] = useState(false);
  const navigationWrapRef = useRef(null);
  const navigationCloseTimerRef = useRef(null);

  const closeNavigationMenu = () => {
    if (!navigationOpen) return;
    setNavigationOpen(false);
    setNavigationClosing(true);
    if (navigationCloseTimerRef.current) window.clearTimeout(navigationCloseTimerRef.current);
    navigationCloseTimerRef.current = window.setTimeout(() => {
      setNavigationClosing(false);
      navigationCloseTimerRef.current = null;
    }, 190);
  };

  const toggleNavigationMenu = () => {
    if (navigationOpen) {
      closeNavigationMenu();
      return;
    }
    if (navigationCloseTimerRef.current) window.clearTimeout(navigationCloseTimerRef.current);
    navigationCloseTimerRef.current = null;
    setNavigationClosing(false);
    setNavigationOpen(true);
  };

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (navigationWrapRef.current && !navigationWrapRef.current.contains(event.target)) {
        closeNavigationMenu();
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") closeNavigationMenu();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      if (navigationCloseTimerRef.current) window.clearTimeout(navigationCloseTimerRef.current);
    };
  }, [navigationOpen]);
  const [activePage, setActivePage] = useState("home");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactSubject, setContactSubject] = useState("Consulta general");
  const [contactMessage, setContactMessage] = useState("");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authUser, setAuthUser] = useState(null);
  const [authProfile, setAuthProfile] = useState(null);
  const isTemporaryPremiumTestAccount =
    String(authUser?.email ?? "").trim().toLowerCase() === "arrietagabriel91@gmail.com";
  const [subscriptionInfo, setSubscriptionInfo] = useState(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [subscriptionBusy, setSubscriptionBusy] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState("");
  const [subscriptionNotice, setSubscriptionNotice] = useState("");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [historyItems, setHistoryItems] = useState([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyNotice, setHistoryNotice] = useState("");

  // Estado del panel administrativo (los permisos se vuelven a validar en el servidor).
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminStats, setAdminStats] = useState(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState("");
  const [adminOffset, setAdminOffset] = useState(0);
  const [adminTotal, setAdminTotal] = useState(0);
  const [adminSearch, setAdminSearch] = useState("");
  const [adminActionBusy, setAdminActionBusy] = useState("");
  const [adminNotice, setAdminNotice] = useState("");
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [auditOffset, setAuditOffset] = useState(0);
  const [auditTotal, setAuditTotal] = useState(0);
  const [grantEmail, setGrantEmail] = useState("");
  const [grantDays, setGrantDays] = useState("30");
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantError, setGrantError] = useState("");
  const [grantNotice, setGrantNotice] = useState("");
  const [removeDays, setRemoveDays] = useState("1");
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [removeNotice, setRemoveNotice] = useState("");
  const [premiumGrants, setPremiumGrants] = useState([]);
  const [premiumGrantsLoading, setPremiumGrantsLoading] = useState(false);
  const [premiumGrantsTotal, setPremiumGrantsTotal] = useState(0);


  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return;
      if (sessionError) {
        setAuthError(sessionError.message);
        return;
      }
      setAuthUser(data.session?.user ?? null);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setAuthUser(session?.user ?? null);
      if (event === "PASSWORD_RECOVERY") {
        setAuthMode("update-password");
        setAuthModalOpen(true);
        setAuthMessage("");
        setAuthError("");
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authUser) {
      setAuthProfile(null);
      return;
    }

    let active = true;

    supabase
      .from("profiles")
      .select("id, email, full_name, plan, role, premium_until, is_suspended")
      .eq("id", authUser.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;

        if (error) {
          console.error("Error al cargar el perfil:", error);
          setAuthProfile(null);
          return;
        }

        setAuthProfile(data ?? null);
      });

    return () => { active = false; };
  }, [authUser]);

  useEffect(() => {
    setProfileName(authProfile?.full_name || authUser?.user_metadata?.full_name || "");
  }, [authProfile, authUser]);

  const refreshAuthProfile = useCallback(async () => {
    if (!authUser?.id) return;
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, full_name, plan, role, premium_until, is_suspended")
      .eq("id", authUser.id)
      .maybeSingle();
    if (error) {
      console.error("Error actualizando el perfil:", error);
      return;
    }
    setAuthProfile(data ?? null);
  }, [authUser]);

  const loadSubscriptionStatus = useCallback(async () => {
    if (!authUser?.id) {
      setSubscriptionInfo(null);
      return;
    }
    setSubscriptionLoading(true);
    setSubscriptionError("");
    try {
      const { data, error } = await supabase.functions.invoke("mp-cancel-subscription", {
        body: { action: "status" },
      });
      if (error || !data?.success) {
        console.error("Error consultando suscripción:", error || data);
        setSubscriptionError(data?.error || "No se pudo consultar el estado de la suscripción.");
        return;
      }
      setSubscriptionInfo(data.subscription ?? null);
    } catch (error) {
      console.error("Error consultando suscripción:", error);
      setSubscriptionError("No se pudo consultar el estado de la suscripción.");
    } finally {
      setSubscriptionLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    if (!authUser?.id) {
      setSubscriptionInfo(null);
      return;
    }
    loadSubscriptionStatus();
  }, [authUser, loadSubscriptionStatus]);

  // Mercado Pago vuelve a estas rutas. La confirmación real siempre llega por webhook;
  // al regresar solo refrescamos los datos del perfil y la suscripción.
  useEffect(() => {
    if (!authUser?.id || !window.location.pathname.startsWith("/premium/")) return;
    refreshAuthProfile();
  }, [authUser, refreshAuthProfile]);

  const startPremiumCheckout = async (kind) => {
    if (!authUser) {
      setPremiumInfoOpen(false);
      openAuthModal("login");
      notify("Iniciá sesión para contratar FastQR Premium.", "info");
      return;
    }
    if (authProfile?.is_suspended) {
      notify("Tu cuenta está suspendida y no puede contratar Premium.", "error");
      return;
    }
    if (subscriptionBusy) return;
    setSubscriptionBusy(true);
    setSubscriptionError("");
    try {
      const functionName = kind === "subscription" ? "mp-create-subscription" : "mp-create-payment";

      // Obtener la sesión vigente y enviar explícitamente el JWT del usuario.
      // La Edge Function usa withSupabase({ auth: "user" }) y necesita este header.
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (sessionError || !accessToken) {
        const message = "Tu sesión no está disponible o venció. Cerrá sesión, volvé a ingresar e intentá nuevamente.";
        console.error("No se pudo obtener la sesión para iniciar el checkout:", sessionError);
        setSubscriptionError(message);
        notify(message, "error");
        return;
      }

      const { data, error } = await supabase.functions.invoke(functionName, {
        body: {},
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (error || !data?.success || !data?.checkout_url) {
        console.error(`Error invocando ${functionName}:`, error || data);
        let message = data?.error || error?.message || "No se pudo iniciar el pago.";
        if (error?.name === "FunctionsFetchError" || /Failed to send a request to the Edge Function/i.test(message)) {
          message = `No se pudo conectar con el servicio de pagos (${functionName}). Verificá que la Edge Function esté desplegada en el proyecto Supabase correcto y que la sesión siga activa. No se realizó ningún cobro.`;
        } else if (error?.name === "FunctionsRelayError") {
          message = `Supabase no pudo procesar la solicitud a ${functionName}. Revisá los registros de la función. No se realizó ningún cobro.`;
        }
        setSubscriptionError(message);
        notify(message, "error");
        return;
      }
      const formattedAmount = new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: data.currency || "ARS",
        maximumFractionDigits: 2,
      }).format(Number(data.amount));
      const paymentDescription = kind === "subscription"
        ? `Vas a autorizar una suscripción mensual de ${formattedAmount}. Mercado Pago podrá cobrar este importe de forma recurrente hasta que canceles la renovación.`
        : `Vas a realizar un pago único de ${formattedAmount} por 30 días de FastQR Premium.`;
      if (!window.confirm(`${paymentDescription}\\n\\n¿Querés continuar a Mercado Pago?`)) {
        notify("No se abrió Mercado Pago. El intento quedó pendiente y podrás retomarlo desde Premium.", "info");
        return;
      }
      window.location.assign(data.checkout_url);
    } catch (error) {
      console.error("Error iniciando checkout Premium:", error);
      const message = "Ocurrió un error al conectar con Mercado Pago. Intentá nuevamente.";
      setSubscriptionError(message);
      notify(message, "error");
    } finally {
      setSubscriptionBusy(false);
    }
  };

  const cancelPremiumSubscription = async () => {
    if (!window.confirm("¿Querés cancelar la renovación automática? Vas a conservar Premium hasta el final del período que ya pagaste.")) return;
    if (subscriptionBusy) return;
    setSubscriptionBusy(true);
    setSubscriptionError("");
    setSubscriptionNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("mp-cancel-subscription", {
        body: { action: "cancel" },
      });
      if (error || !data?.success) {
        const message = data?.error || error?.message || "No se pudo cancelar la renovación.";
        setSubscriptionError(message);
        notify(message, "error");
        return;
      }
      setSubscriptionNotice(data.message || "La renovación automática fue cancelada.");
      notify("Renovación automática cancelada.", "success");
      await loadSubscriptionStatus();
      await refreshAuthProfile();
    } catch (error) {
      console.error("Error cancelando Premium:", error);
      const message = "Ocurrió un error al cancelar la renovación.";
      setSubscriptionError(message);
      notify(message, "error");
    } finally {
      setSubscriptionBusy(false);
    }
  };

  const loadAdminPanel = useCallback(async () => {
    if (!authUser || !["ceo", "admin"].includes(authProfile?.role)) {
      setAdminError("No tenés permisos para acceder al panel administrativo.");
      setAdminUsers([]);
      setAdminStats(null);
      return;
    }

    setAdminLoading(true);
    setAdminError("");

    try {
      const listRequest = supabase.functions.invoke("admin-users", {
        body: { action: "list_users", limit: 50, offset: adminOffset }
      });

      const statsRequest = authProfile.role === "ceo"
        ? supabase.functions.invoke("admin-users", { body: { action: "stats" } })
        : Promise.resolve({ data: null, error: null });

      const [listResult, statsResult] = await Promise.all([listRequest, statsRequest]);

      if (listResult.error) throw listResult.error;
      if (!listResult.data?.success) {
        throw new Error(listResult.data?.error || "No se pudo cargar la lista de usuarios.");
      }

      if (statsResult.error) throw statsResult.error;
      if (authProfile.role === "ceo" && !statsResult.data?.success) {
        throw new Error(statsResult.data?.error || "No se pudieron cargar las estadísticas.");
      }

      setAdminUsers(listResult.data.users || []);
      setAdminTotal(listResult.data.pagination?.total || 0);
      setAdminStats(statsResult.data?.stats || null);
    } catch (panelError) {
      console.error("Error cargando el panel administrativo:", panelError);
      setAdminError(panelError.message || "No se pudo cargar el panel administrativo.");
    } finally {
      setAdminLoading(false);
    }
  }, [authUser, authProfile, adminOffset]);

  const loadPremiumGrants = useCallback(async () => {
    if (!authUser || authProfile?.role !== "ceo") return;
    setPremiumGrantsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "list_premium_grants", limit: 50, offset: 0 }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "No se pudo cargar el historial de concesiones.");
      setPremiumGrants(data.grants || []);
      setPremiumGrantsTotal(data.pagination?.total || 0);
    } catch (error) {
      setGrantError(error.message || "No se pudo cargar el historial de concesiones.");
    } finally {
      setPremiumGrantsLoading(false);
    }
  }, [authUser, authProfile?.role]);

  const grantPremiumDays = async (event) => {
    event.preventDefault();
    if (authProfile?.role !== "ceo") return;
    const days = Number(grantDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      setGrantError("Ingresá una cantidad entera entre 1 y 3650 días.");
      return;
    }
    if (!grantEmail.trim()) {
      setGrantError("Ingresá el correo de la cuenta destinataria.");
      return;
    }
    if (!window.confirm(`¿Conceder ${days} días Premium a ${grantEmail.trim()}? Los días se acumularán al vencimiento vigente.`)) return;
    setGrantBusy(true);
    setGrantError("");
    setGrantNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "grant_premium_days", email: grantEmail.trim(), days }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "No se pudieron conceder los días Premium.");
      setGrantNotice(`Se concedieron ${days} días Premium a ${data.target?.email || grantEmail.trim()}. Nuevo vencimiento: ${new Date(data.grant.premium_until).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })}.`);
      setGrantEmail("");
      await Promise.all([loadPremiumGrants(), loadAdminPanel()]);
      await loadAuditLogs();
    } catch (error) {
      setGrantError(error.message || "No se pudieron conceder los días Premium.");
    } finally {
      setGrantBusy(false);
    }
  };

  const removePremiumDays = async (event) => {
    event.preventDefault();
    if (authProfile?.role !== "ceo") return;
    const days = Number(removeDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      setRemoveError("Ingresá una cantidad entera entre 1 y 3650 días.");
      return;
    }
    if (!grantEmail.trim()) {
      setRemoveError("Ingresá el correo de la cuenta destinataria.");
      return;
    }
    if (!window.confirm(`¿Quitar ${days} días Premium a ${grantEmail.trim()}? Esta acción adelantará el vencimiento y, si corresponde, quitará el plan Premium.`)) return;
    setRemoveBusy(true);
    setRemoveError("");
    setRemoveNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "remove_premium_days", email: grantEmail.trim(), days }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "No se pudieron quitar los días Premium.");
      const newUntil = data.adjustment?.premium_until;
      setRemoveNotice(newUntil && new Date(newUntil).getTime() > Date.now()
        ? `Se quitaron ${days} días Premium a ${data.target?.email || grantEmail.trim()}. Nuevo vencimiento: ${new Date(newUntil).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })}.`
        : `Se quitaron ${days} días Premium a ${data.target?.email || grantEmail.trim()}. La cuenta quedó en el plan Estándar.`);
      if (data.warning) setRemoveNotice((current) => `${current} ${data.warning}`);
      await Promise.all([loadAdminPanel(), loadAuditLogs()]);
    } catch (error) {
      setRemoveError(error.message || "No se pudieron quitar los días Premium.");
    } finally {
      setRemoveBusy(false);
    }
  };

  const loadAuditLogs = useCallback(async () => {
    if (!authUser || authProfile?.role !== "ceo") {
      setAuditLogs([]);
      setAuditTotal(0);
      setAuditError("El registro de auditoría está disponible únicamente para el CEO.");
      return;
    }

    setAuditLoading(true);
    setAuditError("");
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "audit_logs", limit: 25, offset: auditOffset }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "No se pudo cargar el registro de auditoría.");
      setAuditLogs(data.logs || []);
      setAuditTotal(data.pagination?.total || 0);
    } catch (error) {
      console.error("Error al cargar auditoría:", error);
      setAuditError(error.message || "No se pudo cargar el registro de auditoría.");
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
  }, [authUser, authProfile, auditOffset]);

  // Solo el CEO puede promover o quitar administradores. El servidor vuelve a validar el permiso.
  const changeUserRole = async (targetUser) => {
    if (authProfile?.role !== "ceo" || !targetUser?.id || targetUser.role === "ceo") return;
    if (targetUser.id === authUser?.id) {
      setAdminError("No podés modificar tu propio rol.");
      return;
    }

    const nextRole = targetUser.role === "admin" ? "user" : "admin";
    const actionLabel = nextRole === "admin" ? "promover a ADMIN" : "quitar el rol ADMIN";
    const confirmed = window.confirm(
      `¿Querés ${actionLabel} a ${targetUser.full_name || targetUser.email || "esta cuenta"}?`
    );
    if (!confirmed) return;

    setAdminActionBusy(targetUser.id);
    setAdminError("");
    setAdminNotice("");

    try {
      const { data, error: actionError } = await supabase.functions.invoke("admin-users", {
        body: {
          action: "change_role",
          targetUserId: targetUser.id,
          newRole: nextRole
        }
      });

      if (actionError) throw actionError;
      if (!data?.success) {
        throw new Error(data?.error || "No se pudo actualizar el rol de la cuenta.");
      }

      setAdminNotice(
        nextRole === "admin"
          ? "La cuenta ahora tiene permisos de ADMIN."
          : "La cuenta volvió al rol USER."
      );
      await loadAdminPanel();
      if (authProfile?.role === "ceo") await loadAuditLogs();
    } catch (actionError) {
      console.error("Error al cambiar el rol:", actionError);
      setAdminError(actionError.message || "No se pudo cambiar el rol.");
    } finally {
      setAdminActionBusy("");
    }
  };

  const setUserSuspension = async (targetUser) => {
    if (authProfile?.role !== "ceo" || !targetUser?.id || targetUser.role === "ceo") return;
    if (targetUser.id === authUser?.id) {
      setAdminError("No podés suspender tu propia cuenta.");
      return;
    }

    const suspend = !targetUser.is_suspended;
    const actionLabel = suspend ? "suspender" : "reactivar";
    const confirmed = window.confirm(
      `¿Querés ${actionLabel} la cuenta ${targetUser.full_name || targetUser.email || "seleccionada"}? ${suspend ? "La persona no podrá iniciar sesión ni acceder a sus datos." : "La persona podrá volver a iniciar sesión."}`
    );
    if (!confirmed) return;

    setAdminActionBusy(targetUser.id);
    setAdminError("");
    setAdminNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "set_suspension", targetUserId: targetUser.id, suspend }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "No se pudo actualizar el estado de la cuenta.");
      setAdminNotice(suspend ? "La cuenta fue suspendida." : "La cuenta fue reactivada.");
      if (data.auditLogged === false) {
        setAdminNotice((current) => `${current} Atención: no se pudo guardar el registro de auditoría.`);
      }
      await loadAdminPanel();
      await loadAuditLogs();
    } catch (actionError) {
      console.error("Error al cambiar la suspensión:", actionError);
      setAdminError(actionError.message || "No se pudo cambiar el estado de la cuenta.");
    } finally {
      setAdminActionBusy("");
    }
  };

  useEffect(() => {
    if (activePage === "admin") {
      loadAdminPanel();
      if (authProfile?.role === "ceo") {
        loadAuditLogs();
        loadPremiumGrants();
      }
    }
  }, [activePage, loadAdminPanel, loadAuditLogs, loadPremiumGrants, authProfile?.role]);

  const openAuthModal = (mode = "login") => {
    setAuthMode(mode);
    setAuthError("");
    setAuthMessage("");
    setAuthPassword("");
    setAuthModalOpen(true);
    setNavigationOpen(false);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
    setAuthError("");
    setAuthMessage("");
    setAuthPassword("");
  };

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setAuthError("");
    setAuthMessage("");
    setAuthBusy(true);

    try {
      if (authMode === "register") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: {
            data: { full_name: authName.trim() },
            emailRedirectTo: window.location.origin
          }
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setAuthMessage("Te enviamos un correo para verificar tu cuenta. Revisá tu bandeja de entrada y spam.");
        } else {
          setAuthMessage("¡Tu cuenta fue creada correctamente!");
          setAuthMode("account");
        }
      } else if (authMode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword
        });
        if (signInError) {
          const message = `${signInError.message || ""} ${signInError.code || ""}`.toLowerCase();
          if (message.includes("banned") || message.includes("user_banned")) {
            throw new Error("Esta cuenta está suspendida. Contactá al equipo de FastQR para solicitar ayuda.");
          }
          throw signInError;
        }
        setAuthMessage("¡Iniciaste sesión correctamente!");
        setAuthMode("account");
      } else if (authMode === "update-password") {
        const { error: updateError } = await supabase.auth.updateUser({ password: authPassword });
        if (updateError) throw updateError;
        setAuthMessage("Tu contraseña se actualizó correctamente.");
        setAuthMode("account");
      } else {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(authEmail.trim(), {
          redirectTo: window.location.origin
        });
        if (resetError) throw resetError;
        setAuthMessage("Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.");
      }
    } catch (submitError) {
      setAuthError(submitError.message || "No se pudo completar la operación. Intentá nuevamente.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    const cleanName = profileName.trim();
    if (!cleanName) {
      setProfileError("Ingresá un nombre para continuar.");
      setProfileNotice("");
      return;
    }
    if (cleanName.length > 100) {
      setProfileError("El nombre no puede superar los 100 caracteres.");
      setProfileNotice("");
      return;
    }

    setProfileSaving(true);
    setProfileError("");
    setProfileNotice("");
    try {
      const { error: metadataError } = await supabase.auth.updateUser({
        data: { full_name: cleanName }
      });
      if (metadataError) throw metadataError;

      const { error: profileUpdateError } = await supabase
        .from("profiles")
        .update({ full_name: cleanName })
        .eq("id", authUser.id);
      if (profileUpdateError) throw profileUpdateError;

      const { data, error: profileReadError } = await supabase
        .from("profiles")
        .select("id, email, full_name, plan, role, premium_until, is_suspended")
        .eq("id", authUser.id)
        .maybeSingle();
      if (profileReadError) throw profileReadError;
      setAuthProfile(data ?? { ...authProfile, full_name: cleanName });
      setProfileNotice("Tu nombre se actualizó correctamente.");
    } catch (error) {
      console.error("Error al actualizar el perfil:", error);
      setProfileError(error.message || "No se pudo actualizar tu nombre. Intentá nuevamente.");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleProfilePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordError("");
    setPasswordNotice("");
    if (newPassword.length < 8) {
      setPasswordError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError("Las contraseñas no coinciden.");
      return;
    }

    setPasswordSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setConfirmNewPassword("");
      setPasswordNotice("Tu contraseña se actualizó correctamente.");
    } catch (error) {
      setPasswordError(error.message || "No se pudo cambiar la contraseña. Volvé a iniciar sesión e intentá nuevamente.");
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError("");
    setAuthMessage("");
    setAuthBusy(true);

    try {
      const { error: googleError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin
        }
      });

      if (googleError) throw googleError;
    } catch (googleError) {
      setAuthError(
        googleError.message || "No se pudo iniciar sesión con Google. Intentá nuevamente."
      );
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    const { error: signOutError } = await supabase.auth.signOut();
    setAuthBusy(false);
    if (signOutError) {
      setAuthError(signOutError.message);
      return;
    }
    setAuthProfile(null);
    setQrResolution(1024);
    setTransparentBackground(false);
    setAuthMode("login");
    setAuthMessage("Cerraste sesión correctamente.");
  };

  const qrContainerRef = useRef(null);

  const qrCodeRef = useRef(null);
  const qrGenerationTokenRef = useRef(0);

  const smallDotsRef = useRef(false);

  // Tema visual: por defecto sigue la preferencia del sistema operativo.

  const [themePreference, setThemePreference] = useState(() => {

    try {

      return localStorage.getItem("fastqr-theme") || "system";

    } catch {

      return "system";

    }

  });

  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>

    window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false

  );

  const activeTheme = themePreference === "system"

    ? (systemPrefersDark ? "dark" : "light")

    : themePreference;

  useEffect(() => {

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const updateSystemTheme = (event) => setSystemPrefersDark(event.matches);

    mediaQuery.addEventListener?.("change", updateSystemTheme);

    return () => mediaQuery.removeEventListener?.("change", updateSystemTheme);

  }, []);

  useEffect(() => {

    document.documentElement.dataset.theme = activeTheme;

    document.documentElement.style.colorScheme = activeTheme;

    try {

      localStorage.setItem("fastqr-theme", themePreference);

    } catch {

      // La aplicación sigue funcionando aunque el navegador bloquee el almacenamiento.

    }

  }, [activeTheme, themePreference]);

  const HISTORY_STORAGE_KEY = "fastqr-qr-history-v1";

  const readLocalHistory = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved.slice(0, 10) : [];
    } catch {
      return [];
    }
  };

  useEffect(() => {
    let active = true;
    setHistoryError("");
    if (!authUser) {
      setHistoryItems(readLocalHistory());
      setHistoryBusy(false);
      return () => { active = false; };
    }

    setHistoryBusy(true);
    supabase
      .from("qr_history")
      .select("id, name, qr_type, content, design, created_at")
      .eq("user_id", authUser.id)
      .order("created_at", { ascending: false })
      .limit(10)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          setHistoryError("No pudimos cargar tu historial. " + queryError.message);
          setHistoryItems([]);
        } else {
          setHistoryItems(data || []);
        }
        setHistoryBusy(false);
      });
    return () => { active = false; };
  }, [authUser]);

  const [qrType, setQrType] = useState("url");

  const [content, setContent] = useState("");

  const [color, setColor] = useState("#171717");

  // Personalización del color del QR

  const [qrColorMode, setQrColorMode] = useState("solid");

  const [qrGradientType, setQrGradientType] = useState("linear");

  const [qrGradientColor1, setQrGradientColor1] = useState("#f97316");

  const [qrGradientColor2, setQrGradientColor2] = useState("#7c3aed");

  const [qrGradientRotation, setQrGradientRotation] = useState("0");

  // Personalización del fondo

  const [backgroundColor, setBackgroundColor] = useState("#ffffff");

  const [backgroundMode, setBackgroundMode] = useState("solid");

  const [backgroundGradientType, setBackgroundGradientType] = useState("linear");

  const [backgroundGradientColor1, setBackgroundGradientColor1] = useState("#ffffff");

  const [backgroundGradientColor2, setBackgroundGradientColor2] = useState("#fed7aa");

  const [backgroundGradientRotation, setBackgroundGradientRotation] = useState("0");

  const [dotStyle, setDotStyle] = useState("square");

  const [cornerSquareStyle, setCornerSquareStyle] = useState("square");

  const [cornerDotStyle, setCornerDotStyle] = useState("square");

  const [generated, setGenerated] = useState(false);

  // Calidad de salida del QR. La vista previa se adapta visualmente al espacio disponible.
  const [qrResolution, setQrResolution] = useState(1024);
  const [transparentBackground, setTransparentBackground] = useState(false);

  const [currentTime, setCurrentTime] = useState(() => Date.now());

  useEffect(() => {
    const clock = window.setInterval(() => setCurrentTime(Date.now()), 30000);
    return () => window.clearInterval(clock);
  }, []);

  const isPremiumActive =
    (authProfile?.plan === "premium" &&
      (!authProfile?.premium_until || new Date(authProfile.premium_until).getTime() > currentTime)) ||
    ["ceo", "admin"].includes(authProfile?.role);

  const [premiumInfoOpen, setPremiumInfoOpen] = useState(false);
  const openPremiumInfo = () => setPremiumInfoOpen(true);

  const [loading, setLoading] = useState(false);
  const [qrSuccessVisible, setQrSuccessVisible] = useState(false);

  const [error, setError] = useState("");

  // Logo opcional que se coloca en el centro del código QR.
  const logoInputRef = useRef(null);
  const [logoData, setLogoData] = useState("");
  const [logoForQr, setLogoForQr] = useState("");
  const [logoFileName, setLogoFileName] = useState("");
  const [logoSize, setLogoSize] = useState(25);
  const [logoWhiteBackground, setLogoWhiteBackground] = useState(true);
  const [logoError, setLogoError] = useState("");

  useEffect(() => {
    if (isPremiumActive) return;
    if (qrColorMode === "gradient") setQrColorMode("solid");
    if (backgroundMode === "gradient") setBackgroundMode("solid");
    if (logoForQr) {
      setLogoForQr("");
      setLogoData("");
      setLogoFileName("");
    }
  }, [isPremiumActive, qrColorMode, backgroundMode, logoForQr]);

  const getLibraryDotStyle = useCallback(
    (style) => (style === "small-dots" ? "dots" : style),
    []
  );

  const createGradient = useCallback((type, color1, color2, rotation) => ({
    type,
    rotation: type === "linear" ? (Number(rotation) * Math.PI) / 180 : 0,
    colorStops: [
      { offset: 0, color: color1 },
      { offset: 1, color: color2 }
    ]
  }), []);

  const getDesignOptions = useCallback(() => {

    const qrColorOptions =

      qrColorMode === "gradient"

        ? {

            gradient: createGradient(

              qrGradientType,

              qrGradientColor1,

              qrGradientColor2,

              qrGradientRotation

            )

          }

        : { color, gradient: undefined };

    const backgroundOptions = transparentBackground
      ? { color: "rgba(0, 0, 0, 0)", gradient: undefined }
      : backgroundMode === "gradient"
        ? {
            gradient: createGradient(
              backgroundGradientType,
              backgroundGradientColor1,
              backgroundGradientColor2,
              backgroundGradientRotation
            )
          }
        : { color: backgroundColor, gradient: undefined };

    return {

      dotsOptions: {

        ...qrColorOptions,

        type: getLibraryDotStyle(dotStyle)

      },

      cornersSquareOptions: {

        ...qrColorOptions,

        type: cornerSquareStyle

      },

      cornersDotOptions: {

        ...qrColorOptions,

        type: cornerDotStyle

      },

      image: logoForQr || undefined,

      imageOptions: {
        hideBackgroundDots: true,
        imageSize: logoSize / 100,
        margin: 6,
        crossOrigin: "anonymous"
      },

      backgroundOptions

    };
  }, [
    qrColorMode,
    qrGradientType,
    qrGradientColor1,
    qrGradientColor2,
    qrGradientRotation,
    color,
    backgroundMode,
    backgroundGradientType,
    backgroundGradientColor1,
    backgroundGradientColor2,
    backgroundGradientRotation,
    backgroundColor,
    transparentBackground,
    dotStyle,
    cornerSquareStyle,
    cornerDotStyle,
    logoForQr,
    logoSize,
    createGradient,
    getLibraryDotStyle
  ]);

  useEffect(() => {

    const qr = new QRCodeStyling({

      width: 1024,

      height: 1024,

      type: "canvas",

      data: "",

      margin: 8,

      qrOptions: {

        errorCorrectionLevel: "H"

      },

      dotsOptions: {

        color: "#171717",

        type: "square"

      },

      cornersSquareOptions: {

        color: "#171717",

        type: "square"

      },

      cornersDotOptions: {

        color: "#171717",

        type: "square"

      },

      backgroundOptions: {

        color: "#ffffff"

      }

    });

    qrCodeRef.current = qr;

    // Reduce el tamaño de los círculos del cuerpo del QR.

    // No modifica los tres patrones de posicionamiento de las esquinas.

    qr.applyExtension((svg) => {

      if (!smallDotsRef.current) return;

      const dotClipPaths = svg.querySelectorAll(

        'clipPath[id^="clip-path-dot-color-"]'

      );

      dotClipPaths.forEach((clipPath) => {

        clipPath.querySelectorAll("circle").forEach((circle) => {

          const currentRadius = Number(circle.getAttribute("r"));

          if (!Number.isFinite(currentRadius)) return;

          circle.setAttribute("r", String(currentRadius * 0.72));

        });

      });

    });

    const qrContainer = qrContainerRef.current;

    if (qrContainer) {
      qr.append(qrContainer);
    }

    return () => {
      if (qrContainer) {
        qrContainer.innerHTML = "";
      }

      qrCodeRef.current = null;

    };

  }, []);




  const types = [

    { id: "url", name: "Página web / Enlace", icon: Link },

    { id: "whatsapp", name: "WhatsApp", icon: MessageCircle }

  ];

  const getQRData = () => {

    if (qrType === "whatsapp") {

      const phone = content.replace(/\D/g, "");

      if (phone.length < 8 || phone.length > 15) {

        throw new Error("Ingresá un número de WhatsApp válido con código de país.");

      }

      return `https://wa.me/${phone}`;

    }

    const value = content.trim();

    try {

      const parsedUrl = new URL(value);

      if (!["http:", "https:"].includes(parsedUrl.protocol)) {

        throw new Error();

      }

      if (!parsedUrl.hostname.includes(".")) {

        throw new Error();

      }

      return value;

    } catch {

      throw new Error("Ingresá una dirección web válida, comenzando con https://");

    }

  };

  // Generación automática: evita resultados fuera de orden y confirma el render real.
  useEffect(() => {
    const token = ++qrGenerationTokenRef.current;
    let ready = false;
    let successTimer = null;

    setQrSuccessVisible(false);

    if (!qrCodeRef.current) return undefined;

    if (!content.trim()) {
      setGenerated(false);
      setLoading(false);
      setError("");
      return undefined;
    }

    let data;
    try {
      data = getQRData();
    } catch (validationError) {
      setGenerated(false);
      setLoading(false);
      setError(validationError.message || "Revisá el contenido ingresado.");
      return undefined;
    }

    setError("");
    setLoading(true);
    setGenerated(false);

    const timer = window.setTimeout(async () => {
      try {
        const qr = qrCodeRef.current;
        if (!qr || token !== qrGenerationTokenRef.current) return;

        smallDotsRef.current = dotStyle === "small-dots";
        qr.update({
          width: qrResolution,
          height: qrResolution,
          data,
          ...getDesignOptions()
        });

        // Confirmamos que qr-code-styling produjo una imagen válida.
        const renderedBlob = await qr.getRawData("png");
        if (!(renderedBlob instanceof Blob) || renderedBlob.size === 0) {
          throw new Error("No se pudo preparar la imagen del código QR.");
        }
        if (token !== qrGenerationTokenRef.current) return;

        ready = true;
        setLoading(false);
        setError("");
        // El check se muestra brevemente antes de revelar la previsualización.
        setQrSuccessVisible(true);
        successTimer = window.setTimeout(() => {
          if (token !== qrGenerationTokenRef.current) return;
          setQrSuccessVisible(false);
          setGenerated(true);
        }, 480);
      } catch (generationError) {
        if (token !== qrGenerationTokenRef.current) return;
        setGenerated(false);
        setLoading(false);
        setQrSuccessVisible(false);
        setError(generationError.message || "No se pudo actualizar el código QR.");
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      if (successTimer !== null) window.clearTimeout(successTimer);
      if (!ready && token === qrGenerationTokenRef.current) {
        qrGenerationTokenRef.current += 1;
      }
    };
  }, [
    qrType,
    content,
    color,
    qrColorMode,
    qrGradientType,
    qrGradientColor1,
    qrGradientColor2,
    qrGradientRotation,
    backgroundColor,
    backgroundMode,
    backgroundGradientType,
    backgroundGradientColor1,
    backgroundGradientColor2,
    backgroundGradientRotation,
    transparentBackground,
    dotStyle,
    cornerSquareStyle,
    cornerDotStyle,
    logoForQr,
    logoSize,
    qrResolution,
    getDesignOptions
  ]);

  const buildHistoryDesign = () => ({
    color,
    qrColorMode,
    qrGradientType,
    qrGradientColor1,
    qrGradientColor2,
    qrGradientRotation,
    backgroundColor,
    backgroundMode,
    backgroundGradientType,
    backgroundGradientColor1,
    backgroundGradientColor2,
    backgroundGradientRotation,
    dotStyle,
    cornerSquareStyle,
    cornerDotStyle,
    logoForQr,
    logoData,
    logoFileName,
    logoSize,
    logoWhiteBackground
  });

  const saveQrToHistory = async () => {
    const label = qrType === "whatsapp"
      ? `WhatsApp ${content.trim()}`
      : (content.trim().replace(/^https?:\/\//, "").split(/[/?#]/)[0] || "Página web");
    const item = {
      name: label.slice(0, 100),
      qr_type: qrType,
      content: content.trim(),
      design: buildHistoryDesign()
    };

    if (authUser) {
      const { error: insertError } = await supabase.from("qr_history").insert({
        user_id: authUser.id,
        ...item
      });
      if (insertError) throw insertError;
      const { data, error: fetchError } = await supabase
        .from("qr_history")
        .select("id, name, qr_type, content, design, created_at")
        .eq("user_id", authUser.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (fetchError) throw fetchError;
      setHistoryItems(data || []);
    } else {
      const localItem = { ...item, id: crypto.randomUUID(), created_at: new Date().toISOString() };
      const updated = [localItem, ...readLocalHistory()].slice(0, 10);
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      setHistoryItems(updated);
    }
    setHistoryNotice("QR guardado en Mis QR.");
  };



  const prepareLogoImage = (source, withWhiteBackground) => {
    return new Promise((resolve, reject) => {
      const image = new Image();

      image.onload = () => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");

        if (!context) {
          reject(new Error("No se pudo procesar la imagen."));
          return;
        }

        canvas.width = 512;
        canvas.height = 512;

        if (withWhiteBackground) {
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
        }

        const padding = withWhiteBackground ? 76 : 12;
        const availableSize = canvas.width - padding * 2;
        const scale = Math.min(
          availableSize / image.width,
          availableSize / image.height
        );
        const width = image.width * scale;
        const height = image.height * scale;
        const x = (canvas.width - width) / 2;
        const y = (canvas.height - height) / 2;

        context.drawImage(image, x, y, width, height);
        resolve(canvas.toDataURL("image/png"));
      };

      image.onerror = () => reject(new Error("No se pudo leer esa imagen."));
      image.src = source;
    });
  };

  const handleLogoUpload = async (event) => {
    if (!isPremiumActive) {
      event.target.value = "";
      openPremiumInfo();
      return;
    }
    const file = event.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/svg+xml"];
    if (!allowedTypes.includes(file.type)) {
      setLogoError("Usá una imagen PNG, JPG o SVG.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setLogoError("La imagen no puede superar los 5 MB.");
      event.target.value = "";
      return;
    }

    try {
      setLogoError("");
      const source = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("No se pudo cargar el archivo."));
        reader.readAsDataURL(file);
      });

      const preparedImage = await prepareLogoImage(source, logoWhiteBackground);
      setLogoData(source);
      setLogoForQr(preparedImage);
      setLogoFileName(file.name);
    } catch (uploadError) {
      setLogoError(uploadError.message || "No se pudo procesar el logo.");
    }
  };

  const toggleLogoWhiteBackground = async (checked) => {
    setLogoWhiteBackground(checked);
    if (!logoData) return;

    try {
      const preparedImage = await prepareLogoImage(logoData, checked);
      setLogoForQr(preparedImage);
    } catch {
      setLogoError("No se pudo actualizar el fondo del logo.");
    }
  };

  const removeLogo = () => {
    setLogoData("");
    setLogoForQr("");
    setLogoFileName("");
    setLogoError("");
    if (logoInputRef.current) logoInputRef.current.value = "";
  };

  const downloadQR = () => {
    if (!generated || !qrCodeRef.current) return;

    // Defensa adicional en la interfaz: nunca permitir exportar una calidad bloqueada.
    const allowedResolution = isPremiumActive ? 2048 : 1024;
    const exportResolution = Math.min(qrResolution, allowedResolution);
    const exportTransparent = isPremiumActive && transparentBackground;

    qrCodeRef.current.update({
      width: exportResolution,
      height: exportResolution,
      ...getDesignOptions(),
      backgroundOptions: exportTransparent
        ? { color: "rgba(0, 0, 0, 0)", gradient: undefined }
        : getDesignOptions().backgroundOptions
    });

    qrCodeRef.current.download({
      name: "FastQR",
      extension: "png"
    });
    notify("Código QR descargado correctamente.", "success");

    // El historial guarda las versiones que el usuario decide descargar,
    // no cada cambio intermedio de la previsualización.
    saveQrToHistory().catch((historySaveError) => {
      setHistoryNotice("");
      const message = "El QR se descargó, pero no pudimos guardarlo en el historial: " +
        (historySaveError.message || "error desconocido");
      setError(message);
      notify(message, "warning");
    });
  };

  const updateContent = (value) => {

    setContent(value);

    setGenerated(false);

    setError("");

  };

  const changeType = (type) => {

    setQrType(type);

    setContent("");

    setGenerated(false);

    setError("");

  };

  const deleteHistoryItem = async (itemId) => {
    setHistoryError("");
    if (authUser) {
      const { error: deleteError } = await supabase
        .from("qr_history")
        .delete()
        .eq("id", itemId)
        .eq("user_id", authUser.id);
      if (deleteError) {
        setHistoryError("No se pudo eliminar el QR: " + deleteError.message);
        return;
      }
      setHistoryItems((items) => items.filter((item) => item.id !== itemId));
    } else {
      const updated = readLocalHistory().filter((item) => item.id !== itemId);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
        setHistoryItems(updated);
      } catch {
        setHistoryError("No se pudo actualizar el historial de este navegador.");
      }
    }
  };

  const clearHistory = async () => {
    if (!window.confirm("¿Querés eliminar todos los QR de tu historial? Esta acción no se puede deshacer.")) return;
    setHistoryError("");
    if (authUser) {
      const { error: deleteError } = await supabase.from("qr_history").delete().eq("user_id", authUser.id);
      if (deleteError) {
        setHistoryError("No se pudo vaciar el historial: " + deleteError.message);
        return;
      }
    } else {
      try { localStorage.removeItem(HISTORY_STORAGE_KEY); }
      catch { setHistoryError("No se pudo vaciar el historial del navegador."); return; }
    }
    setHistoryItems([]);
  };

  const restoreHistoryItem = (item) => {
    const design = item.design || {};
    setQrType(item.qr_type || "url");
    setContent(item.content || "");
    if (design.color) setColor(design.color);
    if (design.qrColorMode) setQrColorMode(design.qrColorMode);
    if (design.qrGradientType) setQrGradientType(design.qrGradientType);
    if (design.qrGradientColor1) setQrGradientColor1(design.qrGradientColor1);
    if (design.qrGradientColor2) setQrGradientColor2(design.qrGradientColor2);
    if (design.qrGradientRotation !== undefined) setQrGradientRotation(design.qrGradientRotation);
    if (design.backgroundColor) setBackgroundColor(design.backgroundColor);
    if (design.backgroundMode) setBackgroundMode(design.backgroundMode);
    if (design.backgroundGradientType) setBackgroundGradientType(design.backgroundGradientType);
    if (design.backgroundGradientColor1) setBackgroundGradientColor1(design.backgroundGradientColor1);
    if (design.backgroundGradientColor2) setBackgroundGradientColor2(design.backgroundGradientColor2);
    if (design.backgroundGradientRotation !== undefined) setBackgroundGradientRotation(design.backgroundGradientRotation);
    if (design.dotStyle) setDotStyle(design.dotStyle);
    if (design.cornerSquareStyle) setCornerSquareStyle(design.cornerSquareStyle);
    if (design.cornerDotStyle) setCornerDotStyle(design.cornerDotStyle);
    setLogoForQr(design.logoForQr || "");
    setLogoData(design.logoData || "");
    setLogoFileName(design.logoFileName || "");
    setLogoSize(design.logoSize ?? 25);
    setLogoWhiteBackground(design.logoWhiteBackground ?? true);
    setGenerated(false);
    setError("");
    setHistoryNotice("Configuración recuperada. La vista previa se actualizará automáticamente.");
    navigateToPage("home");
  };

  const navigateToPage = (page) => {
    setActivePage(page);
    closeNavigationMenu();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleContactSubmit = (event) => {
    event.preventDefault();
    const subject = `[FastQR] ${contactSubject}`;
    const body = [`Nombre: ${contactName.trim()}`, `Correo de respuesta: ${contactEmail.trim()}`, "", contactMessage.trim()].join("\\n");
    window.location.href = `mailto:fastqr.support@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (

    <div className="app">

      <div className="notification-stack" aria-live="polite" aria-atomic="false">
        {notifications.map((item) => {
          const Icon = item.type === "success" ? CheckCircle2 : item.type === "error" ? AlertCircle : item.type === "warning" ? AlertTriangle : Info;
          return (
            <div className={`app-notification notification-${item.type}`} key={item.id} role={item.type === "error" ? "alert" : "status"}>
              <Icon size={20} className="notification-icon" />
              <p>{item.message}</p>
              <button type="button" className="notification-dismiss" onClick={() => dismissNotification(item.id)} aria-label="Cerrar notificación"><X size={16} /></button>
            </div>
          );
        })}
      </div>

      <header className="header">

        <a href="#top" className="logo" onClick={(event) => { event.preventDefault(); navigateToPage("home"); }}>

          <QrCode size={27} strokeWidth={2.5} />

          <span>

            Fast<span>QR</span>

          </span>

        </a>

        <nav className="primary-tools-nav" aria-label="Herramientas principales">
          <button type="button" className={`primary-tool-link ${activePage === "home" ? "active" : ""}`} onClick={() => navigateToPage("home")}>
            <QrCode size={17} />
            <span>Generador QR</span>
          </button>
          <button type="button" className={`primary-tool-link ${activePage === "shortener" ? "active" : ""}`} onClick={() => navigateToPage("shortener")}>
            <Link size={17} />
            <span>Enlaces</span>
          </button>
        </nav>

        <div className="header-actions">

          {authUser && (
            <button
              type="button"
              className={`plan-identity-button ${authProfile?.role === "ceo" ? "plan-ceo" : isPremiumActive ? "plan-premium" : "plan-standard"}`}
              onClick={openPremiumInfo}
              aria-label={authProfile?.role === "ceo" ? "Cuenta CEO" : isPremiumActive ? "Ver estado Premium" : "Conocer Premium"}
              title={authProfile?.role === "ceo" ? "Cuenta CEO" : isPremiumActive ? "Cuenta Premium" : "Conocé Premium"}
            >
              <QrCode size={19} strokeWidth={2.3} />
            </button>
          )}

          <div className="navigation-menu-wrap" ref={navigationWrapRef}>

            <button

              type="button"

              className={`navigation-toggle ${navigationOpen ? "active" : ""}`}

              onClick={toggleNavigationMenu}

              aria-expanded={navigationOpen}

              aria-controls="navigation-panel"

              aria-label={navigationOpen ? "Cerrar menú de usuario" : "Abrir menú de usuario"}

            >
              {authUser ? (
                <>
                  <span className="user-avatar">
                    {(profileName || authUser.email || "U").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}
                  </span>
                  <span className="user-menu-name">{profileName || authUser.email?.split("@")[0] || "Mi cuenta"}</span>
                  <ChevronUp className={`navigation-chevron ${navigationOpen ? "is-open" : ""}`} size={16} aria-hidden="true" />
                </>
              ) : (
                <>
                  <UserRound size={18} />
                  <span>Ingresar</span>
                  <ChevronUp className={`navigation-chevron ${navigationOpen ? "is-open" : ""}`} size={16} aria-hidden="true" />
                </>
              )}

            </button>

            {(navigationOpen || navigationClosing) && (

              <div className={`navigation-panel ${navigationClosing ? "closing" : ""}`} id="navigation-panel" aria-hidden={navigationClosing}>

                <button
                  type="button"
                  className="navigation-account-item"
                  onClick={() => {
                    if (authUser) {
                      navigateToPage("profile");
                    } else {
                      openAuthModal("login");
                      closeNavigationMenu();
                    }
                  }}
                >
                  <UserRound size={17} />
                  <span>{authUser ? "Mi cuenta" : "Ingresar"}</span>
                </button>

                <div className="navigation-panel-divider" />
                <span className="navigation-panel-title">Herramientas</span>

                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "home" ? "active" : ""}`}
                  onClick={() => navigateToPage("home")}
                >
                  <QrCode size={17} />
                  <span>Generador QR</span>
                </button>

                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "shortener" ? "active" : ""}`}
                  onClick={() => navigateToPage("shortener")}
                >
                  <Link size={17} />
                  <span>Enlaces</span>
                </button>

                <div className="navigation-panel-divider" />
                <span className="navigation-panel-title">Mi espacio</span>
                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "history" ? "active" : ""}`}
                  onClick={() => navigateToPage("history")}
                >
                  <History size={17} />
                  <span>Mis QR</span>
                </button>

                {["ceo", "admin"].includes(authProfile?.role) && (
                  <>
                    <div className="navigation-panel-divider" />
                    <span className="navigation-panel-title">Administración</span>
                    <button
                      type="button"
                      className={`navigation-account-item ${activePage === "admin" ? "active" : ""}`}
                      onClick={() => navigateToPage("admin")}
                    >
                      <ShieldCheck size={17} />
                      <span>Panel administrativo</span>
                    </button>
                  </>
                )}


              </div>

            )}

          </div>

        </div>

      </header>

      {authModalOpen && (
        <div className="auth-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAuthModal(); }}>
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
            <button type="button" className="auth-modal-close" onClick={closeAuthModal} aria-label="Cerrar ventana">
              <X size={19} />
            </button>

            <div className="auth-modal-brand"><QrCode size={28} /><span>Fast<span>QR</span></span></div>

            {authMode === "account" ? (
              <>
                <h2 id="auth-modal-title">Mi cuenta</h2>
                <p className="auth-modal-description">Administrá tu sesión y consultá tu plan.</p>
                <div className="auth-account-card">
                  <div className="auth-avatar"><User size={22} /></div>
                  <div className="auth-account-details">
                    <strong>{authProfile?.full_name || authUser?.user_metadata?.full_name || "Usuario FastQR"}</strong>
                    <span>{authUser?.email}</span>
                    <small>
                      {authProfile?.role === "ceo"
                        ? "CEO · "
                        : authProfile?.role === "admin"
                          ? "ADMIN · "
                          : ""}
                      Plan {authProfile?.plan === "premium" ? "Premium" : "Estándar"}
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  className="auth-submit-button profile-open-button"
                  onClick={() => { closeAuthModal(); navigateToPage("profile"); }}
                >
                  <UserRound size={17} /> Administrar mi perfil
                </button>
                {authError && <p className="auth-feedback error" role="alert">{authError}</p>}
                {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
                <button type="button" className="auth-submit-button auth-signout-button" onClick={handleSignOut} disabled={authBusy}>
                  <LogOut size={17} /> {authBusy ? "Cerrando sesión..." : "Cerrar sesión"}
                </button>
              </>
            ) : (
              <>
                <h2 id="auth-modal-title">
                  {authMode === "register" ? "Crear tu cuenta" : authMode === "forgot" ? "Recuperar contraseña" : authMode === "update-password" ? "Elegir nueva contraseña" : "Iniciar sesión"}
                </h2>
                <p className="auth-modal-description">
                  {authMode === "register" ? "Registrate gratis y empezá a disfrutar de FastQR." : authMode === "forgot" ? "Te enviaremos un enlace para restablecer tu contraseña." : authMode === "update-password" ? "Ingresá una contraseña nueva para tu cuenta." : "Ingresá a tu cuenta para continuar con FastQR."}
                </p>

                {(authMode === "login" || authMode === "register") && (
                  <>
                    <button
                      type="button"
                      className="auth-google-button"
                      onClick={handleGoogleSignIn}
                      disabled={authBusy}
                    >
                      <svg viewBox="0 0 48 48" aria-hidden="true">
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 4)"/>
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.17l7.65 5.94c4.46-4.12 7.12-10.18 7.12-17.58Z"/>
                        <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z" transform="translate(0 4)"/>
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.87l-7.65-5.94c-2.12 1.42-4.83 2.26-8.25 2.26-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
                      </svg>
                      {authBusy ? "Conectando..." : "Continuar con Google"}
                    </button>
                    <div className="auth-divider"><span>o continuar con correo</span></div>
                  </>
                )}

                <form className="auth-form" onSubmit={handleAuthSubmit}>
                  {authMode === "register" && (
                    <label className="auth-field">
                      <span>Nombre</span>
                      <div className="auth-input-wrap"><User size={17} /><input type="text" value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder="Tu nombre" autoComplete="name" required minLength={2} /></div>
                    </label>
                  )}
                  <label className="auth-field">
                    <span>Correo electrónico</span>
                    <div className="auth-input-wrap"><Mail size={17} /><input type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="tu@email.com" autoComplete="email" required /></div>
                  </label>
                  {authMode !== "forgot" && (
                    <label className="auth-field">
                      <span>Contraseña</span>
                      <div className="auth-input-wrap"><Lock size={17} /><input type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="Mínimo 8 caracteres" autoComplete={authMode === "login" ? "current-password" : "new-password"} required minLength={8} /></div>
                    </label>
                  )}
                  {authMode === "login" && <button type="button" className="auth-text-button forgot-link" onClick={() => { setAuthMode("forgot"); setAuthError(""); setAuthMessage(""); }}>¿Olvidaste tu contraseña?</button>}
                  {authError && <p className="auth-feedback error" role="alert">{authError}</p>}
                  {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
                  <button type="submit" className="auth-submit-button" disabled={authBusy}>
                    {authBusy ? "Un momento..." : authMode === "register" ? "Crear cuenta" : authMode === "forgot" ? "Enviar enlace" : authMode === "update-password" ? "Guardar nueva contraseña" : "Iniciar sesión"}
                  </button>
                </form>

                <div className="auth-modal-switch">
                  {authMode === "register" ? <>¿Ya tenés cuenta? <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); setAuthMessage(""); }}>Iniciá sesión</button></> : authMode === "forgot" ? <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); setAuthMessage(""); }}>Volver a iniciar sesión</button> : authMode === "update-password" ? null : <>¿Todavía no tenés cuenta? <button type="button" onClick={() => { setAuthMode("register"); setAuthError(""); setAuthMessage(""); }}>Registrate</button></>}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {activePage === "home" ? (
      <main className="main">

        <section className="intro">

          <span className="eyebrow">GENERADOR DE CÓDIGOS QR</span>

          <h1>Creá tu código QR.</h1>

          <p>Rápido, gratis y a tu manera.</p>

        </section>

        <section className="workspace">

          <div className="editor">

            <div className="section-heading">

              <h2>Personalizá tu QR</h2>


            </div>

            <div className="editor-scroll">

            <label className="field-label">Tipo de contenido</label>

            <div className="type-selector">

              {types.map((type) => {

                const Icon = type.icon;

                return (

                  <button

                    key={type.id}

                    className={`type-option ${qrType === type.id ? "selected" : ""}`}

                    onClick={() => changeType(type.id)}

                    type="button"

                  >

                    <Icon size={18} />

                    <span>{type.name}</span>

                  </button>

                );

              })}

            </div>

            <label className="field-label" htmlFor="qr-content">

              {qrType === "url" ? "Dirección de la página o enlace" : "Número de WhatsApp"}

            </label>

            <input

              id="qr-content"

              type="text"

              value={content}

              onChange={(e) => updateContent(e.target.value)}

              placeholder={qrType === "url" ? "https://fastqr.com.ar" : "5492641234567"}

            />

            {qrType === "whatsapp" && (

              <p className="field-help">

                Ingresá el número con código de país, sin espacios ni símbolos.

              </p>

            )}

            <ColorEditor

              id="qr-color"

              title="Color del código QR"

              mode={qrColorMode}

              onModeChange={setQrColorMode}

              solidColor={color}

              onSolidColorChange={setColor}

              gradientType={qrGradientType}

              onGradientTypeChange={setQrGradientType}

              gradientColor1={qrGradientColor1}

              onGradientColor1Change={setQrGradientColor1}

              gradientColor2={qrGradientColor2}

              onGradientColor2Change={setQrGradientColor2}

              rotation={qrGradientRotation}

              onRotationChange={setQrGradientRotation}

              isPremiumActive={isPremiumActive}
              onPremiumClick={openPremiumInfo}
              onReset={() => {

                setColor("#171717");

                setQrColorMode("solid");

                setQrGradientType("linear");

                setQrGradientColor1("#f97316");

                setQrGradientColor2("#7c3aed");

                setQrGradientRotation("0");

              }}

            />

            <ColorEditor

              id="background-color"

              title="Color de fondo"

              mode={backgroundMode}

              onModeChange={setBackgroundMode}

              solidColor={backgroundColor}

              onSolidColorChange={setBackgroundColor}

              gradientType={backgroundGradientType}

              onGradientTypeChange={setBackgroundGradientType}

              gradientColor1={backgroundGradientColor1}

              onGradientColor1Change={setBackgroundGradientColor1}

              gradientColor2={backgroundGradientColor2}

              onGradientColor2Change={setBackgroundGradientColor2}

              rotation={backgroundGradientRotation}

              onRotationChange={setBackgroundGradientRotation}

              isPremiumActive={isPremiumActive}
              onPremiumClick={openPremiumInfo}
              onReset={() => {

                setBackgroundColor("#ffffff");

                setBackgroundMode("solid");

                setBackgroundGradientType("linear");

                setBackgroundGradientColor1("#ffffff");

                setBackgroundGradientColor2("#fed7aa");

                setBackgroundGradientRotation("0");

              }}

            />

            <section className="qr-quality-settings" aria-labelledby="qr-quality-title">
              <div className="qr-quality-heading">
                <div>
                  <h3 id="qr-quality-title">Calidad de descarga</h3>
                  <p>La previsualización se actualiza con la resolución elegida.</p>
                </div>

              </div>

              <label className="qr-quality-field" htmlFor="qr-resolution">
                Resolución del código QR
                <select
                  id="qr-resolution"
                  value={qrResolution}
                  onChange={(event) => {
                    const nextResolution = Number(event.target.value);
                    if (nextResolution === 2048 && !isPremiumActive) return;
                    setQrResolution(nextResolution);
                  }}
                >
                  <option value={1024}>1024 × 1024 px · Estándar</option>
                  <option value={2048} disabled={!isPremiumActive}>2048 × 2048 px · Premium</option>
                </select>
              </label>
              {!isPremiumActive && (
                <button type="button" className="premium-inline-unlock" onClick={openPremiumInfo}>
                  <Crown size={13} /> Desbloquear 2048 px con Premium
                </button>
              )}

              <label
                className={`qr-transparent-option ${!isPremiumActive ? "locked" : ""}`}
                onClick={(event) => {
                  if (!isPremiumActive) {
                    event.preventDefault();
                    openPremiumInfo();
                  }
                }}
              >
                <input
                  type="checkbox"
                  checked={transparentBackground}
                  disabled={!isPremiumActive}
                  onChange={(event) => setTransparentBackground(event.target.checked)}
                />
                <span>
                  <strong>PNG con fondo transparente</strong>
                  <small>{isPremiumActive ? "Exporta el QR sin fondo." : "Disponible con Premium."}</small>
                </span>
                {!isPremiumActive && <span className="qr-locked-label">Premium</span>}
              </label>
              <p className="qr-quality-note">Tamaño seleccionado: {qrResolution} × {qrResolution} píxeles.</p>
            </section>

            <section className="logo-settings" aria-labelledby="logo-settings-title">
              <div className="logo-settings-heading">
                <div>
                  <h3 id="logo-settings-title">Logo en el centro</h3>
                  <p>Agregá tu marca o imagen al código QR.</p>
                </div>
                {logoForQr && (
                  <button className="logo-remove-button" type="button" onClick={removeLogo} aria-label="Quitar logo">
                    <X size={15} />
                    Quitar
                  </button>
                )}
              </div>

              {!isPremiumActive ? (
                <button type="button" className="premium-locked-card" onClick={openPremiumInfo}>
                  <span className="premium-lock-icon"><Crown size={19} /></span>
                  <span className="premium-lock-copy">
                    <strong>Logotipo personalizado</strong>
                    <small>Colocá tu marca en el centro del QR.</small>
                  </span>
                  <span className="premium-lock-action"><Lock size={14} /> Premium</span>
                </button>
              ) : (
                <>
                  <input
                    ref={logoInputRef}
                    className="logo-file-input"
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    onChange={handleLogoUpload}
                  />

              {logoForQr ? (
                <div className="logo-uploaded">
                  <img src={logoForQr} alt="Vista previa del logo" />
                  <div className="logo-uploaded-info">
                    <strong>Logo cargado</strong>
                    <span>{logoFileName}</span>
                    <button type="button" onClick={() => logoInputRef.current?.click()}>
                      Cambiar imagen
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="logo-upload-button"
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <ImagePlus size={20} />
                  <span>
                    <strong>Subir logo</strong>
                    <small>PNG, JPG o SVG · Máximo 5 MB</small>
                  </span>
                </button>
              )}

              {logoForQr && (
                <>
                  <div className="logo-size-control">
                    <label htmlFor="logo-size">
                      Tamaño del logo
                      <strong>{logoSize}%</strong>
                    </label>
                    <input
                      id="logo-size"
                      className="logo-size-input"
                      type="range"
                      min="15"
                      max="30"
                      step="1"
                      value={logoSize}
                      onChange={(event) => setLogoSize(Number(event.target.value))}
                    />
                  </div>
                  <label className="logo-background-option">
                    <input
                      type="checkbox"
                      checked={logoWhiteBackground}
                      onChange={(event) => toggleLogoWhiteBackground(event.target.checked)}
                    />
                    <span>Agregar fondo blanco al logo</span>
                  </label>
                </>
              )}

              {logoError && <p className="logo-error">{logoError}</p>}
                </>
              )}
            </section>

            <div className="design-section">

              <h3>Diseño del código QR</h3>

              <p>Elegí las formas que más te gusten.</p>

              <StyleSelector

                title="Forma de los puntos"

                description="Personalizá los módulos del QR."

                category="dots"

                options={dotStyles}

                value={dotStyle}

                onChange={setDotStyle}

              />

              <StyleSelector

                title="Esquinas exteriores"

                description="Elegí la forma de los tres marcadores."

                category="corner-square"

                options={cornerSquareStyles}

                value={cornerSquareStyle}

                onChange={setCornerSquareStyle}

              />

              <StyleSelector

                title="Puntos interiores"

                description="Personalizá el centro de las esquinas."

                category="corner-dot"

                options={cornerDotStyles}

                value={cornerDotStyle}

                onChange={setCornerDotStyle}

              />

            </div>

            </div>

            <div className="editor-actions">

            {error && <p className="error-message">{error}</p>}

            <button

              className="download-button"

              onClick={downloadQR}

              disabled={!generated || loading}

              type="button"

            >

              <Download size={18} />

              Descargar QR

            </button>

            <p className="privacy-note">

              Tus códigos se generan directamente en tu navegador.

            </p>

            </div>

          </div>

          <div className="preview">

            <span className="preview-label">VISTA PREVIA</span>

            <div className={`qr-frame ${transparentBackground ? "transparent-preview" : ""}`}>

              {loading && (

                <div className="loading-preview" role="status" aria-live="polite">

                  <div className="qr-progress-ring" aria-hidden="true">
                    <svg viewBox="0 0 56 56">
                      <circle className="qr-progress-track" cx="28" cy="28" r="23" />
                      <circle className="qr-progress-value" cx="28" cy="28" r="23" />
                    </svg>
                  </div>

                  <p>Generando tu código QR...</p>

                  <span>Estamos preparando tu código</span>

                </div>

              )}

              {qrSuccessVisible && !loading && (

                <div className="qr-success-preview" role="status" aria-label="Código QR generado correctamente">
                  <svg viewBox="0 0 56 56" aria-hidden="true">
                    <circle className="qr-success-circle" cx="28" cy="28" r="23" />
                    <path className="qr-success-check" d="M17 29 L24 36 L40 20" />
                  </svg>
                  <p>¡Listo!</p>
                </div>

              )}

              {!generated && !loading && !qrSuccessVisible && (

                <div className="empty-preview">

                  <QrCode size={66} strokeWidth={1.2} />

                  <p>Tu código QR aparecerá aquí</p>

                </div>

              )}

              <div

                ref={qrContainerRef}

                className={`qr-output ${generated && !loading ? "visible" : ""}`}

              />

            </div>

            <h3>

              {loading ? "Un momento..." : generated ? "¡Tu QR está listo!" : "Listo para crear"}

            </h3>

            <p>

              {loading

                ? "Estamos generando tu código."

                : generated

                  ? "Ya podés personalizarlo o descargarlo."

                  : "Ingresá o modificá el contenido para crear tu QR automáticamente."}

            </p>

            {generated && !loading && (

              <span className="success-label">

                <span /> Código generado correctamente

              </span>

            )}

          </div>

        </section>

        <section className="premium-section" id="premium">

          <Crown size={21} />

          <h2>¿Querés llevar tus QR al siguiente nivel?</h2>

          <p>Descubrí las herramientas avanzadas de FastQR Premium.</p>

          <a href="#top" className="premium-cta">

            Próximamente disponible

          </a>

        </section>

      </main>
      ) : (
        <main className="legal-main">
          <button type="button" className="legal-back" onClick={() => navigateToPage("home")}>← Volver al generador</button>
          {activePage === "admin" && (
            ["ceo", "admin"].includes(authProfile?.role) ? (
              <section className="admin-page">
                <div className="admin-page-heading">
                  <div>
                    <span className="eyebrow">FASTQR · CONTROL INTERNO</span>
                    <h1>Panel administrativo</h1>
                    <p>Administrá y consultá la actividad de las cuentas registradas.</p>
                  </div>
                  <button
                    type="button"
                    className="admin-refresh-button"
                    onClick={loadAdminPanel}
                    disabled={adminLoading}
                  >
                    <RefreshCw size={16} className={adminLoading ? "admin-spinning" : ""} />
                    Actualizar
                  </button>
                </div>

                {adminError && <p className="admin-feedback error" role="alert">{adminError}</p>}
                {adminNotice && <p className="admin-feedback success" role="status">{adminNotice}</p>}

                {authProfile.role === "ceo" && adminStats && (
                  <div className="admin-stats-grid">
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><Users size={19} /></span>
                      <span className="admin-stat-label">Usuarios registrados</span>
                      <strong>{adminStats.totalUsers}</strong>
                    </article>
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><Crown size={19} /></span>
                      <span className="admin-stat-label">Cuentas Premium</span>
                      <strong>{adminStats.premiumUsers}</strong>
                    </article>
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><User size={19} /></span>
                      <span className="admin-stat-label">Cuentas Estándar</span>
                      <strong>{adminStats.standardUsers}</strong>
                    </article>
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><ShieldCheck size={19} /></span>
                      <span className="admin-stat-label">CEO y administradores</span>
                      <strong>{adminStats.totalAdmins}</strong>
                    </article>
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><QrCode size={19} /></span>
                      <span className="admin-stat-label">QR guardados</span>
                      <strong>{adminStats.totalQrs}</strong>
                    </article>
                  </div>
                )}

                <section className="admin-users-section">
                  <div className="admin-users-heading">
                    <div>
                      <h2><Users size={19} /> Usuarios</h2>
                      <p>{adminTotal} cuentas registradas</p>
                    </div>
                    <label className="admin-search">
                      <Search size={16} />
                      <input
                        type="search"
                        value={adminSearch}
                        onChange={(event) => setAdminSearch(event.target.value)}
                        placeholder="Buscar por nombre o correo"
                        aria-label="Buscar usuarios por nombre o correo"
                      />
                    </label>
                  </div>

                  {adminLoading ? (
                    <div className="admin-empty"><LoaderCircle className="loading-spinner" size={27} /> Cargando información...</div>
                  ) : adminUsers.length === 0 ? (
                    <div className="admin-empty">No se encontraron usuarios.</div>
                  ) : (
                    <div className="admin-table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Usuario</th>
                            <th>Rol</th>
                            <th>Estado</th>
                            <th>Plan</th>
                            <th>Fecha de registro</th>
                            {authProfile.role === "ceo" && <th>Acciones</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {adminUsers
                            .filter((user) => {
                              const query = adminSearch.trim().toLowerCase();
                              return !query ||
                                (user.full_name || "").toLowerCase().includes(query) ||
                                (user.email || "").toLowerCase().includes(query);
                            })
                            .map((user) => (
                              <tr key={user.id}>
                                <td>
                                  <strong>{user.full_name || "Sin nombre"}</strong>
                                  <span>{user.email || "Sin correo"}</span>
                                </td>
                                <td><span className={`admin-role-badge role-${user.role}`}>{user.role === "ceo" ? "CEO" : user.role === "admin" ? "ADMIN" : "USER"}</span></td>
                                <td><span className={`admin-account-status ${user.is_suspended ? "suspended" : "active"}`}>{user.is_suspended ? "Suspendida" : "Activa"}</span></td>
                                <td><span className={`admin-plan-badge plan-${user.plan}`}>{user.plan === "premium" ? "Premium" : "Estándar"}</span></td>
                                <td>{user.created_at ? new Date(user.created_at).toLocaleDateString("es-AR") : "—"}</td>
                                {authProfile.role === "ceo" && (
                                  <td>
                                    {user.role === "ceo" ? (
                                      <span className="admin-protected-label"><ShieldCheck size={14} /> Protegido</span>
                                    ) : (
                                      <div className="admin-user-actions">
                                        <button
                                          type="button"
                                          className={`admin-role-action ${user.role === "admin" ? "remove" : "promote"}`}
                                          onClick={() => changeUserRole(user)}
                                          disabled={adminActionBusy === user.id || Boolean(adminActionBusy) || adminLoading}
                                        >
                                          {adminActionBusy === user.id ? "Guardando..." : user.role === "admin" ? "Quitar ADMIN" : "Promover a ADMIN"}
                                        </button>
                                        <button
                                          type="button"
                                          className={`admin-suspension-action ${user.is_suspended ? "reactivate" : "suspend"}`}
                                          onClick={() => setUserSuspension(user)}
                                          disabled={adminActionBusy === user.id || Boolean(adminActionBusy) || adminLoading}
                                        >
                                          {adminActionBusy === user.id ? "Guardando..." : user.is_suspended ? "Reactivar" : "Suspender"}
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="admin-pagination">
                    <span>Mostrando {adminUsers.length ? adminOffset + 1 : 0}–{Math.min(adminOffset + adminUsers.length, adminTotal)} de {adminTotal}</span>
                    <div>
                      <button
                        type="button"
                        onClick={() => setAdminOffset((offset) => Math.max(0, offset - 50))}
                        disabled={adminOffset === 0 || adminLoading}
                        aria-label="Página anterior"
                      ><ChevronLeft size={17} /> Anterior</button>
                      <button
                        type="button"
                        onClick={() => setAdminOffset((offset) => offset + 50)}
                        disabled={adminOffset + 50 >= adminTotal || adminLoading}
                        aria-label="Página siguiente"
                      >Siguiente <ChevronRight size={17} /></button>
                    </div>
                  </div>
                </section>

                {authProfile.role === "ceo" && (
                  <section className="admin-premium-grants-section">
                    <div className="admin-audit-heading">
                      <div>
                        <h2><Crown size={19} /> Conceder días Premium</h2>
                        <p>Herramienta exclusiva del CEO. Los días se acumulan al vencimiento actual y no generan un pago.</p>
                      </div>
                    </div>
                    {grantError && <p className="admin-feedback error" role="alert">{grantError}</p>}
                    {grantNotice && <p className="admin-feedback success" role="status">{grantNotice}</p>}
                    <form className="admin-grant-form" onSubmit={grantPremiumDays}>
                      <label>
                        Correo electrónico del usuario
                        <input type="email" value={grantEmail} onChange={(event) => setGrantEmail(event.target.value)} placeholder="usuario@correo.com" required />
                      </label>
                      <label>
                        Cantidad de días
                        <input type="number" min="1" max="3650" step="1" value={grantDays} onChange={(event) => setGrantDays(event.target.value)} required />
                      </label>
                      <button type="submit" className="admin-grant-button" disabled={grantBusy}>
                        {grantBusy ? <><LoaderCircle size={16} className="admin-spinning" /> Concediendo...</> : <><Crown size={16} /> Conceder Premium</>}
                      </button>
                    </form>
                    <div className="admin-grants-history-heading" style={{ marginTop: "1.5rem" }}>
                      <h3>Quitar días Premium</h3>
                    </div>
                    <p>Adelanta la fecha de vencimiento. Si se agotan los días vigentes, la cuenta vuelve al plan Estándar. No cancela suscripciones ni modifica pagos de Mercado Pago.</p>
                    {removeError && <p className="admin-feedback error" role="alert">{removeError}</p>}
                    {removeNotice && <p className="admin-feedback success" role="status">{removeNotice}</p>}
                    <form className="admin-grant-form" onSubmit={removePremiumDays}>
                      <label>
                        Cantidad de días a quitar
                        <input type="number" min="1" max="3650" step="1" value={removeDays} onChange={(event) => setRemoveDays(event.target.value)} required />
                      </label>
                      <button type="submit" className="admin-grant-button" disabled={removeBusy || grantBusy}>
                        {removeBusy ? <><LoaderCircle size={16} className="admin-spinning" /> Quitando...</> : <>Quitar días Premium</>}
                      </button>
                    </form>
                    <div className="admin-grants-history-heading">
                      <h3>Historial de concesiones</h3>
                      <span>{premiumGrantsTotal} registros</span>
                      <button type="button" className="admin-refresh-button" onClick={loadPremiumGrants} disabled={premiumGrantsLoading}>
                        <RefreshCw size={14} className={premiumGrantsLoading ? "admin-spinning" : ""} /> Actualizar
                      </button>
                    </div>
                    {premiumGrantsLoading ? (
                      <div className="admin-empty"><LoaderCircle size={22} className="admin-spinning" /> Cargando concesiones...</div>
                    ) : premiumGrants.length === 0 ? (
                      <div className="admin-empty">Todavía no se concedieron días Premium manualmente.</div>
                    ) : (
                      <div className="admin-table-wrap">
                        <table className="admin-table">
                          <thead><tr><th>Usuario destinatario</th><th>Días</th><th>Concedido por</th><th>Inicio del período</th><th>Vencimiento resultante</th><th>Fecha de concesión</th></tr></thead>
                          <tbody>{premiumGrants.map((grant) => (
                            <tr key={grant.id}>
                              <td><strong>{grant.target?.full_name || "Sin nombre"}</strong><span>{grant.target?.email || "—"}</span></td>
                              <td><strong>+{grant.days}</strong></td>
                              <td><strong>{grant.actor?.full_name || "CEO"}</strong><span>{grant.actor?.email || "—"}</span></td>
                              <td>{new Date(grant.starts_at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</td>
                              <td>{new Date(grant.premium_until).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</td>
                              <td>{new Date(grant.created_at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {authProfile.role === "ceo" && (
                  <section className="admin-audit-section">
                    <div className="admin-audit-heading">
                      <div>
                        <h2><ClipboardList size={19} /> Registro de auditoría</h2>
                        <p>Historial de acciones administrativas · {auditTotal} registros</p>
                      </div>
                      <button type="button" className="admin-refresh-button" onClick={loadAuditLogs} disabled={auditLoading}>
                        <RefreshCw size={15} className={auditLoading ? "admin-spinning" : ""} /> Actualizar historial
                      </button>
                    </div>
                    {auditError && <p className="admin-feedback error" role="alert">{auditError}</p>}
                    {auditLoading ? (
                      <div className="admin-empty"><LoaderCircle className="loading-spinner" size={24} /> Cargando auditoría...</div>
                    ) : auditLogs.length === 0 ? (
                      <div className="admin-empty">Todavía no hay acciones registradas.</div>
                    ) : (
                      <div className="admin-table-wrap">
                        <table className="admin-table admin-audit-table">
                          <thead><tr><th>Acción</th><th>Administrador</th><th>Usuario afectado</th><th>Detalles</th><th>Fecha y hora</th></tr></thead>
                          <tbody>
                            {auditLogs.map((log) => (
                              <tr key={log.id}>
                                <td><span className="admin-audit-action">{log.action === "promote_to_admin" ? "Promoción a ADMIN" : log.action === "remove_admin" ? "Retiro de ADMIN" : log.action}</span></td>
                                <td><strong>{log.actor?.full_name || "Sin nombre"}</strong><span>{log.actor?.email || log.actor_user_id || "—"}</span></td>
                                <td><strong>{log.target?.full_name || "Sin nombre"}</strong><span>{log.target?.email || log.target_user_id || "—"}</span></td>
                                <td>{log.details?.previous_role && log.details?.new_role ? `${String(log.details.previous_role).toUpperCase()} → ${String(log.details.new_role).toUpperCase()}` : "—"}</td>
                                <td>{log.created_at ? new Date(log.created_at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <div className="admin-pagination">
                      <span>Mostrando {auditLogs.length ? auditOffset + 1 : 0}–{Math.min(auditOffset + auditLogs.length, auditTotal)} de {auditTotal}</span>
                      <div>
                        <button type="button" onClick={() => setAuditOffset((offset) => Math.max(0, offset - 25))} disabled={auditOffset === 0 || auditLoading}><ChevronLeft size={17} /> Anterior</button>
                        <button type="button" onClick={() => setAuditOffset((offset) => offset + 25)} disabled={auditOffset + 25 >= auditTotal || auditLoading}>Siguiente <ChevronRight size={17} /></button>
                      </div>
                    </div>
                  </section>
                )}
              </section>
            ) : (
              <section className="admin-denied">
                <ShieldCheck size={35} />
                <h1>Acceso restringido</h1>
                <p>Esta sección está disponible únicamente para el equipo administrativo de FastQR.</p>
                <button type="button" className="generate-button" onClick={() => navigateToPage("home")}>Volver al generador</button>
              </section>
            )
          )}

          {activePage === "shortener" && (
            <ShortenerPage
              notify={notify}
              user={authUser}
              onRequireAuth={() => openAuthModal("login")}
              onCreateQr={(shortUrl) => {
                setQrType("url");
                setContent(shortUrl);
                setGenerated(false);
                setError("");
                navigateToPage("home");
              }}
            />
          )}

          {activePage === "profile" && (
            authUser ? (
              <section className="profile-page">
                <div className="profile-page-heading">
                  <span className="eyebrow">TU CUENTA FASTQR</span>
                  <h1>Mi cuenta</h1>
                  <p>Administrá tus datos personales, tu plan, la seguridad y tus preferencias.</p>
                </div>

                <div className="profile-layout">
                  <section className="profile-panel">
                    <div className="profile-panel-heading">
                      <div className="profile-panel-icon"><UserRound size={20} /></div>
                      <div><h2>Información personal</h2><p>Estos datos identifican tu cuenta en FastQR.</p></div>
                    </div>
                    <form className="profile-form" onSubmit={handleProfileSave}>
                      <label>Nombre visible
                        <input value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={100} required placeholder="Tu nombre" />
                      </label>
                      <label>Correo electrónico
                        <input value={authUser.email || ""} readOnly disabled />
                        <small>El correo está vinculado a tu método de acceso y no se modifica desde esta pantalla.</small>
                      </label>
                      {profileError && <p className="profile-feedback error" role="alert">{profileError}</p>}
                      {profileNotice && <p className="profile-feedback success" role="status">{profileNotice}</p>}
                      <button className="generate-button profile-save-button" type="submit" disabled={profileSaving}>
                        {profileSaving ? <><LoaderCircle size={17} className="loading-spinner" /> Guardando...</> : "Guardar cambios"}
                      </button>
                    </form>
                  </section>

                  <section className="profile-panel">
                    <div className="profile-panel-heading">
                      <div className="profile-panel-icon"><Crown size={20} /></div>
                      <div><h2>Mi plan</h2><p>Estado actual de tu cuenta.</p></div>
                    </div>
                    <div className={`profile-plan-card ${authProfile?.role === "ceo" ? "plan-ceo" : isPremiumActive ? "plan-premium" : "plan-standard"}`}>
                      <div>
                        <span className="profile-plan-caption">PLAN ACTUAL</span>
                        <strong>{authProfile?.role === "ceo" ? "CEO" : authProfile?.role === "admin" ? "ADMINISTRADOR" : isPremiumActive ? "PREMIUM" : "ESTÁNDAR"}</strong>
                      </div>
                      <span className={`profile-plan-pill ${authProfile?.role === "ceo" ? "is-ceo" : isPremiumActive ? "is-premium" : "is-standard"}`}>{isPremiumActive ? "Activo" : "Plan gratuito"}</span>
                    </div>
                    {authProfile?.premium_until && (
                      <div className="profile-detail-row">
                        <span>Vigencia Premium</span>
                        <strong>{new Date(authProfile.premium_until).toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" })}</strong>
                      </div>
                    )}
                    {subscriptionLoading ? (
                      <p className="profile-muted-note">Consultando información de suscripción...</p>
                    ) : subscriptionInfo ? (
                      <div className="profile-subscription-details">
                        <div className="profile-detail-row">
                          <span>Suscripción mensual</span>
                          <strong>{subscriptionInfo.cancel_at_period_end || subscriptionInfo.status === "cancelled" ? "Cancelada" : subscriptionInfo.status === "active" || subscriptionInfo.status === "authorized" ? "Activa" : subscriptionInfo.status === "pending" ? "Pendiente" : subscriptionInfo.status === "past_due" ? "Pago pendiente" : subscriptionInfo.status}</strong>
                        </div>
                        {subscriptionInfo.current_period_end && (
                          <div className="profile-detail-row">
                            <span>{subscriptionInfo.cancel_at_period_end || subscriptionInfo.status === "cancelled" ? "Acceso Premium hasta" : "Próximo vencimiento del período"}</span>
                            <strong>{new Date(subscriptionInfo.current_period_end).toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" })}</strong>
                          </div>
                        )}
                        {subscriptionInfo.next_payment_date && !subscriptionInfo.cancel_at_period_end && (
                          <div className="profile-detail-row">
                            <span>Próximo cobro estimado</span>
                            <strong>{new Date(subscriptionInfo.next_payment_date).toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" })}</strong>
                          </div>
                        )}
                        {subscriptionInfo.current_amount_ars != null && (
                          <div className="profile-detail-row">
                            <span>Importe mensual registrado</span>
                            <strong>{Number(subscriptionInfo.current_amount_ars).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</strong>
                          </div>
                        )}
                        {subscriptionInfo.cancel_at_period_end || subscriptionInfo.status === "cancelled" ? (
                          <p className="profile-feedback success" role="status">La renovación automática está cancelada. Conservás el acceso hasta el final del período abonado.</p>
                        ) : ["active", "authorized", "past_due", "pending"].includes(subscriptionInfo.status) && subscriptionInfo.provider_subscription_id !== null ? (
                          <button type="button" className="profile-secondary-button profile-cancel-subscription" onClick={cancelPremiumSubscription} disabled={subscriptionBusy}>
                            {subscriptionBusy ? "Procesando..." : "Cancelar renovación automática"}
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <p className="profile-muted-note">No tenés una suscripción mensual registrada. El pago único de 30 días no genera renovación automática.</p>
                    )}
                    {subscriptionError && <p className="profile-feedback error" role="alert">{subscriptionError}</p>}
                    {subscriptionNotice && <p className="profile-feedback success" role="status">{subscriptionNotice}</p>}
                    {!isPremiumActive && (
                      <button type="button" className="profile-secondary-button" onClick={() => { navigateToPage("home"); setTimeout(() => document.getElementById("premium")?.scrollIntoView({ behavior: "smooth" }), 120); }}>
                        Conocer Premium <Crown size={16} />
                      </button>
                    )}
                  </section>

                  <section className="profile-panel profile-security-panel">
                    <div className="profile-panel-heading">
                      <div className="profile-panel-icon"><Lock size={20} /></div>
                      <div><h2>Seguridad</h2><p>Actualizá la contraseña de acceso a tu cuenta.</p></div>
                    </div>
                    <form className="profile-form" onSubmit={handleProfilePasswordChange}>
                      <label>Nueva contraseña
                        <input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required placeholder="Mínimo 8 caracteres" />
                      </label>
                      <label>Confirmar nueva contraseña
                        <input type="password" autoComplete="new-password" value={confirmNewPassword} onChange={(event) => setConfirmNewPassword(event.target.value)} minLength={8} required placeholder="Repetí la contraseña" />
                      </label>
                      {passwordError && <p className="profile-feedback error" role="alert">{passwordError}</p>}
                      {passwordNotice && <p className="profile-feedback success" role="status">{passwordNotice}</p>}
                      <button className="profile-secondary-button" type="submit" disabled={passwordSaving}>
                        {passwordSaving ? "Actualizando..." : "Cambiar contraseña"}
                      </button>
                    </form>
                  </section>

                  <section className="profile-panel profile-preferences-panel">
                    <div className="profile-panel-heading">
                      <div className="profile-panel-icon"><SlidersHorizontal size={20} /></div>
                      <div><h2>Preferencias</h2><p>Personalizá cómo se ve FastQR en tus dispositivos.</p></div>
                    </div>
                    <div className="profile-preference-block">
                      <div className="profile-preference-copy">
                        <strong>Apariencia</strong>
                        <span>Elegí entre el tema automático, claro u oscuro.</span>
                      </div>
                      <div className="theme-switcher profile-theme-switcher" role="group" aria-label="Elegir apariencia">
                        <button type="button" className={themePreference === "system" ? "active" : ""} onClick={() => setThemePreference("system")} aria-label="Usar tema del sistema" aria-pressed={themePreference === "system"} title="Automático según tu dispositivo">
                          <Monitor size={17} /><span>Auto</span>
                        </button>
                        <button type="button" className={themePreference === "light" ? "active" : ""} onClick={() => setThemePreference("light")} aria-label="Activar modo claro" aria-pressed={themePreference === "light"} title="Modo claro">
                          <Sun size={17} /><span>Claro</span>
                        </button>
                        <button type="button" className={themePreference === "dark" ? "active" : ""} onClick={() => setThemePreference("dark")} aria-label="Activar modo oscuro" aria-pressed={themePreference === "dark"} title="Modo oscuro">
                          <Moon size={17} /><span>Oscuro</span>
                        </button>
                      </div>
                    </div>
                    <p className="profile-muted-note">Tu elección se guarda en este navegador y se aplica automáticamente la próxima vez que ingreses.</p>
                  </section>

                  <section className="profile-panel profile-session-panel">
                    <div className="profile-panel-heading">
                      <div className="profile-panel-icon"><ShieldCheck size={20} /></div>
                      <div><h2>Sesión</h2><p>Controlá el acceso a tu cuenta en este dispositivo.</p></div>
                    </div>
                    <div className="profile-detail-row"><span>Cuenta</span><strong>{authUser.email}</strong></div>
                    <button type="button" className="profile-danger-button" onClick={handleSignOut} disabled={authBusy}>
                      <LogOut size={16} /> {authBusy ? "Cerrando sesión..." : "Cerrar sesión"}
                    </button>
                  </section>
                </div>
              </section>
            ) : (
              <section className="profile-page profile-login-required">
                <UserRound size={38} /><h1>Iniciá sesión para ver tu perfil</h1>
                <p>Tu información personal y configuración están disponibles al ingresar a tu cuenta.</p>
                <button type="button" className="generate-button" onClick={() => openAuthModal("login")}>Iniciar sesión</button>
              </section>
            )
          )}

          {activePage === "history" && (
            <section className="qr-history-page">
              <div className="qr-history-heading">
                <div>
                  <span className="eyebrow">TU COLECCIÓN</span>
                  <h1>Mis códigos QR</h1>
                  <p>Consultá y recuperá tus últimos 10 códigos generados.</p>
                </div>
                {historyItems.length > 0 && <button type="button" className="history-clear-button" onClick={clearHistory}><Trash2 size={16} /> Vaciar historial</button>}
              </div>
              <div className="history-account-note">{authUser ? "Historial sincronizado con tu cuenta." : "Historial guardado en este navegador. Iniciá sesión para sincronizar tus QR entre dispositivos."}</div>
              {historyError && <p className="history-feedback error">{historyError}</p>}
              {historyBusy ? <div className="history-empty"><LoaderCircle className="loading-spinner" size={28} /> Cargando tu historial...</div> : historyItems.length === 0 ? (
                <div className="history-empty"><QrCode size={48} /><h2>Todavía no tenés códigos guardados</h2><p>Generá tu primer QR y aparecerá automáticamente acá.</p><button type="button" className="generate-button history-create-button" onClick={() => navigateToPage("home")}>Crear mi primer QR</button></div>
              ) : (
                <div className="history-grid">
                  {historyItems.map((item) => (
                    <article className="history-card" key={item.id}>
                      <div className="history-card-icon"><QrCode size={34} /></div>
                      <div className="history-card-content">
                        <h2>{item.name || (item.qr_type === "whatsapp" ? "Código de WhatsApp" : "Página web")}</h2>
                        <p title={item.content}>{item.content}</p>
                        <div className="history-card-meta"><span>{item.qr_type === "whatsapp" ? "WhatsApp" : "Enlace"}</span><time>{new Date(item.created_at).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })}</time></div>
                        <div className="history-card-actions">
                          <button type="button" onClick={() => restoreHistoryItem(item)}><RotateCcw size={15} /> Recuperar diseño</button>
                          <button type="button" className="history-delete-button" onClick={() => deleteHistoryItem(item.id)} aria-label={`Eliminar ${item.name}`}><Trash2 size={15} /> Eliminar</button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
          {activePage === "privacy" && (
            <article className="legal-document">
              <span className="eyebrow">INFORMACIÓN LEGAL</span><h1>Política de privacidad</h1>
              <p className="legal-updated">Última actualización: 17 de noviembre de 2026</p>
              <p>En FastQR nos importa la privacidad de quienes utilizan el servicio. Esta política explica qué información puede tratarse cuando visitás el sitio, creás una cuenta o te comunicás con nosotros.</p>
              <h2>1. Responsable y contacto</h2><p>FastQR es un proyecto radicado en Argentina. Para consultas sobre privacidad y datos personales, escribinos a <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
              <h2>2. Información que podemos tratar</h2>
              <ul><li><strong>Datos de cuenta:</strong> correo electrónico, nombre y datos técnicos necesarios para autenticarte y mantener tu perfil.</li><li><strong>Contenido para generar QR:</strong> el contenido se procesa en tu navegador. Si utilizás el historial, los datos del QR y su configuración se guardan en Supabase cuando iniciás sesión, o en el almacenamiento local de tu navegador si no tenés una cuenta.</li><li><strong>Mensajes de contacto:</strong> nombre, correo, asunto y contenido que incluyas al comunicarte con nosotros.</li><li><strong>Datos técnicos:</strong> los proveedores de alojamiento, autenticación e infraestructura pueden procesar información técnica necesaria para operar y proteger el servicio.</li></ul>
              <h2>3. Finalidades</h2><p>La información se utiliza para proporcionar y mantener FastQR, gestionar el acceso a las cuentas, responder consultas, proteger el servicio y cumplir obligaciones legales. No utilizamos el contenido de tus códigos QR para crear perfiles publicitarios.</p>
              <h2>4. Almacenamiento y proveedores</h2><p>La autenticación, los perfiles y el historial de QR de usuarios registrados se gestionan mediante Supabase. Los QR de visitantes se conservan en el almacenamiento local del navegador y no se sincronizan entre dispositivos. Los datos de cuenta se almacenan en la infraestructura asociada a ese servicio. Los proveedores tecnológicos pueden tratar datos en servidores ubicados en otros países, de acuerdo con sus condiciones y la normativa aplicable.</p>
              <h2>5. Conservación y seguridad</h2><p>Conservamos la información durante el tiempo necesario para las finalidades indicadas, atender obligaciones legales y resolver posibles controversias. Aplicamos medidas técnicas y organizativas razonables, aunque ningún sistema puede garantizar seguridad absoluta.</p>
              <h2>6. Tus derechos</h2><p>Podés solicitar acceso, actualización o eliminación de tus datos personales, sujeto a las obligaciones legales aplicables. En Argentina, la Ley 25.326 reconoce derechos sobre los datos personales y contempla la intervención de la Agencia de Acceso a la Información Pública. Para ejercerlos, escribinos a <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
              <h2>7. Servicios de terceros</h2><p>FastQR puede utilizar servicios externos para autenticación, alojamiento o pagos cuando esas funciones estén habilitadas. El uso de esos servicios también puede quedar sujeto a sus propias políticas y condiciones.</p>
              <h2>8. Cambios en esta política</h2><p>Podemos actualizar esta política para reflejar cambios en el servicio o en la normativa. La versión vigente estará publicada en esta página con su fecha de actualización.</p>
              <p className="legal-note">Versión inicial informativa. Antes del lanzamiento público debe revisarse con asesoramiento legal y completarse con la identidad del responsable, los datos efectivamente tratados y los proveedores contratados.</p>
            </article>
          )}
          {activePage === "terms" && (
            <article className="legal-document">
              <span className="eyebrow">INFORMACIÓN LEGAL</span><h1>Términos y condiciones</h1>
              <p className="legal-updated">Última actualización: 17 de noviembre de 2026</p>
              <p>Estos términos regulan el acceso y uso de FastQR. Al utilizar el sitio, aceptás estas condiciones. Si no estás de acuerdo, te pedimos que no utilices el servicio.</p>
              <h2>1. Sobre FastQR</h2><p>FastQR es una herramienta para crear y personalizar códigos QR. La disponibilidad de funciones puede variar y algunas características pueden encontrarse en desarrollo o ser modificadas.</p>
              <h2>2. Uso permitido</h2><p>Te comprometés a utilizar FastQR de manera lícita y responsable. No debés utilizarlo para crear, distribuir o facilitar contenido ilegal, fraudulento, engañoso, abusivo o que infrinja derechos de terceros. Sos responsable del contenido que ingresás y de los destinos a los que dirigen tus códigos QR.</p>
              <h2>3. Cuentas</h2><p>Algunas funciones pueden requerir una cuenta. Debés proporcionar información correcta, mantener la confidencialidad de tus credenciales y avisarnos si detectás un uso no autorizado.</p>
              <h2>4. Plan gratuito y Premium</h2><p>FastQR ofrece un plan gratuito y un plan Premium con herramientas avanzadas. Premium puede contratarse mediante una suscripción mensual de USD 5 o mediante un pago único de USD 5 que habilita 30 días de acceso. El importe se convierte a pesos argentinos tomando como referencia la cotización del dólar MEP vendedor consultada al iniciar la operación. El importe final en pesos se muestra antes de continuar al checkout de Mercado Pago.</p>
              <h2>5. Pagos, renovación y cancelaciones</h2><p>Los pagos se procesan mediante Mercado Pago y la habilitación de Premium se realiza una vez que FastQR verifica la aprobación del pago. La suscripción mensual se renueva automáticamente según la periodicidad indicada durante la contratación. El usuario puede cancelar la renovación automática desde su cuenta; la cancelación detiene futuros cobros y conserva el acceso hasta el final del período ya abonado. El pago único de 30 días no se renueva automáticamente. Las operaciones también están sujetas a las condiciones de Mercado Pago.</p>
              <h2>6. Disponibilidad y cambios</h2><p>Buscamos mantener FastQR disponible, pero no garantizamos un servicio ininterrumpido ni libre de errores. Podemos realizar mantenimiento, corregir fallas, modificar funciones o discontinuar características.</p>
              <h2>7. Propiedad intelectual</h2><p>La marca, el diseño y los componentes propios de FastQR pertenecen a sus respectivos titulares. El contenido que ingresás para crear un QR sigue siendo responsabilidad tuya y debés contar con los derechos necesarios para utilizarlo.</p>
              <h2>8. Responsabilidad</h2><p>Antes de distribuir un código QR, verificá su contenido y probá que dirija al destino correcto. Nada de lo aquí indicado limita derechos irrenunciables reconocidos por la normativa aplicable.</p>
              <h2>9. Privacidad</h2><p>El tratamiento de datos personales se describe en nuestra <button type="button" className="inline-page-link" onClick={() => navigateToPage("privacy")}>Política de privacidad</button>.</p>
              <h2>10. Ley aplicable y contacto</h2><p>Estos términos se interpretarán conforme a las leyes de la República Argentina, sin perjuicio de las normas imperativas de protección al consumidor que pudieran corresponder en el país de residencia del usuario. Contacto: <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
              <p className="legal-note">Borrador inicial. Antes de ofrecer pagos o publicar el servicio, debe revisarse con asesoramiento legal y completarse con la identidad y domicilio del titular, condiciones comerciales definitivas y mecanismos de atención al consumidor aplicables.</p>
            </article>
          )}
          {activePage === "contact" && (
            <article className="legal-document contact-document">
              <span className="eyebrow">ESTAMOS PARA AYUDARTE</span><h1>Contactate con FastQR</h1>
              <p className="legal-lead">¿Tenés una consulta, encontraste un problema o querés compartir una sugerencia? Escribinos.</p>
              <div className="contact-email-card"><Mail size={22} /><div><span>Correo de soporte</span><a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a></div></div>
              <h2>Enviá tu consulta</h2><p>Al enviar el formulario, se abrirá tu aplicación de correo con el mensaje preparado para que puedas revisarlo y enviarlo.</p>
              <form className="contact-form" onSubmit={handleContactSubmit}>
                <label>Nombre<input value={contactName} onChange={(event) => setContactName(event.target.value)} required maxLength={100} placeholder="Tu nombre" /></label>
                <label>Correo electrónico<input type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} required maxLength={254} placeholder="tu@email.com" /></label>
                <label>Motivo de contacto<select value={contactSubject} onChange={(event) => setContactSubject(event.target.value)}><option>Consulta general</option><option>Problema técnico</option><option>Cuenta y acceso</option><option>Premium y pagos</option><option>Privacidad y datos personales</option><option>Sugerencia</option></select></label>
                <label>Mensaje<textarea value={contactMessage} onChange={(event) => setContactMessage(event.target.value)} required minLength={10} maxLength={4000} rows={6} placeholder="Contanos cómo podemos ayudarte..." /></label>
                <button type="submit" className="contact-submit"><Mail size={17} /> Preparar correo</button>
              </form>
            </article>
          )}
        </main>
      )}

      {premiumInfoOpen && (
        <div className="premium-info-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPremiumInfoOpen(false);
        }}>
          <section className={`premium-info-modal ${authProfile?.role === "ceo" ? "identity-ceo" : isPremiumActive ? "identity-premium" : "identity-standard"}`} role="dialog" aria-modal="true" aria-labelledby="premium-info-title">
            <button type="button" className="premium-info-close" onClick={() => setPremiumInfoOpen(false)} aria-label="Cerrar"><X size={19} /></button>
            <div className="premium-info-mark"><QrCode size={30} /></div>
            <span className="premium-info-eyebrow">FASTQR IDENTITY</span>
            <h2 id="premium-info-title">
              {authProfile?.role === "ceo" ? "Cuenta CEO" : isPremiumActive ? "Tu experiencia Premium" : "Descubrí FastQR Premium"}
            </h2>
            <p className="premium-info-description">
              {authProfile?.role === "ceo"
                ? "Acceso de administración y control de la plataforma."
                : isPremiumActive
                  ? "Tu cuenta tiene acceso a las herramientas y opciones avanzadas de FastQR."
                  : "Llevá tus códigos QR un paso más allá con herramientas avanzadas de personalización."}
            </p>
            <div className="premium-benefit-list">
              <div><span className="premium-benefit-symbol"><Zap size={17} /></span><span><strong>Degradados personalizados</strong><small>Combiná colores y estilos para crear QR únicos.</small></span>{!isPremiumActive && <Lock size={15} />}</div>
              <div><span className="premium-benefit-symbol"><ImagePlus size={17} /></span><span><strong>Logotipo en el centro</strong><small>Incorporá tu marca a tus códigos QR.</small></span>{!isPremiumActive && <Lock size={15} />}</div>
              <div><span className="premium-benefit-symbol"><Download size={17} /></span><span><strong>Exportación avanzada</strong><small>Resolución de 2048 px y fondo transparente.</small></span>{!isPremiumActive && <Lock size={15} />}</div>
            </div>
            {authProfile?.role === "ceo" ? (
              <p className="premium-info-footnote">La cuenta CEO mantiene sus privilegios administrativos y no requiere una suscripción Premium.</p>
            ) : isPremiumActive ? (
              <p className="premium-info-footnote">Tu acceso Premium está activo. Podés utilizar las funciones habilitadas en el editor.</p>
            ) : (
              <>
                <div className="premium-checkout-options" aria-label="Elegí cómo contratar Premium">
                  <button type="button" className="premium-checkout-option premium-checkout-monthly" onClick={() => startPremiumCheckout("subscription")} disabled={subscriptionBusy}>
                    <span className="premium-checkout-option-top"><strong>{isTemporaryPremiumTestAccount ? "$100 ARS" : "USD 5"}</strong><span className="premium-checkout-period">/ mes</span><span className="premium-checkout-tag">Renovación automática</span></span>
                    <span className="premium-checkout-option-description">Suscripción mensual. Se renueva cada mes y podés cancelar la renovación cuando quieras.</span>
                    <span className="premium-checkout-option-action">{subscriptionBusy ? "Conectando con Mercado Pago…" : "Elegir suscripción mensual"}<ChevronRight size={16} /></span>
                  </button>
                  <button type="button" className="premium-checkout-option premium-checkout-onetime" onClick={() => startPremiumCheckout("one_time")} disabled={subscriptionBusy}>
                    <span className="premium-checkout-option-top"><strong>{isTemporaryPremiumTestAccount ? "$100 ARS" : "USD 5"}</strong><span className="premium-checkout-period">/ 30 días</span><span className="premium-checkout-tag">Pago único</span></span>
                    <span className="premium-checkout-option-description">Un solo pago para disfrutar Premium durante 30 días. No se renueva automáticamente.</span>
                    <span className="premium-checkout-option-action">{subscriptionBusy ? "Conectando con Mercado Pago…" : "Elegir pago único"}<ChevronRight size={16} /></span>
                  </button>
                </div>
                {isTemporaryPremiumTestAccount ? (
                  <p className="premium-info-footnote" role="note">Cuenta habilitada para una prueba temporal de producción: $100 ARS por modalidad. El cobro es real y se procesa con Mercado Pago.</p>
                ) : (
                  <p className="premium-info-footnote">El importe se convierte a pesos argentinos según el dólar MEP vendedor. Vas a conocer el monto final antes de confirmar el pago en Mercado Pago.</p>
                )}
                {subscriptionError && <p className="profile-feedback error premium-checkout-error" role="alert">{subscriptionError}</p>}
                <button type="button" className="premium-info-dismiss" onClick={() => setPremiumInfoOpen(false)}>Seguir con el plan Estándar</button>
              </>
            )}
          </section>
        </div>
      )}

      <footer className="footer footer-expanded" aria-label="Pie de página">
        <div className="footer-main">
          <div className="footer-brand-block">
            <a href="#top" className="footer-brand" aria-label="FastQR, volver al inicio" onClick={(event) => { event.preventDefault(); navigateToPage("home"); }}>
              <QrCode size={27} strokeWidth={2.5} />
              <span>Fast<span>QR</span></span>
            </a>
            <p>Creá, personalizá y compartí tus códigos QR de manera rápida y sencilla.</p>
            <span className="footer-tagline">Simple. Rápido. A tu manera.</span>
          </div>

          <nav className="footer-links" aria-label="Explorar FastQR">
            <div className="footer-link-group">
              <h3>Explorar</h3>
              <button type="button" onClick={() => navigateToPage("home")}>Generador QR</button>
              <button type="button" onClick={() => navigateToPage("history")}>Mis QR</button>
              <button type="button" onClick={() => { navigateToPage("home"); setTimeout(() => document.getElementById("premium")?.scrollIntoView({ behavior: "smooth" }), 100); }}>Premium</button>
              <button type="button" onClick={() => authUser ? navigateToPage("profile") : openAuthModal("login")}>
                {authUser ? "Mi cuenta" : "Ingresar"}
              </button>
            </div>
            <div className="footer-link-group">
              <h3>Información</h3>
              <button type="button" onClick={() => navigateToPage("privacy")}>Privacidad</button>
              <button type="button" onClick={() => navigateToPage("terms")}>Términos y condiciones</button>
              <button type="button" onClick={() => navigateToPage("contact")}>Contacto</button>
            </div>
          </nav>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} FastQR. Todos los derechos reservados.</span>
          <span className="footer-made">Creado por Gabriel Arrieta · Hecho para crear, compartir y conectar.</span>
        </div>
      </footer>

    </div>

  );

}

export default App;
