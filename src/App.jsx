import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Analytics } from "@vercel/analytics/react";
import QRCodeStyling from "qr-code-styling";
import { supabase } from "./lib/supabase";
import ShortenerPage from "./components/ShortenerPage";
import DynamicQrPage from "./components/DynamicQrPage";
import CreditsAdminPage from "./components/CreditsAdminPage";
import DonationPage from "./components/DonationPage";
import CreditsWalletPage from "./components/CreditsWalletPage";
import BillingPage from "./components/BillingPage";
import DashboardCredits from "./components/DashboardCredits";
import QrPresetGallery from "./components/QrPresetGallery";
import friendlyError from "./utils/friendlyError";
import { DesignToolbar, SavedStyles, QrInsights, SwatchRow, EditorSectionNav } from "./components/editor/EditorTools";
import { DESIGN_KEYS, analyzeDesign, randomDesign, loadSavedStyles, persistSavedStyles, MAX_SAVED_STYLES } from "./components/editor/qrDesign";
import useDesignHistory from "./components/editor/useDesignHistory";
import { getInitialLanguage, translate, translateText } from "./i18n";

import {

  QrCode,

  Download,

  Link,

  MessageCircle,
  Wifi,
  Camera,
  FileText,
  Contact,
  Type,


  Heart,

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
  Wallet,
  SlidersHorizontal,
  Copy,
  Share2
} from "lucide-react";

import "./styles/global.css";
import "./styles/refresh.css";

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

function StyleSelector({ title, description, category, options, value, onChange, language = "es" }) {
  const tr = (value) => translateText(language, value);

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

              <span className="style-card-name">{tr(option.name)}</span>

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
  onPremiumClick,
  language = "es"
}) {
  const tr = (value) => translateText(language, value);
  const gradientPreview =
    gradientType === "linear"
      ? `linear-gradient(${rotation}deg, ${gradientColor1}, ${gradientColor2})`
      : `radial-gradient(circle, ${gradientColor1}, ${gradientColor2})`;

  return (
    <div className="color-settings">
      <div className="color-settings-heading">
        <label>{title}</label>
        <button type="button" className="reset-color" onClick={onReset}>
          {tr("Restablecer")}
        </button>
      </div>

      <div className="paint-mode-switch" role="group" aria-label={language === "en" ? `${title} mode` : `Modo de ${title.toLowerCase()}`}>
        <button
          type="button"
          className={mode === "solid" ? "active" : ""}
          onClick={() => onModeChange("solid")}
          aria-pressed={mode === "solid"}
        >
          {tr("Color sólido")}
        </button>
        <button
          type="button"
          className={`${mode === "gradient" ? "active" : ""} ${!isPremiumActive ? "premium-feature-locked" : ""}`}
          onClick={() => isPremiumActive ? onModeChange("gradient") : onPremiumClick?.()}
          aria-pressed={mode === "gradient"}
          aria-label={isPremiumActive ? tr("Usar degradado") : tr("Degradado, función Premium")}
        >
          Degradado
          {!isPremiumActive && <Heart size={13} aria-hidden="true" />}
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
          <SwatchRow value={solidColor} onChange={onSolidColorChange} language={language} />
        </div>
      ) : (
        <div className="gradient-controls">
          <div className="gradient-preview-large" style={{ background: gradientPreview }}>
            <span>{tr("Vista previa del degradado")}</span>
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
            {tr("Tipo de degradado")}
          </label>
          <select
            id={`${id}-type`}
            className="gradient-select"
            value={gradientType}
            onChange={(event) => onGradientTypeChange(event.target.value)}
          >
            <option value="linear">{tr("Lineal")}</option>
            <option value="radial">{tr("Radial")}</option>
          </select>

          {gradientType === "linear" && (
            <>
              <label className="gradient-field-label" htmlFor={`${id}-rotation`}>
                {tr("Dirección del degradado")}
              </label>
              <select
                id={`${id}-rotation`}
                className="gradient-select"
                value={rotation}
                onChange={(event) => onRotationChange(event.target.value)}
              >
                <option value="0">{tr("Horizontal")}</option>
                <option value="45">{tr("Diagonal")}</option>
                <option value="90">{tr("Vertical")}</option>
                <option value="135">{tr("Diagonal inversa")}</option>
              </select>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function App() {

  const [language, setLanguage] = useState(getInitialLanguage);
  const t = (key) => translate(language, key);
  const tr = (value) => translateText(language, value);

  useEffect(() => {
    document.documentElement.lang = language === "es" ? "es-AR" : "en";
    // Título y descripción de la pestaña en el idioma elegido.
    document.title = language === "en"
      ? "Free online QR code generator | Create QR codes - fastqr"
      : "Generador de QR gratis online | Crear códigos QR - fastqr";
    const description = document.querySelector('meta[name="description"]');
    if (description) {
      description.setAttribute("content", language === "en"
        ? "Use fastqr as a free online QR generator. Create QR codes, customize their design and download them as PNG, SVG or PDF."
        : "Usá fastqr como generador de QR gratis online. Creá códigos QR, personalizá su diseño y descargalos en PNG, SVG o PDF para compartir.");
    }
  }, [language]);

  const changeLanguage = (nextLanguage) => {
    setLanguage(nextLanguage);
    try { window.localStorage.setItem("fastqr-language", nextLanguage); } catch { /* preferencia opcional */ }
  };

  const [notifications, setNotifications] = useState([]);
  const notificationTimersRef = useRef(new Map());
  const dismissNotification = useCallback((id) => {
    setNotifications((items) => items.map((item) => item.id === id ? { ...item, exiting: true } : item));
    const previous = notificationTimersRef.current.get(id);
    if (previous) window.clearTimeout(previous);
    const timer = window.setTimeout(() => {
      setNotifications((items) => items.filter((item) => item.id !== id));
      notificationTimersRef.current.delete(id);
    }, 280);
    notificationTimersRef.current.set(id, timer);
  }, []);
  const notify = useCallback((message, type = "info", duration = 4200) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const displayMessage = type === "error" ? friendlyError(message, translateText(language, String(message || "No pudimos completar la operación. Intentá nuevamente."))) : translateText(language, String(message || "Operación completada."));
    setNotifications((items) => [...items, { id, message: displayMessage, type, exiting: false }].slice(-4));
    if (duration > 0) {
      const timer = window.setTimeout(() => dismissNotification(id), duration);
      notificationTimersRef.current.set(id, timer);
    }
    return id;
  }, [dismissNotification, language]);

  const [navigationOpen, setNavigationOpen] = useState(false);
  const [navigationClosing, setNavigationClosing] = useState(false);
  const navigationWrapRef = useRef(null);
  const navigationCloseTimerRef = useRef(null);
  const primaryNavRef = useRef(null);

  const closeNavigationMenu = () => {
    if (!navigationOpen) return;
    setNavigationOpen(false);
    setNavigationClosing(true);
    if (navigationCloseTimerRef.current) window.clearTimeout(navigationCloseTimerRef.current);
    navigationCloseTimerRef.current = window.setTimeout(() => {
      setNavigationClosing(false);
      navigationCloseTimerRef.current = null;
    }, 170);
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
    lastScrollYRef.current = window.scrollY;
    let ticking = false;
    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const currentY = window.scrollY;
        const delta = currentY - lastScrollYRef.current;
        if (currentY <= 24) setHeaderVisible(true);
        else if (delta > 5) setHeaderVisible(false);
        else if (delta < -5) setHeaderVisible(true);
        lastScrollYRef.current = currentY;
        ticking = false;
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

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
    };
  }, [navigationOpen]);

  // El temporizador de cierre solo se cancela al desmontar, no en cada apertura o cierre.
  useEffect(() => () => {
    if (navigationCloseTimerRef.current) window.clearTimeout(navigationCloseTimerRef.current);
  }, []);
  const [activePage, setActivePage] = useState(() => window.location.pathname.startsWith("/pagos/") ? "billing" : window.location.pathname.startsWith("/donaciones") ? "donate" : "home");
  const [headerVisible, setHeaderVisible] = useState(true);
  const lastScrollYRef = useRef(0);
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactSubject, setContactSubject] = useState("Consulta general");
  const [contactMessage, setContactMessage] = useState("");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authUser, setAuthUser] = useState(null);
  const [promoLandingVisible, setPromoLandingVisible] = useState(() => new URLSearchParams(window.location.search).get("promo")?.toUpperCase() === "LANZAMIENTO50");
  const [rememberedAccounts, setRememberedAccounts] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("fastqr-remembered-accounts") || "[]");
      return Array.isArray(saved) ? saved.filter((item) => typeof item?.email === "string").slice(0, 8) : [];
    } catch { return []; }
  });
  const [authProfile, setAuthProfile] = useState(null);
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [premiumSubscription, setPremiumSubscription] = useState(null);
  const [premiumSubscriptionLoading, setPremiumSubscriptionLoading] = useState(false);
  const [premiumSubscriptionBusy, setPremiumSubscriptionBusy] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");
  const [deleteCurrentPassword, setDeleteCurrentPassword] = useState("");
  const [deleteAccountBusy, setDeleteAccountBusy] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [historyItems, setHistoryItems] = useState([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyNotice, setHistoryNotice] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");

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


  useEffect(() => {
    const promoCode = new URLSearchParams(window.location.search).get("promo");
    if (promoCode && /^[a-z0-9_-]{3,40}$/i.test(promoCode)) {
      try { sessionStorage.setItem("fastqr_pending_promo", promoCode.toUpperCase()); } catch { /* Storage may be unavailable; the free generator remains usable. */ }
    }
  }, []);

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

  useEffect(() => { if (authUser) setPromoLandingVisible(false); }, [authUser]);

  useEffect(() => {
    if (!authUser) return;
    let promoCode = "";
    try { promoCode = sessionStorage.getItem("fastqr_pending_promo") || ""; } catch { return; }
    if (!promoCode) return;
    let active = true;
    (async () => {
      const { data, error } = await supabase.functions.invoke("claim-promotion", { body: { code: promoCode } });
      if (!active) return;
      if (error || !data?.success) {
        let detail = data?.error || "No pudimos activar el beneficio promocional.";
        try {
          const payload = await error?.context?.clone?.().json();
          if (payload?.error) detail = payload.error;
        } catch { /* Keep the safe fallback message. */ }
        if (!active) return;
        try { sessionStorage.removeItem("fastqr_pending_promo"); } catch { /* Ignore unavailable session storage. */ }
        notify(translateText(language, detail), "warning", 7000);
        return;
      }
      try { sessionStorage.removeItem("fastqr_pending_promo"); } catch { /* Ignore unavailable session storage. */ }
      const expiry = data.expiresAt ? new Date(data.expiresAt).toLocaleDateString(language === "en" ? "en-US" : "es-AR") : "";
      notify(
        data.alreadyClaimed
          ? `Tu cuenta ya tiene el beneficio del ${data.discountPercent}% activo hasta el ${expiry}.`
          : `¡Beneficio activado! Tenés ${data.discountPercent}% de descuento hasta el ${expiry}.`,
        "success",
        7000
      );
      setActivePage("billing");
    })().catch(() => {
      if (active) notify(tr("No pudimos activar el beneficio promocional. Volvé a intentarlo."), "warning");
    });
    return () => { active = false; };
  }, [authUser, language, notify]);

  useEffect(() => {
    if (!authUser) {
      setAuthProfile(null);
      return;
    }

    let active = true;

    supabase
      .from("profiles")
      .select("id, email, full_name, plan, role, premium_until, pro_until, is_suspended")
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

  // Recordamos solo correos en este dispositivo, nunca contraseñas ni tokens.
  useEffect(() => {
    if (!authUser?.email) return;
    const email = authUser.email.trim().toLowerCase();
    setRememberedAccounts((current) => {
      const next = [{ email, name: authProfile?.full_name || authUser.user_metadata?.full_name || email }, ...current.filter((item) => item.email.toLowerCase() !== email)].slice(0, 8);
      try { localStorage.setItem("fastqr-remembered-accounts", JSON.stringify(next)); } catch { /* almacenamiento local opcional */ }
      return next;
    });
  }, [authUser?.id, authUser?.email, authProfile?.full_name]);

  const refreshAuthProfile = useCallback(async () => {
    if (!authUser?.id) return;
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, full_name, plan, role, premium_until, pro_until, is_suspended")
      .eq("id", authUser.id)
      .maybeSingle();
    if (error) {
      console.error("Error actualizando el perfil:", error);
      return;
    }
    setAuthProfile(data ?? null);
  }, [authUser]);

  useEffect(() => {
    if (activePage !== "profile" || !authUser?.id) return;
    refreshAuthProfile();
  }, [activePage, authUser?.id, refreshAuthProfile]);

  useEffect(() => {
    const premiumEnabled = authProfile?.role === "ceo" || Boolean(authProfile?.premium_until && new Date(authProfile.premium_until).getTime() > Date.now());
    if (activePage !== "profile" || !authUser?.id || !premiumEnabled) {
      setPremiumSubscription(null);
      return;
    }
    let mounted = true;
    setPremiumSubscriptionLoading(true);
    Promise.all([
      supabase.functions.invoke("mp-cancel-subscription", { body: { action: "status" } }),
      supabase.functions.invoke("paypal-cancel-subscription", { body: { action: "status" } }),
    ]).then(([mp, paypal]) => {
      if (!mounted) return;
      const candidates = [
        !mp.error && mp.data?.success && mp.data.subscription ? { ...mp.data.subscription, provider: "mercadopago" } : null,
        !paypal.error && paypal.data?.success && paypal.data.subscription ? { ...paypal.data.subscription, provider: "paypal" } : null,
      ].filter(Boolean);
      candidates.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
      setPremiumSubscription(candidates[0] || null);
    }).catch((error) => {
      console.error("No se pudo consultar la suscripción:", error);
      if (mounted) setPremiumSubscription(null);
    }).finally(() => { if (mounted) setPremiumSubscriptionLoading(false); });
    return () => { mounted = false; };
  }, [activePage, authUser?.id, authProfile?.role, authProfile?.premium_until]);

  const handlePremiumSubscriptionCancel = async () => {
    if (!premiumSubscription || premiumSubscriptionBusy) return;
    const providerName = premiumSubscription.provider === "paypal" ? "PayPal" : "Mercado Pago";
    if (!window.confirm(`¿Querés cancelar la renovación de fastqr Premium en ${providerName}?\\n\\nConservarás el acceso hasta el final del período ya pagado, si corresponde.`)) return;
    setPremiumSubscriptionBusy(true);
    try {
      const functionName = premiumSubscription.provider === "paypal" ? "paypal-cancel-subscription" : "mp-cancel-subscription";
      const body = premiumSubscription.provider === "paypal" ? { action: "cancel", subscriptionId: premiumSubscription.provider_subscription_id } : { action: "cancel" };
      const { data, error } = await supabase.functions.invoke(functionName, { body });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "No se pudo cancelar la renovación.");
      setPremiumSubscription((current) => current ? { ...current, status: "cancelled", cancel_at_period_end: true } : current);
      notify(tr("La renovación automática fue cancelada. Tu acceso se conserva hasta el final del período pagado."), "success");
      await refreshAuthProfile();
    } catch (error) {
      console.error("Error al cancelar Premium:", error);
      notify(error?.message || "No se pudo cancelar la suscripción. Intentá nuevamente.", "error");
    } finally { setPremiumSubscriptionBusy(false); }
  };

  const loadAdminPanel = useCallback(async () => {
    if (!authUser || !["ceo", "admin"].includes(authProfile?.role)) {
      setAdminError(tr("No tenés permisos para acceder al panel administrativo."));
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

  const loadAuditLogs = useCallback(async () => {
    if (!authUser || authProfile?.role !== "ceo") {
      setAuditLogs([]);
      setAuditTotal(0);
      setAuditError(tr("El registro de auditoría está disponible únicamente para el CEO."));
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

  // Solo el CEO puede conceder o descontar días de prueba Premium.
  const adjustPremiumDays = async (targetUser, action) => {
    if (authProfile?.role !== "ceo" || !targetUser?.id || targetUser.role === "ceo" || !targetUser.email) return;
    const verb = action === "grant_premium_days" ? "conceder" : "quitar";
    const rawDays = window.prompt(`¿Cuántos días querés ${verb} a ${targetUser.email}? (1 a 3650)`, "7");
    if (rawDays === null) return;
    const days = Number(rawDays.trim());
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      setAdminError(tr("Ingresá una cantidad entera de días entre 1 y 3650."));
      return;
    }
    if (action === "remove_premium_days" && (!targetUser.premium_until || new Date(targetUser.premium_until).getTime() <= Date.now())) {
      setAdminError(tr("Esta cuenta no tiene Premium vigente para descontar."));
      return;
    }
    if (!window.confirm(`Confirmá: ${verb} ${days} día(s) de Premium a ${targetUser.email}. Esta acción modifica el vencimiento de su plan.`)) return;

    setAdminActionBusy(targetUser.id);
    setAdminError("");
    setAdminNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action, email: targetUser.email, days }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || `No se pudieron ${verb} los días Premium.`);
      const until = data.target?.premium_until || data.grant?.premium_until || data.adjustment?.premium_until;
      setAdminNotice(
        action === "grant_premium_days"
          ? `Se concedieron ${days} días Premium a ${targetUser.email}.`
          : `Se quitaron ${days} días Premium a ${targetUser.email}.`
      );
      if (until) setAdminNotice((current) => `${current} Nuevo vencimiento: ${new Date(until).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })}.`);
      await loadAdminPanel();
      if (authProfile?.role === "ceo") await loadAuditLogs();
    } catch (error) {
      console.error("Error al ajustar días Premium:", error);
      setAdminError(error.message || "No se pudieron modificar los días Premium.");
    } finally {
      setAdminActionBusy("");
    }
  };

  // Solo el CEO puede promover o quitar administradores. El servidor vuelve a validar el permiso.
  const changeUserRole = async (targetUser) => {
    if (authProfile?.role !== "ceo" || !targetUser?.id || targetUser.role === "ceo") return;
    if (targetUser.id === authUser?.id) {
      setAdminError(tr("No podés modificar tu propio rol."));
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
      setAdminError(tr("No podés suspender tu propia cuenta."));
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
      }
    }
  }, [activePage, loadAdminPanel, loadAuditLogs, authProfile?.role]);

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
          setAuthMessage(tr("Te enviamos un correo para verificar tu cuenta. Revisá tu bandeja de entrada y spam."));
        } else {
          setAuthMessage(tr("¡Tu cuenta fue creada correctamente!"));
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
            throw new Error(tr("Esta cuenta está suspendida. Contactá al equipo de fastqr para solicitar ayuda."));
          }
          throw signInError;
        }
        setAuthMessage(tr("¡Iniciaste sesión correctamente!"));
        setAuthMode("account");
      } else if (authMode === "update-password") {
        const { error: updateError } = await supabase.auth.updateUser({ password: authPassword });
        if (updateError) throw updateError;
        setAuthMessage(tr("Tu contraseña se actualizó correctamente."));
        setAuthMode("account");
      } else {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(authEmail.trim(), {
          redirectTo: window.location.origin
        });
        if (resetError) throw resetError;
        setAuthMessage(tr("Si el correo está registrado, recibirás un enlace para restablecer tu contraseña."));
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
      setProfileError(tr("Ingresá un nombre para continuar."));
      setProfileNotice("");
      return;
    }
    if (cleanName.length > 100) {
      setProfileError(tr("El nombre no puede superar los 100 caracteres."));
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
        .select("id, email, full_name, plan, role, premium_until, pro_until, is_suspended")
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
      setPasswordError(tr("La contraseña debe tener al menos 8 caracteres."));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(tr("Las contraseñas no coinciden."));
      return;
    }

    const hasPasswordProvider = (authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email"));
    if (hasPasswordProvider && !currentPassword) {
      setPasswordError(tr("Ingresá tu contraseña actual para continuar."));
      return;
    }

    setPasswordSaving(true);
    try {
      if (hasPasswordProvider) {
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email: authUser?.email || "",
          password: currentPassword,
        });
        if (reauthError) throw new Error(tr("La contraseña actual no es correcta."));
      } else {
        throw new Error(tr("Tu cuenta utiliza Google u otro proveedor. Solicitá un enlace de recuperación desde el acceso de fastqr para establecer una contraseña."));
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPasswordNotice("Tu contraseña se actualizó correctamente.");
    } catch (error) {
      setPasswordError(error.message || "No se pudo cambiar la contraseña. Volvé a iniciar sesión e intentá nuevamente.");
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleAccountDelete = async (event) => {
    event.preventDefault();
    setDeleteAccountError("");
    if (deleteConfirmationText !== "DELETE") {
      setDeleteAccountError(tr("Escribí DELETE exactamente para confirmar."));
      return;
    }
    const hasEmailPasswordProvider = authUser?.app_metadata?.providers?.includes("email")
      || authUser?.identities?.some((identity) => identity.provider === "email");
    if (!hasEmailPasswordProvider && authUser?.last_sign_in_at
      && Date.now() - new Date(authUser.last_sign_in_at).getTime() > 10 * 60 * 1000) {
      setDeleteAccountError(tr("Por seguridad, cerrá sesión e ingresá nuevamente con tu proveedor (por ejemplo, Google) antes de eliminar la cuenta."));
      return;
    }
    if ((authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email")) && !deleteCurrentPassword) {
      setDeleteAccountError(tr("Ingresá tu contraseña actual para verificar tu identidad."));
      return;
    }
    if (!window.confirm(tr("Esta acción es irreversible. Se eliminarán tus datos personales y contenidos, y se conservarán únicamente registros económicos anonimizados. ¿Continuar?"))) return;
    setDeleteAccountBusy(true);
    try {
      if ((authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email"))) {
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email: authUser.email || "",
          password: deleteCurrentPassword,
        });
        if (reauthError) throw new Error(tr("La contraseña actual no es correcta."));
      }
      const { data, error } = await supabase.functions.invoke("delete-account", {
        body: { confirmation: "DELETE" }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "No se pudo eliminar la cuenta.");
      await supabase.auth.signOut({ scope: "global" });
      setAuthUser(null);
      setAuthProfile(null);
      setDeleteConfirmationText("");
      setDeleteCurrentPassword("");
      setDeleteAccountError("");
      setActivePage("home");
      notify(tr("Tu cuenta fue eliminada correctamente."), "success");
    } catch (error) {
      console.error("Error al eliminar la cuenta:", error);
      setDeleteAccountError(error?.message || "No se pudo eliminar la cuenta. Iniciá sesión nuevamente e intentá otra vez.");
    } finally {
      setDeleteAccountBusy(false);
    }
  };

  const handlePasswordRecoveryForOAuth = async () => {
    if (!authUser?.email) return;
    setPasswordError("");
    setPasswordNotice("");
    setPasswordSaving(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(authUser.email, { redirectTo: window.location.origin });
      if (error) throw error;
      setPasswordNotice("Te enviamos un enlace para establecer una contraseña. Revisá tu correo y la carpeta de spam.");
    } catch (error) {
      setPasswordError(error.message || "No se pudo enviar el enlace de recuperación.");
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
          redirectTo: window.location.origin,
          // Al cambiar de cuenta, evita que Google reutilice silenciosamente
          // la sesión anterior y permite elegir otra cuenta del navegador.
          queryParams: { prompt: "select_account" }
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

  const requestSignOut = () => {
    closeNavigationMenu();
    setSignOutConfirmOpen(true);
  };

  const handleSwitchAccount = async (email = "") => {
    closeNavigationMenu();
    setAuthBusy(true);
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    setAuthBusy(false);
    if (signOutError) {
      notify(signOutError.message || "No se pudo cambiar de cuenta.", "error");
      return;
    }
    setAuthProfile(null);
    setAuthEmail(email);
    setAuthPassword("");
    setAuthMode("login");
    setAuthError("");
    setAuthMessage(tr("Ingresá con la cuenta que querés utilizar."));
    setAuthModalOpen(true);
  };

  const handleAddAccount = () => handleSwitchAccount("");

  const handleSignOut = async () => {
    setSignOutConfirmOpen(false);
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
    setAuthMessage(tr("Cerraste sesión correctamente."));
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
      setHistoryItems([]);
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

  const [qrType, setQrType] = useState(() => {
    const requestedType = new URLSearchParams(window.location.search).get("tipo");
    return ["url", "whatsapp", "wifi", "instagram", "pdf", "vcard"].includes(requestedType) ? requestedType : "url";
  });
  const [wifiName, setWifiName] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [wifiSecurity, setWifiSecurity] = useState("WPA");
  const [wifiHidden, setWifiHidden] = useState(false);
  const [vcardName, setVcardName] = useState("");
  const [vcardPhone, setVcardPhone] = useState("");
  const [vcardEmail, setVcardEmail] = useState("");
  const [vcardOrganization, setVcardOrganization] = useState("");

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
  const [customDotsColorEnabled, setCustomDotsColorEnabled] = useState(false);
  const [customDotsColor, setCustomDotsColor] = useState("#171717");
  const [customCornerSquareColorEnabled, setCustomCornerSquareColorEnabled] = useState(false);
  const [customCornerSquareColor, setCustomCornerSquareColor] = useState("#171717");
  const [customCornerDotColorEnabled, setCustomCornerDotColorEnabled] = useState(false);
  const [customCornerDotColor, setCustomCornerDotColor] = useState("#171717");
  const [quietZone, setQuietZone] = useState(16);
  const [errorCorrectionLevel, setErrorCorrectionLevel] = useState("H");

  const [generated, setGenerated] = useState(false);

  // Calidad de salida del QR. La vista previa se adapta visualmente al espacio disponible.
  const [qrResolution, setQrResolution] = useState(1024);
  const [transparentBackground, setTransparentBackground] = useState(false);

  // Premium se determina por la fecha de vencimiento validada en el perfil.
  const isPremiumActive = authProfile?.role === "ceo" || Boolean(authProfile?.premium_until && new Date(authProfile.premium_until).getTime() > Date.now());
  const isProActive = Boolean(authProfile?.pro_until && new Date(authProfile.pro_until).getTime() > Date.now());
  // Todas las funciones del generador principal (estático) son gratuitas para todos.
  // Premium y los créditos aplican solo a QR dinámicos, enlaces cortos y otros servicios.
  const generatorUnlocked = true;

  const [loading, setLoading] = useState(false);
  const [qrSuccessVisible, setQrSuccessVisible] = useState(false);
  // Indica si ya se dibujó un QR: durante la carga se muestra difuminado debajo de la animación.
  const [hasRenderedQr, setHasRenderedQr] = useState(false);
  const [manualRefreshKey, setManualRefreshKey] = useState(0);

  const [error, setError] = useState("");

  // Logo opcional que se coloca en el centro del código QR.
  const logoInputRef = useRef(null);
  const [logoData, setLogoData] = useState("");
  const [logoForQr, setLogoForQr] = useState("");
  const [logoFileName, setLogoFileName] = useState("");
  const [logoSize, setLogoSize] = useState(25);
  const [logoWhiteBackground, setLogoWhiteBackground] = useState(true);
  const [logoRemoveWhiteBackground, setLogoRemoveWhiteBackground] = useState(false);
  const [logoRemoveAllWhites, setLogoRemoveAllWhites] = useState(false);
  const [logoBackgroundKeyColor, setLogoBackgroundKeyColor] = useState("#ffffff");
  const [logoWhiteTolerance, setLogoWhiteTolerance] = useState(45);
  const [logoError, setLogoError] = useState("");
  const [logoPresetId, setLogoPresetId] = useState(null);
  const editorScrollRef = useRef(null);

  // ===== Estudio de diseño: deshacer/rehacer, estilos guardados y análisis =====
  const designSnapshot = useMemo(() => ({
    color, qrColorMode, qrGradientType, qrGradientColor1, qrGradientColor2, qrGradientRotation,
    backgroundColor, backgroundMode, backgroundGradientType, backgroundGradientColor1,
    backgroundGradientColor2, backgroundGradientRotation, dotStyle, cornerSquareStyle, cornerDotStyle,
    customDotsColorEnabled, customDotsColor, customCornerSquareColorEnabled, customCornerSquareColor,
    customCornerDotColorEnabled, customCornerDotColor, quietZone, errorCorrectionLevel
  }), [
    color, qrColorMode, qrGradientType, qrGradientColor1, qrGradientColor2, qrGradientRotation,
    backgroundColor, backgroundMode, backgroundGradientType, backgroundGradientColor1,
    backgroundGradientColor2, backgroundGradientRotation, dotStyle, cornerSquareStyle, cornerDotStyle,
    customDotsColorEnabled, customDotsColor, customCornerSquareColorEnabled, customCornerSquareColor,
    customCornerDotColorEnabled, customCornerDotColor, quietZone, errorCorrectionLevel
  ]);

  const applyDesign = useCallback((design) => {
    if (!design || typeof design !== "object") return;
    const setters = {
      color: setColor, qrColorMode: setQrColorMode, qrGradientType: setQrGradientType,
      qrGradientColor1: setQrGradientColor1, qrGradientColor2: setQrGradientColor2,
      qrGradientRotation: setQrGradientRotation, backgroundColor: setBackgroundColor,
      backgroundMode: setBackgroundMode, backgroundGradientType: setBackgroundGradientType,
      backgroundGradientColor1: setBackgroundGradientColor1, backgroundGradientColor2: setBackgroundGradientColor2,
      backgroundGradientRotation: setBackgroundGradientRotation, dotStyle: setDotStyle,
      cornerSquareStyle: setCornerSquareStyle, cornerDotStyle: setCornerDotStyle,
      customDotsColorEnabled: setCustomDotsColorEnabled, customDotsColor: setCustomDotsColor,
      customCornerSquareColorEnabled: setCustomCornerSquareColorEnabled, customCornerSquareColor: setCustomCornerSquareColor,
      customCornerDotColorEnabled: setCustomCornerDotColorEnabled, customCornerDotColor: setCustomCornerDotColor,
      quietZone: setQuietZone, errorCorrectionLevel: setErrorCorrectionLevel
    };
    DESIGN_KEYS.forEach((key) => {
      if (design[key] === undefined) return;
      if ((key === "qrColorMode" || key === "backgroundMode") && design[key] === "gradient" && !generatorUnlocked) {
        setters[key]("solid");
        return;
      }
      setters[key](design[key]);
    });
  }, [generatorUnlocked]);

  const designHistory = useDesignHistory(designSnapshot, applyDesign);
  const [savedStyles, setSavedStyles] = useState(loadSavedStyles);

  // Planes y pagos es visible para todos: ahí también se puede cargar un código promocional.
  const goPremium = () => navigateToPage("billing");

  const shuffleDesign = () => {
    applyDesign(randomDesign({ allowGradient: generatorUnlocked }));
  };

  const swapDesignColors = () => {
    if (qrColorMode === "gradient" || backgroundMode === "gradient") {
      notify(translateText(language, "Para invertir, usá colores sólidos en el código y el fondo."), "info");
      return;
    }
    setColor(backgroundColor);
    setBackgroundColor(color);
  };

  const saveCurrentStyle = () => {
    const name = window.prompt(translateText(language, "Nombre para este estilo"), `${translateText(language, "Estilo")} ${savedStyles.length + 1}`);
    if (name === null) return;
    const entry = { id: `${Date.now()}`, name: name.trim().slice(0, 28) || `${translateText(language, "Estilo")} ${savedStyles.length + 1}`, design: designSnapshot };
    const next = [entry, ...savedStyles].slice(0, MAX_SAVED_STYLES);
    setSavedStyles(next);
    if (persistSavedStyles(next)) notify(translateText(language, "Estilo guardado en este navegador."), "success");
  };

  const deleteSavedStyle = (id) => {
    const next = savedStyles.filter((item) => item.id !== id);
    setSavedStyles(next);
    persistSavedStyles(next);
  };

  const qrAnalysis = useMemo(() => analyzeDesign(designSnapshot, {
    hasLogo: Boolean(logoForQr), logoSize, transparentBackground, language
  }), [designSnapshot, logoForQr, logoSize, transparentBackground, language]);

  useEffect(() => {
    if (activePage !== "home") return undefined;
    const onKeyDown = (event) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) { event.preventDefault(); designHistory.undo(); }
      else if ((key === "z" && event.shiftKey) || key === "y") { event.preventDefault(); designHistory.redo(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePage, designHistory]);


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
      margin: quietZone,
      qrOptions: { errorCorrectionLevel },

      dotsOptions: {
        ...(customDotsColorEnabled
          ? { color: customDotsColor, gradient: undefined }
          : qrColorOptions),
        type: getLibraryDotStyle(dotStyle)
      },

      cornersSquareOptions: {
        ...(customCornerSquareColorEnabled
          ? { color: customCornerSquareColor, gradient: undefined }
          : qrColorOptions),
        type: cornerSquareStyle
      },

      cornersDotOptions: {
        ...(customCornerDotColorEnabled
          ? { color: customCornerDotColor, gradient: undefined }
          : qrColorOptions),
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
    customDotsColorEnabled,
    customDotsColor,
    customCornerSquareColorEnabled,
    customCornerSquareColor,
    customCornerDotColorEnabled,
    customCornerDotColor,
    quietZone,
    errorCorrectionLevel,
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

      margin: 16,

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

  // El generador se desmonta visualmente al navegar a otras herramientas.
  // Al volver, React crea un nuevo contenedor: reinsertamos en él el QR
  // existente para que la vista previa vuelva a mostrarse (sin regenerarlo).
  useEffect(() => {
    if (activePage !== "home" || !qrContainerRef.current || !qrCodeRef.current) return;
    const container = qrContainerRef.current;
    container.replaceChildren();
    qrCodeRef.current.append(container);
  }, [activePage]);



  const types = [
    { id: "url", name: "Página web / Enlace", icon: Link },
    { id: "whatsapp", name: "WhatsApp", icon: MessageCircle },
    { id: "wifi", name: "Wi-Fi", icon: Wifi },
    { id: "instagram", name: "Instagram", icon: Camera },
    { id: "pdf", name: "PDF / Archivo", icon: FileText },
    { id: "vcard", name: "Contacto", icon: Contact }
  ];

  const escapeWifiValue = (value) => String(value).replace(/([\\;,:"])/g, "\\$1");

  const getQRData = () => {

    if (qrType === "whatsapp") {
      const phone = content.replace(/\D/g, "");
      if (phone.length < 8 || phone.length > 15) {
        throw new Error(tr("Ingresá un número de WhatsApp válido con código de país."));
      }
      return `https://wa.me/${phone}`;
    }

    if (qrType === "wifi") {
      const ssid = wifiName.trim();
      if (!ssid) throw new Error(tr("Ingresá el nombre de la red Wi-Fi."));
      if (ssid.length > 32) throw new Error(tr("El nombre de la red Wi-Fi no puede superar 32 caracteres."));
      if (wifiSecurity !== "nopass" && !wifiPassword) throw new Error(tr("Ingresá la contraseña de la red Wi-Fi."));
      if (wifiPassword.length > 63) throw new Error(tr("La contraseña Wi-Fi no puede superar 63 caracteres."));
      const passwordPart = wifiSecurity === "nopass" ? "" : `P:${escapeWifiValue(wifiPassword)};`;
      return `WIFI:T:${wifiSecurity};S:${escapeWifiValue(ssid)};${passwordPart}H:${wifiHidden ? "true" : "false"};;`;
    }
    if (qrType === "text") {
      const value = content.trim();
      if (!value) throw new Error(tr("Escribí el texto que querés incluir en el QR."));
      if (value.length > 2000) throw new Error(tr("El texto no puede superar los 2000 caracteres."));
      return value;
    }
    if (qrType === "vcard") {
      if (!vcardName.trim() && content.trim().startsWith("BEGIN:VCARD")) return content.trim();
      const name = vcardName.trim();
      if (!name) throw new Error(tr("Ingresá el nombre del contacto."));
      if (!vcardPhone.trim() && !vcardEmail.trim()) throw new Error(tr("Ingresá al menos un teléfono o correo."));
      const esc = (value) => String(value || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
      return ["BEGIN:VCARD","VERSION:3.0",`FN:${esc(name)}`,vcardOrganization.trim() ? `ORG:${esc(vcardOrganization)}` : "",vcardPhone.trim() ? `TEL;TYPE=CELL:${esc(vcardPhone)}` : "",vcardEmail.trim() ? `EMAIL:${esc(vcardEmail)}` : "","END:VCARD"].filter(Boolean).join("\r\n");
    }
    if (qrType === "instagram") {
      const handle = content.trim().replace(/^@/, "");
      let username = handle;
      if (/^https?:\/\//i.test(handle)) {
        try {
          const parsed = new URL(handle);
          if (!/(^|\.)instagram\.com$/i.test(parsed.hostname)) throw new Error();
          username = parsed.pathname.split("/").filter(Boolean)[0] || "";
        } catch {
          throw new Error(tr("Ingresá un usuario o enlace válido de Instagram."));
        }
      }
      if (!/^[A-Za-z0-9._]{1,30}$/.test(username)) {
        throw new Error(tr("Ingresá un usuario o enlace válido de Instagram."));
      }
      return `https://www.instagram.com/${username}/`;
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

      throw new Error(tr("Ingresá una dirección web válida, comenzando con https://"));

    }

  };

  // Generación automática: evita resultados fuera de orden y confirma el render real.
  useEffect(() => {
    const token = ++qrGenerationTokenRef.current;
    let ready = false;
    let successTimer = null;
    let finishTimer = null;
    // Duración mínima de la animación de carga, para que se perciba el proceso.
    const MIN_LOADING_MS = 1000;
    const startedAt = performance.now();

    setQrSuccessVisible(false);

    if (!qrCodeRef.current) return undefined;

    const hasRequiredInput = qrType === "wifi" ? Boolean(wifiName.trim())
      : qrType === "vcard" ? Boolean(vcardName.trim() || content.trim()) : Boolean(content.trim());
    if (!hasRequiredInput) {
      setGenerated(false);
      setLoading(false);
      setHasRenderedQr(false);
      setError("");
      return undefined;
    }

    // La validación espera a que la persona deje de escribir: un enlace a medio
    // escribir no debe borrar el QR anterior ni mostrar errores antes de tiempo.
    setError("");
    setLoading(true);
    setGenerated(false);

    const timer = window.setTimeout(async () => {
      let data;
      try {
        data = getQRData();
      } catch (validationError) {
        if (token !== qrGenerationTokenRef.current) return;
        ready = true;
        setLoading(false);
        setHasRenderedQr(false);
        setError(validationError.message || "Revisá el contenido ingresado.");
        return;
      }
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
          throw new Error(tr("No se pudo preparar la imagen del código QR."));
        }
        if (token !== qrGenerationTokenRef.current) return;

        ready = true;
        const remaining = Math.max(0, MIN_LOADING_MS - (performance.now() - startedAt));
        finishTimer = window.setTimeout(() => {
          if (token !== qrGenerationTokenRef.current) return;
          setLoading(false);
          setError("");
          setHasRenderedQr(true);
          // El check aparece sobre el QR mientras se enfoca.
          setQrSuccessVisible(true);
          successTimer = window.setTimeout(() => {
            if (token !== qrGenerationTokenRef.current) return;
            setQrSuccessVisible(false);
            setGenerated(true);
          }, 520);
        }, remaining);
      } catch (generationError) {
        if (token !== qrGenerationTokenRef.current) return;
        setGenerated(false);
        setLoading(false);
        setQrSuccessVisible(false);
        setError(generationError.message || "No se pudo actualizar el código QR.");
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
      if (finishTimer !== null) window.clearTimeout(finishTimer);
      if (successTimer !== null) window.clearTimeout(successTimer);
      if (!ready && token === qrGenerationTokenRef.current) {
        qrGenerationTokenRef.current += 1;
      }
    };
  }, [
    authUser?.id,
    qrType,
    content,
    wifiName,
    wifiPassword,
    wifiSecurity,
    wifiHidden,
    vcardName,
    vcardPhone,
    vcardEmail,
    vcardOrganization,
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
    getDesignOptions,
    manualRefreshKey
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
    customDotsColorEnabled,
    customDotsColor,
    customCornerSquareColorEnabled,
    customCornerSquareColor,
    customCornerDotColorEnabled,
    customCornerDotColor,
    quietZone,
    errorCorrectionLevel,
    logoForQr,
    logoData,
    logoFileName,
    logoSize,
    logoWhiteBackground,
    logoRemoveWhiteBackground,
    logoRemoveAllWhites,
    logoBackgroundKeyColor,
    logoWhiteTolerance
  });

  const saveQrToHistory = async () => {
    // QR history is an account feature; never persist Wi-Fi credentials.
    if (!authUser || qrType === "wifi") return false;
    const label = qrType === "vcard" ? vcardName.trim()
      : qrType === "whatsapp" ? `WhatsApp ${content.trim()}`
      : qrType === "wifi" ? "Red Wi-Fi"
      : qrType === "pdf" ? content.trim().replace(/^https?:\/\//, "").split(/[/?#]/)[0]
      : qrType === "text" ? content.trim().slice(0, 80)
      : qrType === "instagram" ? `Instagram ${content.trim()}`
      : (content.trim().replace(/^https?:\/\//, "").split(/[/?#]/)[0] || "Página web");
    const item = {
      name: label.slice(0, 100),
      qr_type: qrType,
      content: qrType === "vcard" ? getQRData() : content.trim(),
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
    }
    setHistoryNotice("QR guardado en Mis QR.");
    return true;
  };

  const afterQrDownload = async () => {
    if (!authUser) {
      notify(tr("¡Tu QR está listo! Para guardar tus códigos en fastqr y encontrarlos cuando vuelvas, iniciá sesión o creá una cuenta gratuita."), "success", 6500);
      return;
    }
    if (qrType === "wifi") {
      notify(tr("¡QR descargado! Por seguridad, los datos de acceso Wi-Fi no se guardan en tu historial."), "success", 6000);
      return;
    }
    try {
      await saveQrToHistory();
      notify(tr("¡QR descargado y guardado en Mis QR!"), "success");
    } catch (historySaveError) {
      const message = "El QR se descargó, pero no pudimos guardarlo en tu historial: " + (historySaveError.message || "error desconocido");
      setError(message);
      notify(message, "warning");
    }
  };



  const prepareLogoImage = (source, withWhiteBackground, removeWhiteBackground = false, tolerance = 45, removeAllWhites = false, keyColor = "#ffffff") => {
    return new Promise((resolve, reject) => {
      const image = new Image();

      image.onload = () => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");

        if (!context) {
          reject(new Error(tr("No se pudo procesar la imagen.")));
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

        // Eliminación opcional de blancos: se ejecuta localmente en el navegador.
        // Conserva píxeles coloreados y suaviza los bordes para evitar halos duros.
        if (removeWhiteBackground && !withWhiteBackground) {
          const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
          const pixels = imageData.data;
          const pixelCount = canvas.width * canvas.height;
          if (removeAllWhites) {
            // Modo monocromático recomendado: transforma la luminosidad en alfa.
            // El blanco desaparece, el negro queda opaco y los grises de los bordes
            // se convierten en transparencia parcial para conservar curvas finas.
            // También normaliza el color del trazo a negro puro.
            const whiteCutoff = Math.max(160, Math.min(235, 255 - Number(tolerance) * 1.2));
            const blackCutoff = 72;
            const transitionRange = whiteCutoff - blackCutoff;
            for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex += 1) {
              const offset = pixelIndex * 4;
              const sourceAlpha = pixels[offset + 3];
              if (sourceAlpha === 0) continue;

              const red = pixels[offset];
              const green = pixels[offset + 1];
              const blue = pixels[offset + 2];
              // Luminancia perceptual: detecta mejor los tonos que el promedio RGB.
              const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
              let opacity = (whiteCutoff - luminance) / transitionRange;
              opacity = Math.max(0, Math.min(1, opacity));
              // Smoothstep para evitar bordes dentados y halos grises.
              opacity = opacity * opacity * (3 - 2 * opacity);

              pixels[offset] = 0;
              pixels[offset + 1] = 0;
              pixels[offset + 2] = 0;
              pixels[offset + 3] = Math.round(sourceAlpha * opacity);
            }
            context.putImageData(imageData, 0, 0);
            resolve(canvas.toDataURL("image/png"));
            return;
          }

          // Modo a color: elimina el color de fondo elegido en toda la imagen,
          // manteniendo los colores originales del logo y suavizando los bordes.
          const key = keyColor.match(/^#[0-9a-f]{6}$/i)
            ? [parseInt(keyColor.slice(1, 3), 16), parseInt(keyColor.slice(3, 5), 16), parseInt(keyColor.slice(5, 7), 16)]
            : [255, 255, 255];
          const toleranceRadius = 24 + Number(tolerance) * 1.35;
          const softRange = 34;
          for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex += 1) {
            const offset = pixelIndex * 4;
            const sourceAlpha = pixels[offset + 3];
            if (sourceAlpha === 0) continue;
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];
            const distance = Math.sqrt(
              (red - key[0]) ** 2 +
              (green - key[1]) ** 2 +
              (blue - key[2]) ** 2
            );
            let opacity = (distance - toleranceRadius) / softRange;
            opacity = Math.max(0, Math.min(1, opacity));
            opacity = opacity * opacity * (3 - 2 * opacity);
            pixels[offset + 3] = Math.round(sourceAlpha * opacity);
          }
          context.putImageData(imageData, 0, 0);
          resolve(canvas.toDataURL("image/png"));
          return;

        }

        resolve(canvas.toDataURL("image/png"));
      };

      image.onerror = () => reject(new Error(tr("No se pudo leer esa imagen.")));
      image.src = source;
    });
  };

  const handleLogoUpload = async (event) => {
    setLogoPresetId(null);
    if (!generatorUnlocked) {
      event.target.value = "";
      return;
    }
    const file = event.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/svg+xml"];
    if (!allowedTypes.includes(file.type)) {
      setLogoError(tr("Usá una imagen PNG, JPG o SVG."));
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setLogoError(tr("La imagen no puede superar los 5 MB."));
      event.target.value = "";
      return;
    }

    try {
      setLogoError("");
      const source = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(tr("No se pudo cargar el archivo.")));
        reader.readAsDataURL(file);
      });

      const preparedImage = await prepareLogoImage(source, logoWhiteBackground, logoRemoveWhiteBackground, logoWhiteTolerance, logoRemoveAllWhites, logoBackgroundKeyColor);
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
      const preparedImage = await prepareLogoImage(logoData, checked, logoRemoveWhiteBackground, logoWhiteTolerance, logoRemoveAllWhites, logoBackgroundKeyColor);
      setLogoForQr(preparedImage);
    } catch {
      setLogoError(tr("No se pudo actualizar el fondo del logo."));
    }
  };

  const toggleLogoWhiteRemoval = async (checked) => {
    setLogoRemoveWhiteBackground(checked);
    if (!logoData) return;
    try {
      const preparedImage = await prepareLogoImage(logoData, logoWhiteBackground, checked, logoWhiteTolerance, logoRemoveAllWhites, logoBackgroundKeyColor);
      setLogoForQr(preparedImage);
      setLogoError("");
    } catch {
      setLogoError(tr("No se pudo quitar el fondo blanco del logo."));
    }
  };

  const toggleLogoRemoveAllWhites = async (checked) => {
    setLogoRemoveAllWhites(checked);
    if (!logoData || !logoRemoveWhiteBackground || logoWhiteBackground) return;
    try {
      const preparedImage = await prepareLogoImage(logoData, false, true, logoWhiteTolerance, checked, logoBackgroundKeyColor);
      setLogoForQr(preparedImage);
      setLogoError("");
    } catch {
      setLogoError(tr("No se pudieron procesar los blancos del logo."));
    }
  };

  const updateLogoBackgroundKeyColor = async (value) => {
    setLogoBackgroundKeyColor(value);
    if (!logoData || !logoRemoveWhiteBackground || logoWhiteBackground || logoRemoveAllWhites) return;
    try {
      const preparedImage = await prepareLogoImage(logoData, false, true, logoWhiteTolerance, false, value);
      setLogoForQr(preparedImage);
      setLogoError("");
    } catch {
      setLogoError(tr("No se pudo actualizar el color de fondo del logo."));
    }
  };

  const updateLogoWhiteTolerance = async (value) => {
    setLogoWhiteTolerance(value);
    if (!logoData || !logoRemoveWhiteBackground || logoWhiteBackground) return;
    try {
      const preparedImage = await prepareLogoImage(logoData, false, true, value, logoRemoveAllWhites, logoBackgroundKeyColor);
      setLogoForQr(preparedImage);
      setLogoError("");
    } catch {
      setLogoError(tr("No se pudo ajustar la eliminación del fondo."));
    }
  };

  const removeLogo = () => {
    setLogoPresetId(null);
    setLogoData("");
    setLogoForQr("");
    setLogoFileName("");
    setLogoError("");
    if (logoInputRef.current) logoInputRef.current.value = "";
  };

  const downloadQrAs = async (format) => {
    if (!generated || !qrCodeRef.current) return;

    let printWindow = null;
    let imageUrl = "";

    try {
      // Abrimos la ventana antes del await para evitar que el navegador bloquee el PDF.
      if (format === "pdf") {
        printWindow = window.open("", "_blank");
        if (!printWindow) {
          throw new Error(tr("Permití las ventanas emergentes para guardar el PDF."));
        }
        printWindow.opener = null;
        printWindow.document.write(`<!doctype html><html lang="${language === "en" ? "en" : "es"}"><head><meta charset="utf-8"><title>${tr("fastqr - Guardar código QR en PDF")}</title></head><body>${tr("Preparando el código QR...")}</body></html>`);
        printWindow.document.close();
      }

      // Aplicamos los mismos límites de calidad y transparencia que la descarga PNG.
      const allowedResolution = generatorUnlocked ? 2048 : 1024;
      const exportResolution = Math.min(qrResolution, allowedResolution);
      const exportTransparent = generatorUnlocked && transparentBackground;
      const designOptions = getDesignOptions();

      qrCodeRef.current.update({
        width: exportResolution,
        height: exportResolution,
        ...designOptions,
        backgroundOptions: exportTransparent
          ? { color: "rgba(0, 0, 0, 0)", gradient: undefined }
          : designOptions.backgroundOptions
      });

      const blob = await qrCodeRef.current.getRawData(format === "svg" ? "svg" : "png");
      if (!blob) throw new Error(tr("No se pudo preparar el archivo."));

      if (format === "svg") {
        const downloadUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = downloadUrl;
        anchor.download = "fastqr.svg";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      } else if (format === "pdf") {
        imageUrl = URL.createObjectURL(blob);
        printWindow.document.open();
        printWindow.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>${tr("fastqr - Guardar código QR en PDF")}</title>
  <style>
    @page { size: A4; margin: 20mm; }
    html, body { margin: 0; min-height: 100%; background: #fff; }
    body { min-height: 90vh; display: grid; place-items: center; }
    img { display: block; width: min(150mm, 90vw); height: auto; image-rendering: pixelated; }
  </style>
</head>
<body>
  <img src="${imageUrl}" alt="Código QR fastqr">
  <script>
    window.addEventListener("load", () => { window.focus(); window.print(); });
    window.addEventListener("afterprint", () => window.close());
  <\/script>
</body>
</html>`);
        printWindow.document.close();
        window.setTimeout(() => URL.revokeObjectURL(imageUrl), 60000);
      } else {
        throw new Error(tr("Formato de descarga no compatible."));
      }

      if (format === "pdf") notify(tr("Se abrió la impresión: elegí «Guardar como PDF»."), "success");
      else notify("Archivo SVG preparado correctamente.", "success");
      await afterQrDownload();
    } catch (exportError) {
      if (printWindow && !printWindow.closed) printWindow.close();
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      notify(exportError.message || "No se pudo exportar el código QR.", "error");
    }
  };

  const downloadQR = async (extension = "png") => {
    if (!generated || !qrCodeRef.current) return;
    const safeExtension = ["png", "jpeg", "webp"].includes(extension) ? extension : "png";

    // Defensa adicional en la interfaz: nunca permitir exportar una calidad bloqueada.
    const allowedResolution = generatorUnlocked ? 2048 : 1024;
    const exportResolution = Math.min(qrResolution, allowedResolution);
    const exportTransparent = generatorUnlocked && transparentBackground;

    qrCodeRef.current.update({
      width: exportResolution,
      height: exportResolution,
      ...getDesignOptions(),
      backgroundOptions: exportTransparent
        ? { color: "rgba(0, 0, 0, 0)", gradient: undefined }
        : getDesignOptions().backgroundOptions
    });

    qrCodeRef.current.download({
      name: "fastqr",
      extension: safeExtension
    });
    await afterQrDownload();
  };

  // Prepara la imagen PNG exactamente como se descargaría.
  const getExportPngBlob = async () => {
    const allowedResolution = generatorUnlocked ? 2048 : 1024;
    const exportTransparent = generatorUnlocked && transparentBackground;
    const designOptions = getDesignOptions();
    qrCodeRef.current.update({
      width: Math.min(qrResolution, allowedResolution),
      height: Math.min(qrResolution, allowedResolution),
      ...designOptions,
      backgroundOptions: exportTransparent ? { color: "rgba(0, 0, 0, 0)", gradient: undefined } : designOptions.backgroundOptions
    });
    const blob = await qrCodeRef.current.getRawData("png");
    if (!(blob instanceof Blob) || !blob.size) throw new Error(tr("No se pudo preparar la imagen del código QR."));
    return blob;
  };

  const canShareFiles = typeof navigator !== "undefined" && typeof navigator.canShare === "function";
  const canCopyImage = typeof window !== "undefined" && typeof window.ClipboardItem === "function" && Boolean(navigator.clipboard?.write);

  const copyQrImage = async () => {
    if (!generated || !qrCodeRef.current) return;
    try {
      // Safari exige pasar la promesa directamente al ClipboardItem.
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": getExportPngBlob() })]);
      notify(tr("QR copiado. Pegalo donde quieras con Ctrl+V."), "success");
      await afterQrDownload();
    } catch {
      notify(tr("Tu navegador no permitió copiar la imagen. Probá descargarla."), "warning");
    }
  };

  const shareQrImage = async () => {
    if (!generated || !qrCodeRef.current) return;
    try {
      const blob = await getExportPngBlob();
      const file = new File([blob], "fastqr.png", { type: "image/png" });
      if (!navigator.canShare?.({ files: [file] })) throw new Error("unsupported");
      await navigator.share({ files: [file], title: "fastqr" });
      await afterQrDownload();
    } catch (shareError) {
      if (shareError?.name === "AbortError") return;
      notify(tr("Este dispositivo no permite compartir archivos. Descargá el QR y compartilo desde tu galería."), "info");
    }
  };

  const updateContent = (value) => {

    setContent(value);

    setGenerated(false);

    setError("");

  };

  const changeType = (type) => {

    setQrType(type);
    setContent("");
    setWifiName("");
    setWifiPassword("");
    setWifiSecurity("WPA");
    setWifiHidden(false);
    setVcardName("");
    setVcardPhone("");
    setVcardEmail("");
    setVcardOrganization("");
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
        setHistoryError(tr("No se pudo actualizar el historial de este navegador."));
      }
    }
  };

  const clearHistory = async () => {
    if (!window.confirm(tr("¿Querés eliminar todos los QR de tu historial? Esta acción no se puede deshacer."))) return;
    setHistoryError("");
    if (authUser) {
      const { error: deleteError } = await supabase.from("qr_history").delete().eq("user_id", authUser.id);
      if (deleteError) {
        setHistoryError("No se pudo vaciar el historial: " + deleteError.message);
        return;
      }
    } else {
      try { localStorage.removeItem(HISTORY_STORAGE_KEY); }
      catch { setHistoryError(tr("No se pudo vaciar el historial del navegador.")); return; }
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
    setCustomDotsColorEnabled(design.customDotsColorEnabled ?? false);
    setCustomDotsColor(design.customDotsColor || "#171717");
    setCustomCornerSquareColorEnabled(design.customCornerSquareColorEnabled ?? false);
    setCustomCornerSquareColor(design.customCornerSquareColor || "#171717");
    setCustomCornerDotColorEnabled(design.customCornerDotColorEnabled ?? false);
    setCustomCornerDotColor(design.customCornerDotColor || "#171717");
    setQuietZone(design.quietZone ?? 16);
    setErrorCorrectionLevel(design.errorCorrectionLevel || "H");
    setLogoForQr(design.logoForQr || "");
    setLogoData(design.logoData || "");
    setLogoFileName(design.logoFileName || "");
    setLogoSize(design.logoSize ?? 25);
    setLogoWhiteBackground(design.logoWhiteBackground ?? true);
    setLogoRemoveWhiteBackground(design.logoRemoveWhiteBackground ?? false);
    setLogoRemoveAllWhites(design.logoRemoveAllWhites ?? false);
    setLogoBackgroundKeyColor(design.logoBackgroundKeyColor || "#ffffff");
    setLogoWhiteTolerance(design.logoWhiteTolerance ?? 45);
    setGenerated(false);
    setError("");
    setHistoryNotice("Configuración recuperada. La vista previa se actualizará automáticamente.");
    navigateToPage("home");
  };

  const navigateToPage = (page) => {
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const commit = () => {
      setActivePage(page);
      closeNavigationMenu();
    };
    // Transición suave entre secciones en navegadores compatibles.
    if (!reduceMotion && typeof document.startViewTransition === "function" && page !== activePage) {
      document.startViewTransition(() => {
        flushSync(commit);
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    } else {
      commit();
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    }
  };

  const handleContactSubmit = (event) => {
    event.preventDefault();
    const subject = `[fastqr] ${contactSubject}`;
    const body = [`Nombre: ${contactName.trim()}`, `Correo de respuesta: ${contactEmail.trim()}`, "", contactMessage.trim()].join("\n");
    window.location.href = `mailto:fastqr.support@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  useEffect(() => {
    if (!authUser) return;
    const path = window.location.pathname;
    const clearPaymentUrl = () => window.history.replaceState({}, "", "/");
    if (path === "/pagos/cancelado" || path === "/pagos/suscripcion/cancelada") {
      sessionStorage.removeItem("fastqr_pending_order");
      sessionStorage.removeItem("fastqr_pending_subscription");
      notify(tr("El proceso de pago fue cancelado. No se realizó ningún cobro."), "info");
      setActivePage("billing");
      clearPaymentUrl();
      return;
    }
    if (path.startsWith("/pagos/mercadopago/")) {
      const pendingSubscription = sessionStorage.getItem("fastqr_pending_mp_subscription");
      sessionStorage.removeItem("fastqr_pending_mp_payment");
      sessionStorage.removeItem("fastqr_pending_mp_subscription");
      const isFailure = path.endsWith("/fallido");
      const isPending = path.endsWith("/pendiente");
      if (isFailure) {
        notify(tr("Mercado Pago no aprobó la operación. No se acreditaron créditos ni Premium."), "warning");
      } else if (isPending) {
        notify(tr("Mercado Pago dejó el pago pendiente. fastqr actualizará el estado cuando llegue la confirmación."), "info");
      } else {
        notify(tr("Volviste de Mercado Pago. Estamos verificando la confirmación del pago desde nuestros servidores; si todavía no aparece, actualizá en unos segundos."), "info");
        refreshAuthProfile().catch(() => {});
      }
      setActivePage(pendingSubscription ? "profile" : "credits");
      clearPaymentUrl();
      return;
    }
    if (path === "/pagos/resultado") {
      const token = new URLSearchParams(window.location.search).get("token");
      let pending = null;
      try { pending = JSON.parse(sessionStorage.getItem("fastqr_pending_order") || "null"); } catch { pending = null; }
      if (!token || !pending?.recordId) { notify(tr("No encontramos los datos de esta operación. Revisá tus compras antes de volver a intentarlo."), "warning"); setActivePage("credits"); clearPaymentUrl(); return; }
      sessionStorage.removeItem("fastqr_pending_order");
      supabase.functions.invoke("paypal-capture-order", { body: { recordId: pending.recordId, paypalOrderId: token } })
        .then(async ({ data, error }) => {
          if (error || !data?.success) throw new Error(data?.error || error?.message || "No se pudo confirmar el pago.");
          await refreshAuthProfile();
          notify(tr("¡Pago confirmado! La acreditación fue procesada correctamente."), "success");
          setActivePage(data.productType === "premium" ? "profile" : "credits");
        })
        .catch((paymentError) => { notify(paymentError.message || "El pago todavía no pudo confirmarse. Actualizá la sección de compras.", "error"); setActivePage("credits"); })
        .finally(clearPaymentUrl);
      return;
    }
    if (path === "/pagos/suscripcion/resultado") {
      sessionStorage.removeItem("fastqr_pending_subscription");
      notify(tr("PayPal recibió tu aprobación. Estamos esperando la confirmación de la suscripción para activar Premium."), "info");
      setActivePage("profile");
      clearPaymentUrl();
    }
  }, [authUser]);

  // Indicador deslizante de la barra de herramientas: se mueve hasta la sección activa.
  useLayoutEffect(() => {
    const nav = primaryNavRef.current;
    if (!nav) return undefined;
    const place = () => {
      const active = nav.querySelector(".primary-tool-link.active");
      if (!active) {
        nav.style.setProperty("--ind-o", "0");
        return;
      }
      nav.style.setProperty("--ind-x", `${active.offsetLeft}px`);
      nav.style.setProperty("--ind-y", `${active.offsetTop}px`);
      nav.style.setProperty("--ind-w", `${active.offsetWidth}px`);
      nav.style.setProperty("--ind-h", `${active.offsetHeight}px`);
      nav.style.setProperty("--ind-o", "1");
    };
    place();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    observer?.observe(nav);
    window.addEventListener("resize", place);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [activePage, language]);

  const filteredHistoryItems = historyItems.filter((item) => {
    const matchesFilter = historyFilter === "all" || item.qr_type === historyFilter;
    const searchableText = `${item.name || ""} ${item.content || ""}`.toLowerCase();
    return matchesFilter && searchableText.includes(historySearch.trim().toLowerCase());
  });


  return (

    <div className="app">

      <div className="notification-stack" aria-live="polite" aria-atomic="false">
        {notifications.map((item) => {
          const Icon = item.type === "success" ? CheckCircle2 : item.type === "error" ? AlertCircle : item.type === "warning" ? AlertTriangle : Info;
          return (
            <div className={`app-notification notification-${item.type} ${item.exiting ? "is-exiting" : ""}`} key={item.id} role={item.type === "error" ? "alert" : "status"}>
              <Icon size={20} className="notification-icon" />
              <p>{item.message}</p>
              <button type="button" className="notification-dismiss" onClick={() => dismissNotification(item.id)} aria-label={tr("Cerrar notificación")}><X size={16} /></button>
            </div>
          );
        })}
      </div>

      <Analytics />

      {promoLandingVisible && !authUser && <div className="fq-campaign-overlay" role="presentation">
        <section className="fq-campaign-dialog" role="dialog" aria-modal="true" aria-labelledby="fq-campaign-title">
          <button type="button" className="fq-campaign-close" onClick={() => setPromoLandingVisible(false)} aria-label="Cerrar">×</button>
          <span className="fq-campaign-eyebrow">fastqr · LANZAMIENTO</span>
          <div className="fq-campaign-discount">50% OFF</div>
          <h1 id="fq-campaign-title">{tr("¡Probá fastqr Premium con un beneficio especial!")}</h1>
          <p>{tr("Activá tu cupón desde tu cuenta y disfrutá de un 50% de descuento en tu próxima compra de fastqr Pro, fastqr Premium o cupos extra (válido 15 días).")}</p>
          <ul>
            <li>{tr("Un beneficio individual vinculado a tu cuenta")}</li>
            <li>{tr("15 días desde el momento de la activación")}</li>
            <li>{tr("Sin afectar el generador gratuito ni exigir registro para crear QR normales")}</li>
          </ul>
          <button type="button" className="fq-campaign-primary" onClick={() => { setPromoLandingVisible(false); openAuthModal("login"); }}>{tr("Iniciar sesión y activar mi beneficio")}</button>
          <button type="button" className="fq-campaign-secondary" onClick={() => setPromoLandingVisible(false)}>{tr("Seguir usando fastqr gratis")}</button>
          <small>{tr("El cupón se activa una sola vez por cuenta. El descuento mensual se aplica al primer mes; las renovaciones vuelven al precio estándar.")}</small>
        </section>
      </div>}

      <a className="skip-link" href="#main-content">{tr("Saltar al contenido")}</a>

        <header className={`header ${headerVisible ? "header-visible" : "header-hidden"}`}>

        <a href="#top" className="logo" onClick={(event) => { event.preventDefault(); navigateToPage("home"); }}>

          <img src={activeTheme === "dark" ? "/branding/fastqr-logo-horizontal-reversed.svg" : "/branding/fastqr-logo-horizontal.svg"} alt="fastqr" className="brand-logo-image" width="143" height="48" />

        </a>

        <nav className="primary-tools-nav has-indicator" aria-label={t("nav.tools")} ref={primaryNavRef}>
          <button type="button" className={`primary-tool-link ${activePage === "home" ? "active" : ""}`} onClick={() => navigateToPage("home")} aria-label={t("nav.generator")} title={t("nav.generator")}>
            <QrCode size={19} aria-hidden="true" />
            <span>{t("nav.generator")}</span>
          </button>
          <button type="button" className={`primary-tool-link ${activePage === "dynamic-qr" ? "active" : ""}`} onClick={() => navigateToPage("dynamic-qr")} aria-label={t("nav.dynamic")} title={t("nav.dynamic")}>
            <Zap size={19} aria-hidden="true" />
            <span>{t("nav.dynamic")}</span>
          </button>
          <button type="button" className={`primary-tool-link ${activePage === "shortener" ? "active" : ""}`} onClick={() => navigateToPage("shortener")} aria-label={t("nav.shortener")} title={t("nav.shortener")}>
            <Link size={19} aria-hidden="true" />
            <span>{t("nav.shortener")}</span>
          </button>
        </nav>

        <div className="header-actions">
          <div className="language-switch" role="group" aria-label={t("language.label")}>
            <button type="button" className={language === "es" ? "active" : ""} aria-pressed={language === "es"} onClick={() => changeLanguage("es")}>ES</button>
            <span aria-hidden="true">|</span>
            <button type="button" className={language === "en" ? "active" : ""} aria-pressed={language === "en"} onClick={() => changeLanguage("en")}>EN</button>
          </div>

          <div className="navigation-menu-wrap" ref={navigationWrapRef}>

            <button

              type="button"

              className={`navigation-toggle ${navigationOpen ? "active" : ""}`}

              onClick={toggleNavigationMenu}

              aria-expanded={navigationOpen}

              aria-controls="navigation-panel"

              aria-label={navigationOpen ? tr("Cerrar menú de usuario") : tr("Abrir menú de usuario")}

            >
              {authUser ? (
                <>
                  <span className="user-avatar">
                    {(profileName || authUser.email || "U").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}
                  </span>
                  <span className="user-menu-name">{profileName || authUser.email?.split("@")[0] || tr("Mi cuenta")}</span>
                  <ChevronUp className={`navigation-chevron ${navigationOpen ? "is-open" : ""}`} size={16} aria-hidden="true" />
                </>
              ) : (
                <>
                  <UserRound size={18} />
                  <span>{tr("Ingresar")}</span>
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
                  <span>{authUser ? tr("Mi cuenta") : "Ingresar"}</span>
                </button>

                {authUser && (
                  <>
                    <div className="navigation-panel-divider" />
                    <span className="navigation-panel-title">{tr("Cuentas en este dispositivo")}</span>
                    {rememberedAccounts.map((account) => (
                      <button type="button" key={account.email} className={`navigation-account-item navigation-remembered-account ${account.email.toLowerCase() === authUser.email?.toLowerCase() ? "active" : ""}`} onClick={() => account.email.toLowerCase() !== authUser.email?.toLowerCase() && handleSwitchAccount(account.email)}>
                        <UserRound size={16} /><span>{account.email}</span>{account.email.toLowerCase() === authUser.email?.toLowerCase() && <small>{tr("Activa")}</small>}
                      </button>
                    ))}
                    <button type="button" className="navigation-account-item navigation-add-account" onClick={handleAddAccount}><Users size={16}/><span>{tr("Agregar / cambiar cuenta")}</span></button>
                    <div className="navigation-panel-divider" />
                    <button type="button" className={`navigation-account-item ${activePage === "security" ? "active" : ""}`} onClick={() => navigateToPage("security")}><ShieldCheck size={17}/><span>{tr("Seguridad")}</span></button>
                    <button type="button" className={`navigation-account-item ${activePage === "settings" ? "active" : ""}`} onClick={() => navigateToPage("settings")}><SlidersHorizontal size={17}/><span>{tr("Configuración")}</span></button>
                  </>
                )}
                <div className="navigation-panel-divider" />
                <span className="navigation-panel-title">{tr("Herramientas")}</span>

                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "home" ? "active" : ""}`}
                  onClick={() => navigateToPage("home")}
                >
                  <QrCode size={17} />
                  <span>{tr("Generador QR")}</span>
                </button>

                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "dynamic-qr" ? "active" : ""}`}
                  onClick={() => navigateToPage("dynamic-qr")}
                >
                  <QrCode size={17} />
                  <span>{tr("QR dinámicos")}</span>
                </button>
                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "shortener" ? "active" : ""}`}
                  onClick={() => navigateToPage("shortener")}
                >
                  <Link size={17} />
                  <span>{tr("Enlaces")}</span>
                </button>

                <div className="navigation-panel-divider" />
                <span className="navigation-panel-title">{tr("Mi espacio")}</span>
                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "history" ? "active" : ""}`}
                  onClick={() => navigateToPage("history")}
                >
                  <History size={17} />
                  <span>{tr("Mis QR")}</span>
                </button>
                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "billing" ? "active" : ""}`}
                  onClick={() => navigateToPage("billing")}
                >
                  <Heart size={17} />
                  <span>{tr("Planes y pagos")}</span>
                </button>
                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "donate" ? "active" : ""}`}
                  onClick={() => navigateToPage("donate")}
                >
                  <Heart size={17} />
                  <span>{tr("Donar a fastqr")}</span>
                </button>
                <button
                  type="button"
                  className={`navigation-account-item ${activePage === "credits" ? "active" : ""}`}
                  onClick={() => navigateToPage("credits")}
                >
                  <Wallet size={17} />
                  <span>{tr("Mis compras")}</span>
                </button>

                {authUser && (
                  <>
                    <div className="navigation-panel-divider" />
                    <button type="button" className="navigation-account-item navigation-signout-item" onClick={requestSignOut}>
                      <LogOut size={17} />
                      <span>{tr("Cerrar sesión")}</span>
                    </button>
                  </>
                )}

                {["ceo", "admin"].includes(authProfile?.role) && (
                  <>
                    <div className="navigation-panel-divider" />
                    <span className="navigation-panel-title">{tr("Administración")}</span>
                    <button
                      type="button"
                      className={`navigation-account-item ${activePage === "admin" ? "active" : ""}`}
                      onClick={() => navigateToPage("admin")}
                    >
                      <ShieldCheck size={17} />
                      <span>{tr("Panel administrativo")}</span>
                    </button>
                    <button
                      type="button"
                      className={`navigation-account-item ${activePage === "credits-admin" ? "active" : ""}`}
                      onClick={() => navigateToPage("credits-admin")}
                    >
                      <ClipboardList size={17} />
                      <span>{tr("Devoluciones")}</span>
                    </button>
                  </>
                )}


              </div>

            )}

          </div>

        </div>

      </header>

      {signOutConfirmOpen && (
        <div className="fq-confirm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !authBusy) setSignOutConfirmOpen(false); }}>
          <section className="fq-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="fq-signout-title" aria-describedby="fq-signout-description">
            <div className="fq-confirm-icon"><LogOut size={23} /></div>
            <h2 id="fq-signout-title">{tr("¿Seguro que querés cerrar sesión?")}</h2>
            <p id="fq-signout-description">{tr("Vas a salir de tu cuenta de fastqr en este dispositivo. Tus códigos, enlaces y compras permanecerán guardados.")}</p>
            <div className="fq-confirm-actions">
              <button type="button" className="fq-confirm-cancel" onClick={() => setSignOutConfirmOpen(false)} disabled={authBusy}>{tr("No, permanecer")}</button>
              <button type="button" className="fq-confirm-accept" onClick={handleSignOut} disabled={authBusy}>
                <LogOut size={16} /> {authBusy ? tr("Cerrando sesión...") : tr("Sí, cerrar sesión")}
              </button>
            </div>
          </section>
        </div>
      )}

      {authModalOpen && (
        <div className="auth-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAuthModal(); }}>
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
            <button type="button" className="auth-modal-close" onClick={closeAuthModal} aria-label={tr("Cerrar ventana")}>
              <X size={19} />
            </button>

            <div className="auth-modal-brand"><img src="/branding/fastqr-logo-icon.svg" alt="" className="brand-mark-default" /><img src="/branding/fastqr-logo-icon-reversed.svg" alt="" className="brand-mark-reversed" /><span className="brand-wordmark">fast<span>qr</span></span></div>

            {authMode === "account" ? (
              <>
                <h2 id="auth-modal-title">{tr("Mi cuenta")}</h2>
                <p className="auth-modal-description">{tr("Administrá tu sesión y consultá tu plan.")}</p>
                <div className="auth-account-card">
                  <div className="auth-avatar"><User size={22} /></div>
                  <div className="auth-account-details">
                    <strong>{authProfile?.full_name || authUser?.user_metadata?.full_name || "Usuario fastqr"}</strong>
                    <span>{authUser?.email}</span>
                    <small>
                      {authProfile?.role === "ceo"
                        ? "CEO · "
                        : authProfile?.role === "admin"
                          ? "ADMIN · "
                          : ""}
                      {tr("Cuenta gratuita")}
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  className="auth-submit-button profile-open-button"
                  onClick={() => { closeAuthModal(); navigateToPage("profile"); }}
                >
                  <UserRound size={17} /> {tr("Administrar mi perfil")}
                </button>
                {authError && <p className="auth-feedback error" role="alert">{authError}</p>}
                {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
                <button type="button" className="auth-submit-button auth-signout-button" onClick={requestSignOut} disabled={authBusy}>
                  <LogOut size={17} /> {authBusy ? tr("Cerrando sesión...") : tr("Cerrar sesión")}
                </button>
              </>
            ) : (
              <>
                <h2 id="auth-modal-title">
                  {authMode === "register" ? tr("Crear tu cuenta") : authMode === "forgot" ? tr("Recuperar contraseña") : authMode === "update-password" ? tr("Elegir nueva contraseña") : tr("Iniciar sesión")}
                </h2>
                <p className="auth-modal-description">
                  {authMode === "register" ? tr("Registrate gratis y empezá a disfrutar de fastqr.") : authMode === "forgot" ? tr("Te enviaremos un enlace para restablecer tu contraseña.") : authMode === "update-password" ? tr("Ingresá una contraseña nueva para tu cuenta.") : tr("Ingresá a tu cuenta para continuar con fastqr.")}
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
                      {authBusy ? "Conectando..." : tr("Continuar con Google")}
                    </button>
                    <div className="auth-divider"><span>{tr("o continuar con correo")}</span></div>
                  </>
                )}

                <form className="auth-form" onSubmit={handleAuthSubmit}>
                  {authMode === "register" && (
                    <label className="auth-field">
                      <span>{tr("Nombre")}</span>
                      <div className="auth-input-wrap"><User size={17} /><input type="text" value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder={tr("Tu nombre")} autoComplete="name" required minLength={2} /></div>
                    </label>
                  )}
                  <label className="auth-field">
                    <span>{tr("Correo electrónico")}</span>
                    <div className="auth-input-wrap"><Mail size={17} /><input type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder={language === "en" ? "you@email.com" : "tu@email.com"} autoComplete="email" required /></div>
                  </label>
                  {authMode !== "forgot" && (
                    <label className="auth-field">
                      <span>{tr("Contraseña")}</span>
                      <div className="auth-input-wrap"><Lock size={17} /><input type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder={tr("Mínimo 8 caracteres")} autoComplete={authMode === "login" ? "current-password" : "new-password"} required minLength={8} /></div>
                    </label>
                  )}
                  {authMode === "login" && <button type="button" className="auth-text-button forgot-link" onClick={() => { setAuthMode("forgot"); setAuthError(""); setAuthMessage(""); }}>{tr("¿Olvidaste tu contraseña?")}</button>}
                  {authError && <p className="auth-feedback error" role="alert">{authError}</p>}
                  {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
                  <button type="submit" className="auth-submit-button" disabled={authBusy}>
                    {authBusy ? tr("Un momento...") : authMode === "register" ? tr("Crear cuenta") : authMode === "forgot" ? tr("Enviar enlace") : authMode === "update-password" ? tr("Guardar nueva contraseña") : tr("Iniciar sesión")}
                  </button>
                </form>

                <div className="auth-modal-switch">
                  {authMode === "register" ? <>{tr("¿Ya tenés cuenta?")} <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); setAuthMessage(""); }}>{tr("Iniciá sesión")}</button></> : authMode === "forgot" ? <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); setAuthMessage(""); }}>{tr("Volver a iniciar sesión")}</button> : authMode === "update-password" ? null : <>{tr("¿Todavía no tenés cuenta?")} <button type="button" onClick={() => { setAuthMode("register"); setAuthError(""); setAuthMessage(""); }}>{tr("Registrate")}</button></>}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {activePage === "home" ? (
      <main className="main" id="main-content" tabIndex="-1">

        <section className="workspace">

          <div className="editor">

            <div className="section-heading">

              <h1>{tr("Generá tu código QR gratis")}</h1>
              <p className="free-generator-badge">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>
                  <strong>{tr("100% gratis.")}</strong>{" "}
                  {tr("Todas las opciones del generador son gratuitas: colores, degradados, formas, plantillas, logos, alta resolución, fondo transparente y descargas.")}
                </span>
              </p>


            </div>

            <div className="editor-scroll" ref={editorScrollRef}>

            <EditorSectionNav language={language} scrollRootRef={editorScrollRef} />

            <label className="field-label editor-anchor" id="editor-content">{tr("Tipo de contenido")}</label>

            <div className="type-selector" role="group" aria-label={tr("Elegí qué querés compartir")}>
              {types.map((type) => {
                const Icon = type.icon;
                return (
                  <button key={type.id}
                    className={`type-option ${qrType === type.id ? "selected" : ""}`}
                    onClick={() => changeType(type.id)} type="button"
                    aria-pressed={qrType === type.id}>
                    <Icon size={18} />
                    <span>{tr(type.name)}</span>
                  </button>
                );
              })}
            </div>

            {qrType === "wifi" ? (
              <div className="wifi-qr-fields">
                <label className="field-label" htmlFor="wifi-name">{tr("Nombre de la red (SSID)")}</label>
                <input id="wifi-name" type="text" autoComplete="off" maxLength={32} value={wifiName}
                  onChange={(e) => { setWifiName(e.target.value); setGenerated(false); setError(""); }} placeholder={tr("Ej.: Mi Wi-Fi")} />
                <label className="field-label" htmlFor="wifi-security">{tr("Seguridad de la red")}</label>
                <select id="wifi-security" value={wifiSecurity} onChange={(e) => { setWifiSecurity(e.target.value); setGenerated(false); setError(""); }}>
                  <option value="WPA">{tr("WPA / WPA2 / WPA3")}</option><option value="WEP">WEP</option><option value="nopass">{tr("Sin contraseña")}</option>
                </select>
                {wifiSecurity !== "nopass" && <>
                  <label className="field-label" htmlFor="wifi-password">{tr("Contraseña de Wi-Fi")}</label>
                  <input id="wifi-password" type="password" autoComplete="new-password" value={wifiPassword}
                    onChange={(e) => { setWifiPassword(e.target.value); setGenerated(false); setError(""); }} placeholder={tr("Ingresá la contraseña de la red")} />
                </>}
                <label className="wifi-hidden-option"><input type="checkbox" checked={wifiHidden} onChange={(e) => { setWifiHidden(e.target.checked); setGenerated(false); }} /><span>{tr("Esta es una red oculta")}</span></label>
                <p className="field-help">{tr("Los datos de tu red se utilizan para generar el QR en esta sesión y no se guardan en tu historial.")}</p>
              </div>
            ) : qrType === "vcard" ? (
              <div className="wifi-qr-fields">
                <label className="field-label" htmlFor="vcard-name">{tr("Nombre completo")}</label>
                <input id="vcard-name" value={vcardName} onChange={(e) => { setVcardName(e.target.value); setGenerated(false); setError(""); }} placeholder={tr("Ej.: Ana Pérez")} />
                <label className="field-label" htmlFor="vcard-phone">{tr("Teléfono")}</label>
                <input id="vcard-phone" type="tel" value={vcardPhone} onChange={(e) => { setVcardPhone(e.target.value); setGenerated(false); setError(""); }} placeholder="+54 9 264 123 4567" />
                <label className="field-label" htmlFor="vcard-email">{tr("Correo electrónico")}</label>
                <input id="vcard-email" type="email" value={vcardEmail} onChange={(e) => { setVcardEmail(e.target.value); setGenerated(false); setError(""); }} placeholder="ana@ejemplo.com" />
                <label className="field-label" htmlFor="vcard-org">{tr("Organización (opcional)")}</label>
                <input id="vcard-org" value={vcardOrganization} onChange={(e) => { setVcardOrganization(e.target.value); setGenerated(false); setError(""); }} placeholder={tr("Empresa o institución")} />
              </div>
            ) : qrType === "text" ? (
              <div className="wifi-qr-fields">
                <label className="field-label" htmlFor="qr-content">{tr("Texto para incluir en el código")}</label>
                <textarea id="qr-content" rows={4} maxLength={2000} value={content} onChange={(e) => updateContent(e.target.value)} placeholder={tr("Escribí tu mensaje...")} />
                <p className="field-help">{content.length}/2000 {tr("caracteres")}</p>
              </div>
            ) : (
              <>
                <label className="field-label" htmlFor="qr-content">
                  {qrType === "whatsapp" ? tr("Número de WhatsApp") : qrType === "instagram" ? tr("Usuario o enlace de Instagram") : qrType === "pdf" ? tr("Enlace público al PDF o archivo") : tr("Dirección de la página o enlace")}
                </label>
                <input id="qr-content" type="text" value={content} onChange={(e) => updateContent(e.target.value)}
                  placeholder={qrType === "whatsapp" ? "5492641234567" : qrType === "instagram" ? "@tuusuario" : "https://ejemplo.com/archivo.pdf"} />
                {qrType === "whatsapp" && <p className="field-help">{tr("Ingresá el número con código de país, sin espacios ni símbolos.")}</p>}
                {qrType === "pdf" && <p className="field-help">{tr("El archivo debe estar alojado en una dirección pública para que pueda abrirse al escanear.")}</p>}
              </>
            )}

            <div className="design-section">

              <div className="editor-anchor" id="editor-templates" />
              <DesignToolbar
                language={language}
                onUndo={designHistory.undo}
                onRedo={designHistory.redo}
                canUndo={designHistory.canUndo}
                canRedo={designHistory.canRedo}
                onShuffle={shuffleDesign}
                onSwap={swapDesignColors}
                onSave={saveCurrentStyle}
              />
              <SavedStyles language={language} items={savedStyles} onApply={(item) => applyDesign(item.design)} onDelete={deleteSavedStyle} />

              <QrPresetGallery
                language={language}
                activeLogoId={logoForQr ? logoPresetId : null}
                onPremiumClick={goPremium}
                onApplyPreset={(preset) => {
                  setColor(preset.color); setQrColorMode("solid");
                  setBackgroundColor(preset.background); setBackgroundMode("solid");
                  setTransparentBackground(false); setDotStyle(preset.dots);
                  setCornerSquareStyle(preset.corners); setCornerDotStyle(preset.cornerDots);
                  setCustomDotsColorEnabled(false); setCustomCornerSquareColorEnabled(false);
                  setCustomCornerDotColorEnabled(false); setQuietZone(16);
                  setErrorCorrectionLevel("H"); setGenerated(false);
                }}
                onSelectLogo={(logo) => {
                  if (!generatorUnlocked) return;
                  setLogoForQr(logo.data); setLogoData(logo.data); setLogoPresetId(logo.id);
                  setLogoFileName(logo.name); setLogoSize(22);
                  // Los símbolos predefinidos ya tienen su propio fondo: se colocan sin base blanca.
                  setLogoWhiteBackground(false); setLogoRemoveWhiteBackground(false);
                  setLogoRemoveAllWhites(false); setLogoError(""); setErrorCorrectionLevel("H");
                }}
                isPremiumActive={generatorUnlocked}
              />

              <h3 className="editor-anchor" id="editor-shapes">{tr("Diseño del código QR")}</h3>

              <p>{tr("Elegí las formas que más te gusten.")}</p>

              <StyleSelector
                language={language}

                title={tr("Forma de los puntos")}

                description={tr("Personalizá los módulos del QR.")}

                category="dots"

                options={dotStyles}

                value={dotStyle}

                onChange={setDotStyle}

              />

              <StyleSelector
                language={language}

                title={tr("Esquinas exteriores")}

                description={tr("Elegí la forma de los tres marcadores.")}

                category="corner-square"

                options={cornerSquareStyles}

                value={cornerSquareStyle}

                onChange={setCornerSquareStyle}

              />

              <StyleSelector
                language={language}

                title={tr("Puntos interiores")}

                description={tr("Personalizá el centro de las esquinas.")}

                category="corner-dot"

                options={cornerDotStyles}

                value={cornerDotStyle}

                onChange={setCornerDotStyle}

              />
              <section className="qr-advanced-design" aria-labelledby="qr-advanced-title">
                <div className="qr-advanced-heading">
                  <h4 id="qr-advanced-title">{tr("Personalización avanzada")}</h4>
                  <p>{tr("Ajustes adicionales para adaptar el QR a tu marca.")}</p>
                </div>

                <div className="qr-advanced-grid">
                  <label className="qr-advanced-field">
                    <span>{tr("Margen de seguridad")}</span>
                    <strong>{quietZone} px</strong>
                    <input
                      type="range"
                      min="8"
                      max="40"
                      step="4"
                      value={quietZone}
                      onChange={(event) => setQuietZone(Number(event.target.value))}
                    />
                    <small>{tr("Espacio libre alrededor del código. Recomendado: 8–16 px.")}</small>
                  </label>

                  <label className="qr-advanced-field">
                    <span>{tr("Nivel de corrección de errores")}</span>
                    <select value={errorCorrectionLevel} onChange={(event) => setErrorCorrectionLevel(event.target.value)}>
                      <option value="L">{tr("Bajo · L (7%)")}</option>
                      <option value="M">{tr("Medio · M (15%)")}</option>
                      <option value="Q">{tr("Alto · Q (25%)")}</option>
                      <option value="H">{tr("Muy alto · H (30%)")}</option>
                    </select>
                    <small>{tr("Un nivel alto ayuda si el QR lleva un logo o sufre daños.")}</small>
                  </label>

                  <label className="qr-advanced-color">
                    <input type="checkbox" checked={customDotsColorEnabled} onChange={(event) => setCustomDotsColorEnabled(event.target.checked)} />
                    <span>{tr("Color independiente de los módulos")}</span>
                    <input aria-label={tr("Color de los módulos del QR")} type="color" value={customDotsColor} onChange={(event) => setCustomDotsColor(event.target.value)} disabled={!customDotsColorEnabled} />
                  </label>

                  <label className="qr-advanced-color">
                    <input type="checkbox" checked={customCornerSquareColorEnabled} onChange={(event) => setCustomCornerSquareColorEnabled(event.target.checked)} />
                    <span>{tr("Color independiente de esquinas exteriores")}</span>
                    <input aria-label={tr("Color de esquinas exteriores")} type="color" value={customCornerSquareColor} onChange={(event) => setCustomCornerSquareColor(event.target.value)} disabled={!customCornerSquareColorEnabled} />
                  </label>

                  <label className="qr-advanced-color">
                    <input type="checkbox" checked={customCornerDotColorEnabled} onChange={(event) => setCustomCornerDotColorEnabled(event.target.checked)} />
                    <span>{tr("Color independiente de puntos interiores")}</span>
                    <input aria-label={tr("Color de puntos interiores")} type="color" value={customCornerDotColor} onChange={(event) => setCustomCornerDotColor(event.target.value)} disabled={!customCornerDotColorEnabled} />
                  </label>
                </div>
              </section>

            </div>

            <div className="editor-anchor" id="editor-colors" />
            <ColorEditor

              language={language}

              id="qr-color"

              title={tr("Color del código QR")}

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

              isPremiumActive={generatorUnlocked}
              onPremiumClick={goPremium}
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

              language={language}

              id="background-color"

              title={tr("Color de fondo")}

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

              isPremiumActive={generatorUnlocked}
              onPremiumClick={goPremium}
              onReset={() => {

                setBackgroundColor("#ffffff");

                setBackgroundMode("solid");

                setBackgroundGradientType("linear");

                setBackgroundGradientColor1("#ffffff");

                setBackgroundGradientColor2("#fed7aa");

                setBackgroundGradientRotation("0");

              }}

            />

            <section className="logo-settings editor-anchor" id="editor-logo" aria-labelledby="logo-settings-title">
              <div className="logo-settings-heading">
                <div>
                  <h3 id="logo-settings-title">{tr("Logo en el centro")}</h3>
                  <p>{tr("Agregá tu marca o imagen al código QR.")}</p>
                </div>
                {logoForQr && (
                  <button className="logo-remove-button" type="button" onClick={removeLogo} aria-label={tr("Quitar logo")}>
                    <X size={15} />
                    Quitar
                  </button>
                )}
              </div>

              {!generatorUnlocked ? (
                <button type="button" className="premium-locked-card" onClick={goPremium}>
                  <span className="premium-lock-icon"><Heart size={19} /></span>
                  <span className="premium-lock-copy">
                    <strong>{tr("Logotipo personalizado")}</strong>
                    <small>{tr("Colocá tu marca en el centro del QR.")}</small>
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
                  <img src={logoForQr} alt={tr("Vista previa del logo")} />
                  <div className="logo-uploaded-info">
                    <strong>{tr("Logo cargado")}</strong>
                    <span>{logoFileName}</span>
                    <button type="button" onClick={() => logoInputRef.current?.click()}>
                      {tr("Cambiar imagen")}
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
                    <strong>{tr("Subir logo")}</strong>
                    <small>{tr("PNG, JPG o SVG · Máximo 5 MB")}</small>
                  </span>
                </button>
              )}

              {logoForQr && (
                <>
                  <div className="logo-size-control">
                    <label htmlFor="logo-size">
                      {tr("Tamaño del logo")}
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
                  <div className="logo-processing-options">
                    <label className="logo-processing-card">
                      <span className="logo-processing-copy">
                        <strong>{tr("Fondo blanco")}</strong>
                        <small>{tr("Coloca una base blanca detrás del logo.")}</small>
                      </span>
                      <input
                        className="logo-switch-input"
                        type="checkbox"
                        role="switch"
                        aria-label={tr("Agregar fondo blanco al logo")}
                        checked={logoWhiteBackground}
                        onChange={(event) => toggleLogoWhiteBackground(event.target.checked)}
                      />
                      <span className="logo-switch" aria-hidden="true" />
                    </label>
                    <label className={`logo-processing-card ${logoWhiteBackground ? "is-disabled" : ""}`}>
                      <span className="logo-processing-copy">
                        <strong>{tr("Eliminar color de fondo")}</strong>
                        <small>{tr("Hace transparente el color elegido, incluso en zonas interiores del logo.")}</small>
                      </span>
                      <input
                        className="logo-switch-input"
                        type="checkbox"
                        role="switch"
                        aria-label={tr("Eliminar fondo blanco automáticamente")}
                        checked={logoRemoveWhiteBackground}
                        onChange={(event) => toggleLogoWhiteRemoval(event.target.checked)}
                        disabled={logoWhiteBackground}
                      />
                      <span className="logo-switch" aria-hidden="true" />
                    </label>
                  </div>
                  {logoRemoveWhiteBackground && !logoWhiteBackground && (
                    <>
                      <div className="logo-processing-card logo-processing-card-compact logo-processing-mode">
                        <div className="logo-processing-copy">
                          <strong>{tr("Tratamiento del logo")}</strong>
                          <small>{tr("Elegí si querés conservar los colores originales o convertir el dibujo a negro.")}</small>
                        </div>
                        <select
                          value={logoRemoveAllWhites ? "monochrome" : "color"}
                          onChange={(event) => toggleLogoRemoveAllWhites(event.target.value === "monochrome")}
                          aria-label={tr("Tratamiento de color del logo")}
                        >
                          <option value="color">{tr("Conservar colores originales")}</option>
                          <option value="monochrome">{tr("Conservar solo el negro")}</option>
                        </select>
                      </div>
                      {!logoRemoveAllWhites && (
                        <div className="logo-processing-card logo-processing-card-compact logo-key-color">
                          <div className="logo-processing-copy">
                            <strong>{tr("Color que se eliminará")}</strong>
                            <small>{tr("Elegí el color del fondo de tu imagen. Los demás colores del logo se conservarán.")}</small>
                          </div>
                          <input
                            type="color"
                            aria-label={tr("Color de fondo que se eliminará")}
                            value={logoBackgroundKeyColor}
                            onChange={(event) => updateLogoBackgroundKeyColor(event.target.value)}
                          />
                          <span className="logo-key-color-value">{logoBackgroundKeyColor.toUpperCase()}</span>
                        </div>
                      )}
                      <div className="logo-background-option logo-white-tolerance">
                      <label htmlFor="logo-white-tolerance">
                        {tr("Intensidad de eliminación")}
                        <strong>{logoWhiteTolerance}</strong>
                      </label>
                      <input
                        id="logo-white-tolerance"
                        type="range"
                        min="20"
                        max="80"
                        step="5"
                        value={logoWhiteTolerance}
                        onChange={(event) => updateLogoWhiteTolerance(Number(event.target.value))}
                      />
                      <small>{tr("Ajusta la tolerancia del color seleccionado. En modo a color se conservan los tonos del logo; en modo monocromático se conserva el trazo negro.")}</small>
                      </div>
                    </>
                  )}
                </>
              )}

              {logoError && <p className="logo-error">{logoError}</p>}
                </>
              )}
            </section>

            <section className="qr-quality-settings editor-anchor" id="editor-export" aria-labelledby="qr-quality-title">
              <div className="qr-quality-heading">
                <div>
                  <h3 id="qr-quality-title">{tr("Calidad de descarga")}</h3>
                  <p>{tr("La previsualización se actualiza con la resolución elegida.")}</p>
                </div>

              </div>

              <label className="qr-quality-field" htmlFor="qr-resolution">
                {tr("Resolución del código QR")}
                <select
                  id="qr-resolution"
                  value={qrResolution}
                  onChange={(event) => {
                    const nextResolution = Number(event.target.value);
                    if (nextResolution === 2048 && !generatorUnlocked) return;
                    setQrResolution(nextResolution);
                  }}
                >
                  <option value={1024}>{tr("1024 × 1024 px · Estándar")}</option>
                  <option value={2048} disabled={!generatorUnlocked}>2048 × 2048 px</option>
                </select>
              </label>
              {!generatorUnlocked && (
                <button type="button" className="premium-inline-unlock" onClick={goPremium}>
                  <Heart size={13} /> {tr("Desbloquear 2048 px con Premium")}
                </button>
              )}

              <label
                className={`qr-transparent-option ${!generatorUnlocked ? "locked" : ""}`}
                onClick={(event) => {
                  if (!generatorUnlocked) {
                    event.preventDefault();
                    return;
                  }
                }}
              >
                <input
                  type="checkbox"
                  checked={transparentBackground}
                  disabled={!generatorUnlocked}
                  onChange={(event) => setTransparentBackground(event.target.checked)}
                />
                <span>
                  <strong>{tr("PNG con fondo transparente")}</strong>
                  <small>{generatorUnlocked ? tr("Exporta el QR sin fondo.") : tr("Disponible con Premium.")}</small>
                </span>
                {!generatorUnlocked && <span className="qr-locked-label">Premium</span>}
              </label>
              <p className="qr-quality-note">{tr("Tamaño seleccionado:")} {qrResolution} × {qrResolution} {tr("píxeles.")}</p>
            </section>




            </div>

            {error && <p className="error-message">{error}</p>}

          </div>

          <div className="preview">

            <span className="preview-label">{tr("VISTA PREVIA")}</span>

            <div className={`qr-frame ${transparentBackground ? "transparent-preview" : ""}`}>

              {loading && (

                <div className="loading-preview" role="status" aria-live="polite">

                  <div className="qr-progress-ring" aria-hidden="true">
                    <svg viewBox="0 0 56 56">
                      <circle className="qr-progress-track" cx="28" cy="28" r="23" />
                      <circle className="qr-progress-value" cx="28" cy="28" r="23" />
                    </svg>
                  </div>

                  <p>{tr("Generando tu código QR...")}</p>

                  <span>{tr("Estamos preparando tu código")}</span>

                </div>

              )}

              {qrSuccessVisible && !loading && (

                <div className="qr-success-preview" role="status" aria-label={tr("Código QR generado correctamente")}>
                  <svg viewBox="0 0 56 56" aria-hidden="true">
                    <circle className="qr-success-circle" cx="28" cy="28" r="23" />
                    <path className="qr-success-check" d="M17 29 L24 36 L40 20" />
                  </svg>
                  <p>{tr("¡Listo!")}</p>
                </div>

              )}

              {!generated && !loading && !qrSuccessVisible && (

                <div className="empty-preview">

                  <QrCode size={66} strokeWidth={1.2} />

                  <p>{tr("Tu código QR aparecerá aquí")}</p>

                </div>

              )}

              <div

                ref={qrContainerRef}

                className={`qr-output ${(generated && !loading) || (hasRenderedQr && (loading || qrSuccessVisible)) ? "visible" : ""} ${loading ? "is-loading" : ""} ${qrSuccessVisible ? "is-settling" : ""}`}

              />

            </div>

            <QrInsights language={language} analysis={qrAnalysis} visible={generated || hasRenderedQr} />

            <div className="preview-actions">
              <button
                type="button"
                className="preview-refresh-button"
                onClick={() => setManualRefreshKey((value) => value + 1)}
                disabled={(qrType === "wifi" ? !wifiName.trim() : qrType === "vcard" ? !vcardName.trim() : !content.trim()) || loading}
              >
                <RefreshCw size={17} className={loading ? "loading-spinner" : ""} />
                {tr("Recargar QR")}
              </button>
              <div className="qr-export-actions" aria-label={tr("Formatos de descarga")}>
                <button
                  type="button"
                  className="download-button preview-download-button"
                  onClick={() => downloadQR("png")}
                  disabled={!generated || loading}
                >
                  <Download size={17} /> PNG
                </button>
                <button
                  type="button"
                  className="preview-refresh-button"
                  onClick={() => downloadQrAs("svg")}
                  disabled={!generated || loading}
                >
                  <Download size={17} /> SVG
                </button>
                <button
                  type="button"
                  className="preview-refresh-button"
                  onClick={() => downloadQrAs("pdf")}
                  disabled={!generated || loading}
                >
                  <Download size={17} /> PDF
                </button>
                <button
                  type="button"
                  className="preview-refresh-button"
                  onClick={() => downloadQR("webp")}
                  disabled={!generated || loading}
                  title={tr("Formato liviano para web")}
                >
                  <Download size={17} /> WEBP
                </button>
              </div>
              {(canCopyImage || canShareFiles) && (
                <div className="qr-quick-actions">
                  {canCopyImage && (
                    <button type="button" className="qr-quick-action" onClick={copyQrImage} disabled={!generated || loading}>
                      <Copy size={16} /> {tr("Copiar imagen")}
                    </button>
                  )}
                  {canShareFiles && (
                    <button type="button" className="qr-quick-action" onClick={shareQrImage} disabled={!generated || loading}>
                      <Share2 size={16} /> {tr("Compartir")}
                    </button>
                  )}
                </div>
              )}
            </div>

            <h3>

              {loading ? tr("Un momento...") : generated ? tr("¡Tu QR está listo!") : tr("Listo para crear")}

            </h3>

            <p>

              {loading

                ? tr("Estamos generando tu código.")

                : !authUser
                  ? tr("Iniciá sesión o registrate gratis para generar y descargar códigos QR.")
                  : generated
                    ? tr("Ya podés personalizarlo o descargarlo.")
                    : tr("Ingresá o modificá el contenido para crear tu QR automáticamente.")}

            </p>

            {generated && !loading && (

              <span className="success-label">

                <span /> {tr("Código generado correctamente")}

              </span>

            )}

          </div>

        </section>

        <section className="premium-section" id="support-fastqr">
          <Heart size={21} />
          <h2>{tr("¿Te sirve fastqr?")}</h2>
          <p>{tr("Podés apoyar el proyecto con una donación voluntaria. El generador QR estático seguirá siendo gratuito.")}</p>
          <button type="button" className="premium-cta" onClick={() => navigateToPage("donate")}>{tr("Apoyar fastqr")}</button>
        </section>
        <section className="seo-home-content" aria-labelledby="seo-home-title">
          <div className="seo-home-intro">
            <span className="seo-home-eyebrow">{tr("GENERADOR DE CÓDIGOS QR ONLINE")}</span>
            <h2 id="seo-home-title">{tr("Generador de QR gratis: creá tu código online con fastqr")}</h2>
            <p>{tr("fastqr es una herramienta online para crear códigos QR estáticos gratis. Ingresá un enlace o un número de WhatsApp, personalizá el diseño y descargá tu código para compartirlo en redes, imprimirlo o usarlo en tu negocio.")}</p>
          </div>
          <div className="seo-home-grid">
            <article>
              <h3>{tr("Crear un código QR gratis es simple")}</h3>
              <p>{tr("Elegí qué información querés compartir, completá el contenido y generá tu QR gratis desde el navegador, sin registrarte. Si querés guardar tus códigos y consultarlos después, podés iniciar sesión o crear una cuenta gratuita.")}</p>
            </article>
            <article>
              <h3>{tr("Personalizá y descargá tu QR")}</h3>
              <p>{tr("Ajustá el aspecto del código con las opciones disponibles y descargalo en PNG, SVG o PDF. Antes de imprimirlo o publicarlo, escanealo para comprobar que dirige al contenido correcto.")}</p>
            </article>
            <article>
              <h3>{tr("¿Para qué podés usar un código QR?")}</h3>
              <p>{tr("Compartí páginas web, perfiles de Instagram, archivos PDF, contactos, redes Wi-Fi y conversaciones de WhatsApp. Elegí el tipo de QR que necesitás y descargalo para compartirlo.")}</p>
            </article>
            <article>
              <h3>{tr("Más tipos de códigos QR para cada necesidad")}</h3>
              <p>{tr("Creá códigos QR para perfiles de Instagram, enlaces a documentos PDF y tarjetas de contacto digitales.")}</p>
              <nav className="seo-tool-links" aria-label={tr("Más generadores QR")}>
                <a href="/crear-qr-instagram/">{tr("QR para Instagram")}</a>
                <a href="/crear-qr-pdf/">{tr("QR para PDF")}</a>
                <a href="/crear-qr-contacto/">{tr("QR de contacto")}</a>
              </nav>
            </article>
            <article>
              <h3>{tr("Compartí el acceso a tu red Wi-Fi")}</h3>
              <p>{tr("Creá un QR de Wi-Fi con el nombre de la red y su contraseña para que tus invitados puedan conectarse escaneándolo, sin escribir los datos manualmente.")}</p>
              <a href="/crear-qr-wifi/">{tr("Crear un QR para Wi-Fi")}</a>
            </article>
          </div>
          <div className="seo-home-faq">
            <h3>{tr("Preguntas frecuentes sobre el generador de QR gratis")}</h3>
            <details>
              <summary>{tr("¿fastqr es un generador de QR gratis?")}</summary>
              <p>{tr("Sí. Podés crear y descargar códigos QR estáticos gratis sin iniciar sesión. Si querés guardar tus códigos en tu historial, necesitás una cuenta gratuita.")}</p>
            </details>
            <details>
              <summary>{tr("¿Cómo crear un código QR gratis?")}</summary>
              <p>{tr("Seleccioná el tipo de contenido, ingresá el enlace o dato que querés compartir, personalizá el diseño y descargá el QR. Probalo con un teléfono antes de distribuirlo.")}</p>
            </details>
            <details>
              <summary>{tr("¿Las opciones de diseño del generador tienen costo?")}</summary>
              <p>{tr("No. Todas las modificaciones del generador principal son gratuitas: colores sólidos y degradados, formas de puntos y esquinas, plantillas, logos en el centro, resolución de 2048 px, fondo transparente y descargas en PNG, SVG, PDF y WEBP. Los créditos y Premium solo se usan para QR dinámicos y enlaces cortos.")}</p>
            </details>
            <details>
              <summary>{tr("¿En qué formatos puedo descargar mi código QR?")}</summary>
              <p>{tr("fastqr ofrece descargas en PNG, SVG y PDF desde las opciones del generador.")}</p>
            </details>
            <details>
              <summary>{tr("¿Un código QR estático vence?")}</summary>
              <p>{tr("El código QR estático no tiene una fecha de vencimiento propia. Seguirá funcionando mientras el enlace o contenido al que dirige permanezca disponible.")}</p>
            </details>
            <details>
              <summary>{tr("¿Puedo crear un código QR para Wi-Fi?")}</summary>
              <p>{tr("Sí. Elegí Wi-Fi, escribí el nombre de la red, seleccioná el tipo de seguridad e ingresá la contraseña si corresponde. El QR permite que los dispositivos compatibles completen la conexión al escanearlo.")}</p>
            </details>
          </div>
          <nav className="seo-home-related" aria-label={tr("Guías para crear códigos QR")}>
            <span>{tr("También podés aprender a:")}</span>
            <a href="/crear-qr-enlace/">{tr("Crear un QR para un enlace")}</a>
            <a href="/crear-qr-whatsapp/">{tr("Crear un QR para WhatsApp")}</a>
          </nav>
        </section>

      </main>
      ) : (
        <main className="legal-main">
          <button type="button" className="legal-back" onClick={() => navigateToPage("home")}>{tr("← Volver al generador")}</button>
          {activePage === "admin" && (
            ["ceo", "admin"].includes(authProfile?.role) ? (
              <section className="admin-page">
                <div className="admin-page-heading">
                  <div>
                    <span className="eyebrow">{tr("fastqr · CONTROL INTERNO")}</span>
                    <h1>{tr("Panel administrativo")}</h1>
                    <p>{tr("Administrá y consultá la actividad de las cuentas registradas.")}</p>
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
                      <span className="admin-stat-label">{tr("Usuarios registrados")}</span>
                      <strong>{adminStats.totalUsers}</strong>
                    </article>
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><Heart size={19} /></span>
                      <span className="admin-stat-label">{tr("Cuentas con plan legado")}</span>
                      <strong>{adminStats.premiumUsers}</strong>
                    </article>
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><User size={19} /></span>
                      <span className="admin-stat-label">{tr("Cuentas Estándar")}</span>
                      <strong>{adminStats.standardUsers}</strong>
                    </article>
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><ShieldCheck size={19} /></span>
                      <span className="admin-stat-label">{tr("CEO y administradores")}</span>
                      <strong>{adminStats.totalAdmins}</strong>
                    </article>
                    <article className="admin-stat-card">
                      <span className="admin-stat-icon"><QrCode size={19} /></span>
                      <span className="admin-stat-label">{tr("QR guardados")}</span>
                      <strong>{adminStats.totalQrs}</strong>
                    </article>
                  </div>
                )}

                <section className="admin-users-section">
                  <div className="admin-users-heading">
                    <div>
                      <h2><Users size={19} /> {tr("Usuarios")}</h2>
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
                    <div className="admin-empty"><LoaderCircle className="loading-spinner" size={27} /> {tr("Cargando información...")}</div>
                  ) : adminUsers.length === 0 ? (
                    <div className="admin-empty">{tr("No se encontraron usuarios.")}</div>
                  ) : (
                    <div className="admin-table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>{tr("Usuario")}</th>
                            <th>{tr("Rol")}</th>
                            <th>{tr("Estado")}</th>
                            <th>{tr("Plan")}</th>
                            <th>{tr("Fecha de registro")}</th>
                            {authProfile.role === "ceo" && <th>{tr("Acciones")}</th>}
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
                                <td>
                                  <span className={`admin-plan-badge plan-${user.plan}`}>{user.plan === "premium" ? "Premium" : "Gratuita"}</span>
                                  {user.plan === "premium" && user.premium_until && <span className="admin-user-premium-expiry">Hasta {new Date(user.premium_until).toLocaleDateString("es-AR")}</span>}
                                </td>
                                <td>{user.created_at ? new Date(user.created_at).toLocaleDateString("es-AR") : "—"}</td>
                                {authProfile.role === "ceo" && (
                                  <td>
                                    {user.role === "ceo" ? (
                                      <span className="admin-protected-label"><ShieldCheck size={14} /> {tr("Protegido")}</span>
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
                                          className="admin-role-action promote"
                                          onClick={() => adjustPremiumDays(user, "grant_premium_days")}
                                          disabled={Boolean(adminActionBusy) || adminLoading}
                                        >
                                          {adminActionBusy === user.id ? "Guardando..." : "+ Días Premium"}
                                        </button>
                                        {user.plan === "premium" && user.premium_until && new Date(user.premium_until).getTime() > Date.now() && (
                                          <button
                                            type="button"
                                            className="admin-role-action remove"
                                            onClick={() => adjustPremiumDays(user, "remove_premium_days")}
                                            disabled={Boolean(adminActionBusy) || adminLoading}
                                          >
                                            − Días Premium
                                          </button>
                                        )}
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
                      ><ChevronLeft size={17} /> {tr("Anterior")}</button>
                      <button
                        type="button"
                        onClick={() => setAdminOffset((offset) => offset + 50)}
                        disabled={adminOffset + 50 >= adminTotal || adminLoading}
                        aria-label="Página siguiente"
                      >{tr("Siguiente")} <ChevronRight size={17} /></button>
                    </div>
                  </div>
                </section>

                {authProfile.role === "ceo" && (
                  <section className="admin-audit-section">
                    <div className="admin-audit-heading">
                      <div>
                        <h2><ClipboardList size={19} /> {tr("Registro de auditoría")}</h2>
                        <p>Historial de acciones administrativas · {auditTotal} registros</p>
                      </div>
                      <button type="button" className="admin-refresh-button" onClick={loadAuditLogs} disabled={auditLoading}>
                        <RefreshCw size={15} className={auditLoading ? "admin-spinning" : ""} /> {tr("Actualizar historial")}
                      </button>
                    </div>
                    {auditError && <p className="admin-feedback error" role="alert">{auditError}</p>}
                    {auditLoading ? (
                      <div className="admin-empty"><LoaderCircle className="loading-spinner" size={24} /> {tr("Cargando auditoría...")}</div>
                    ) : auditLogs.length === 0 ? (
                      <div className="admin-empty">{tr("Todavía no hay acciones registradas.")}</div>
                    ) : (
                      <div className="admin-table-wrap">
                        <table className="admin-table admin-audit-table">
                          <thead><tr><th>{tr("Acción")}</th><th>{tr("Administrador")}</th><th>{tr("Usuario afectado")}</th><th>{tr("Detalles")}</th><th>{tr("Fecha y hora")}</th></tr></thead>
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
                        <button type="button" onClick={() => setAuditOffset((offset) => Math.max(0, offset - 25))} disabled={auditOffset === 0 || auditLoading}><ChevronLeft size={17} /> {tr("Anterior")}</button>
                        <button type="button" onClick={() => setAuditOffset((offset) => offset + 25)} disabled={auditOffset + 25 >= auditTotal || auditLoading}>{tr("Siguiente")} <ChevronRight size={17} /></button>
                      </div>
                    </div>
                  </section>
                )}
              </section>
            ) : (
              <section className="admin-denied">
                <ShieldCheck size={35} />
                <h1>{tr("Acceso restringido")}</h1>
                <p>{tr("Esta sección está disponible únicamente para el equipo administrativo de fastqr.")}</p>
                <button type="button" className="generate-button" onClick={() => navigateToPage("home")}>{tr("Volver al generador")}</button>
              </section>
            )
          )}

          {activePage === "billing" && <BillingPage key={authUser?.id || "guest"} language={language} user={authUser} notify={notify} onBack={() => navigateToPage("home")} onRequireAuth={() => openAuthModal("login")} />}

          {activePage === "credits" && (
            authUser ? <><DashboardCredits language={language} user={authUser} onOpenBilling={() => navigateToPage("billing")} /><CreditsWalletPage language={language} user={authUser} notify={notify} /></> : (
              <section className="shortener-page">
                <h1>{tr("Iniciá sesión para consultar tus compras.")}</h1>
                <button type="button" className="shortener-primary" onClick={() => openAuthModal("login")}>{tr("Ingresar")}</button>
              </section>
            )
          )}

          {activePage === "donate" && <DonationPage language={language} />}

          {activePage === "dynamic-qr" && (
            <>
              {authUser && <DashboardCredits language={language} user={authUser} onOpenBilling={() => navigateToPage("billing")} />}
              <DynamicQrPage
              language={language}
              notify={notify}
              user={authUser}
              onRequireAuth={() => openAuthModal("login")}
              onCreateQr={(dynamicUrl) => {
                setQrType("url");
                setContent(dynamicUrl);
                setGenerated(false);
                setError("");
                navigateToPage("home");
              }}
              />
            </>
          )}

          {activePage === "credits-admin" && (
            ["ceo", "admin"].includes(authProfile?.role) ? (
              <CreditsAdminPage
                language={language}
                user={authUser}
                notify={notify}
              />
            ) : (
              <section className="admin-access-denied">
                <ShieldCheck size={38} />
                <h1>{tr("Acceso restringido")}</h1>
                <p>{tr("Esta sección está disponible únicamente para el equipo administrativo de fastqr.")}</p>
                <button type="button" className="generate-button" onClick={() => navigateToPage("home")}>{tr("Volver al generador")}</button>
              </section>
            )
          )}

          {activePage === "shortener" && (
            <>
              {authUser && <DashboardCredits language={language} user={authUser} focus="links" onOpenBilling={() => navigateToPage("billing")} />}
              <ShortenerPage
              language={language}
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
            </>
          )}

          {["profile", "security", "settings"].includes(activePage) && (
            authUser ? (
              <section className="profile-page">
                <div className="profile-page-heading">
                  <span className="eyebrow">{tr("TU CUENTA fastqr")}</span>
                  <h1>{activePage === "profile" ? tr("Mi cuenta") : activePage === "security" ? "Seguridad" : tr("Configuración")}</h1>
                  <p>{activePage === "profile" ? tr("Consultá tus datos personales, tu plan y tu sesión.") : activePage === "security" ? tr("Administrá tu contraseña y la protección de tu cuenta.") : tr("Personalizá cómo se ve fastqr en tus dispositivos.")}</p>
                </div>
                <nav className="account-section-nav" aria-label={tr("Secciones de cuenta")}>
                  <button type="button" className={activePage === "profile" ? "active" : ""} onClick={() => navigateToPage("profile")}><UserRound size={16}/> {tr("Mi cuenta")}</button>
                  <button type="button" className={activePage === "security" ? "active" : ""} onClick={() => navigateToPage("security")}><ShieldCheck size={16}/> {tr("Seguridad")}</button>
                  <button type="button" className={activePage === "settings" ? "active" : ""} onClick={() => navigateToPage("settings")}><SlidersHorizontal size={16}/> {tr("Configuración")}</button>
                </nav>

                {activePage === "profile" && (
                  <div className="profile-layout">
                    <section className="profile-panel">
                      <div className="profile-panel-heading"><div className="profile-panel-icon"><UserRound size={20}/></div><div><h2>{tr("Información personal")}</h2><p>{tr("Estos datos identifican tu cuenta en fastqr.")}</p></div></div>
                      <form className="profile-form" onSubmit={handleProfileSave}>
                        <label>{tr("Nombre visible")}<input value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={100} required placeholder={tr("Tu nombre")}/></label>
                        <label>{tr("Correo electrónico")}<input value={authUser.email || ""} readOnly disabled/><small>{tr("El correo está vinculado a tu método de acceso y no se modifica desde esta pantalla.")}</small></label>
                        {profileError && <p className="profile-feedback error" role="alert">{profileError}</p>}
                        {profileNotice && <p className="profile-feedback success" role="status">{profileNotice}</p>}
                        <button className="generate-button profile-save-button" type="submit" disabled={profileSaving}>{profileSaving ? "Guardando..." : tr("Guardar cambios")}</button>
                      </form>
                    </section>
                    <section className="profile-panel">
                      <div className="profile-panel-heading"><div className="profile-panel-icon"><Heart size={20}/></div><div><h2>{tr("Mi plan")}</h2><p>{tr("Estado actual de tu cuenta.")}</p></div></div>
                      <div className={`profile-plan-card ${authProfile?.role === "ceo" || authProfile?.role === "admin" ? "plan-ceo" : isPremiumActive ? "plan-premium" : "plan-standard"}`}>
                        <div><span className="profile-plan-caption">{tr("PLAN ACTUAL")}</span><strong>{authProfile?.role === "ceo" ? "CEO" : authProfile?.role === "admin" ? "ADMINISTRADOR" : isProActive ? "fastqr PREMIUM" : isPremiumActive ? "fastqr PRO" : tr("CUENTA GRATUITA")}</strong><span className="profile-plan-description">{isProActive ? tr(`Premium activo hasta el ${new Date(authProfile.pro_until).toLocaleDateString("es-AR")}`) : isPremiumActive && authProfile?.premium_until ? `Activo hasta el ${new Date(authProfile.premium_until).toLocaleDateString("es-AR")}` : isPremiumActive ? "Acceso Premium habilitado" : tr("Funciones esenciales de fastqr")}</span></div>
                        <span className="profile-plan-pill">{isProActive ? tr("Premium activo") : isPremiumActive ? tr("Pro activo") : tr("Plan gratuito")}</span>
                      </div>
                      {isPremiumActive ? (
                        <div className="profile-subscription-management">
                          {premiumSubscriptionLoading ? <p className="profile-subscription-status">{tr("Consultando tu suscripción…")}</p> : premiumSubscription ? <>
                            <div className="profile-subscription-meta"><span>{tr("Proveedor")}</span><strong>{premiumSubscription.provider === "paypal" ? "PayPal" : tr("Mercado Pago")}</strong><span>{tr("Estado")}</span><strong>{premiumSubscription.cancel_at_period_end || ["cancelled","canceled"].includes(String(premiumSubscription.status).toLowerCase()) ? tr("Renovación cancelada") : "Activa"}</strong></div>
                            {premiumSubscription.cancel_at_period_end || ["cancelled","canceled"].includes(String(premiumSubscription.status).toLowerCase()) ? <p className="profile-subscription-status is-cancelled">{tr("La renovación automática está cancelada.")}</p> : <button type="button" className="profile-subscription-cancel" onClick={handlePremiumSubscriptionCancel} disabled={premiumSubscriptionBusy}>{premiumSubscriptionBusy ? tr("Cancelando renovación…") : tr("Cancelar renovación automática")}</button>}
                          </> : <p className="profile-subscription-status">{tr("No encontramos una suscripción recurrente vinculada.")}</p>}
                          <button type="button" className="profile-plan-manage-button profile-plan-manage-secondary" onClick={() => navigateToPage("billing")}>{tr("Ver planes y pagos")}</button>
                        </div>
                      ) : <button type="button" className="profile-plan-manage-button" onClick={() => navigateToPage("billing")}>{tr("Conocer Premium")}</button>}
                    </section>
                    <section className="profile-panel profile-session-panel">
                      <div className="profile-panel-heading"><div className="profile-panel-icon"><ShieldCheck size={20}/></div><div><h2>{tr("Sesión")}</h2><p>{tr("Controlá el acceso a tu cuenta en este dispositivo.")}</p></div></div>
                      <div className="profile-detail-row"><span>{tr("Cuenta")}</span><strong>{authUser.email}</strong></div>
                      <button type="button" className="profile-danger-button" onClick={handleSignOut} disabled={authBusy}><LogOut size={16}/> {authBusy ? tr("Cerrando sesión...") : tr("Cerrar sesión")}</button>
                    </section>
                  </div>
                )}

                {activePage === "security" && (
                  <div className="profile-layout">
                    <section className="profile-panel profile-security-panel">
                      <div className="profile-panel-heading"><div className="profile-panel-icon"><Lock size={20}/></div><div><h2>{tr("Cambiar contraseña")}</h2><p>{tr("Confirmá tu identidad antes de actualizarla.")}</p></div></div>
                      {(authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email")) ? (
                        <form className="profile-form" onSubmit={handleProfilePasswordChange}>
                          <label>{tr("Contraseña actual")}<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required placeholder={tr("Ingresá tu contraseña actual")}/></label>
                          <label>{tr("Nueva contraseña")}<input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required placeholder={tr("Mínimo 8 caracteres")}/></label>
                          <label>{tr("Confirmar nueva contraseña")}<input type="password" autoComplete="new-password" value={confirmNewPassword} onChange={(event) => setConfirmNewPassword(event.target.value)} minLength={8} required placeholder={tr("Repetí la contraseña")}/></label>
                          {passwordError && <p className="profile-feedback error" role="alert">{passwordError}</p>}
                          {passwordNotice && <p className="profile-feedback success" role="status">{passwordNotice}</p>}
                          <button className="profile-secondary-button" type="submit" disabled={passwordSaving}>{passwordSaving ? "Actualizando..." : tr("Cambiar contraseña")}</button>
                        </form>
                      ) : (
                        <div className="profile-form">
                          <p className="profile-muted-note">{tr("Tu cuenta utiliza un proveedor externo. Podés establecer una contraseña mediante un enlace seguro enviado a tu correo.")}</p>
                          {passwordError && <p className="profile-feedback error" role="alert">{passwordError}</p>}
                          {passwordNotice && <p className="profile-feedback success" role="status">{passwordNotice}</p>}
                          <button type="button" className="profile-secondary-button" onClick={handlePasswordRecoveryForOAuth} disabled={passwordSaving}>{passwordSaving ? "Enviando…" : tr("Enviar enlace para establecer contraseña")}</button>
                        </div>
                      )}
                    </section>
                    <section className="profile-panel profile-danger-zone">
                      <div className="profile-panel-heading"><div className="profile-panel-icon"><AlertTriangle size={20}/></div><div><h2>{tr("Eliminar cuenta")}</h2><p>{tr("Acción permanente e irreversible.")}</p></div></div>
                      <p>{tr("Se eliminarán tus datos personales, historial y contenidos vinculados. Los registros de compras, pagos y movimientos necesarios para fines contables se conservarán anonimizados. Las renovaciones activas se cancelarán antes de continuar.")}</p>
                      <form className="profile-form" onSubmit={handleAccountDelete}>
                        {(authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email")) ? <label>{tr("Contraseña actual")}<input type="password" autoComplete="current-password" value={deleteCurrentPassword} onChange={(event) => setDeleteCurrentPassword(event.target.value)} required placeholder={tr("Confirmá tu contraseña")}/></label> : <p className="profile-muted-note">{tr("Por seguridad, tu inicio de sesión con el proveedor externo debe haberse realizado durante los últimos 10 minutos. Si no, cerrá sesión y volvé a ingresar antes de continuar.")}</p>}
                        <label>{tr("Escribí DELETE para confirmar")}<input value={deleteConfirmationText} onChange={(event) => setDeleteConfirmationText(event.target.value)} autoComplete="off" spellCheck={false} required placeholder="DELETE"/></label>
                        {deleteAccountError && <p className="profile-feedback error" role="alert">{deleteAccountError}</p>}
                        <button type="submit" className="profile-danger-button" disabled={deleteAccountBusy || deleteConfirmationText !== "DELETE" || ((authUser?.app_metadata?.providers?.includes("email") || authUser?.identities?.some((identity) => identity.provider === "email")) && !deleteCurrentPassword)}>{deleteAccountBusy ? tr("Eliminando cuenta…") : tr("Eliminar definitivamente mi cuenta")}</button>
                      </form>
                    </section>
                  </div>
                )}

                {activePage === "settings" && (
                  <div className="profile-layout">
                    <section className="profile-panel profile-preferences-panel">
                      <div className="profile-panel-heading"><div className="profile-panel-icon"><SlidersHorizontal size={20}/></div><div><h2>{tr("Apariencia")}</h2><p>{tr("Elegí cómo querés visualizar fastqr.")}</p></div></div>
                      <div className="profile-preference-block"><div className="profile-preference-copy"><strong>{tr("Tema visual")}</strong><span>{tr("Automático según tu dispositivo, claro u oscuro.")}</span></div>
                        <div className="theme-switcher profile-theme-switcher" role="group" aria-label="Elegir apariencia">
                          <button type="button" className={themePreference === "system" ? "active" : ""} onClick={() => setThemePreference("system")} aria-label={tr("Usar tema del sistema")} aria-pressed={themePreference === "system"} title={tr("Automático según tu dispositivo")}><Monitor size={17}/><span>{tr("Auto")}</span></button>
                          <button type="button" className={themePreference === "light" ? "active" : ""} onClick={() => setThemePreference("light")} aria-label={tr("Activar modo claro")} aria-pressed={themePreference === "light"} title="Modo claro"><Sun size={17}/><span>{tr("Claro")}</span></button>
                          <button type="button" className={themePreference === "dark" ? "active" : ""} onClick={() => setThemePreference("dark")} aria-label={tr("Activar modo oscuro")} aria-pressed={themePreference === "dark"} title="Modo oscuro"><Moon size={17}/><span>{tr("Oscuro")}</span></button>
                        </div>
                      </div>
                      <p className="profile-muted-note">{tr("Tu elección se guarda en este navegador y se aplica automáticamente la próxima vez que ingreses.")}</p>
                    </section>
                  </div>
                )}
              </section>
            ) : (
              <section className="profile-page profile-login-required"><UserRound size={38}/><h1>{tr("Iniciá sesión para continuar")}</h1><p>{tr("Tu cuenta y configuración están disponibles al ingresar.")}</p><button type="button" className="generate-button" onClick={() => openAuthModal("login")}>{tr("Iniciar sesión")}</button></section>
            )
          )}

          {activePage === "history" && (
            <section className="qr-history-page">
              <div className="qr-history-heading">
                <div>
                  <span className="eyebrow">{tr("TU COLECCIÓN")}</span>
                  <h1>{tr("Mis códigos QR")}</h1>
                  <p>{tr("Consultá y recuperá tus últimos 10 códigos generados.")}</p>
                </div>
                {historyItems.length > 0 && <button type="button" className="history-clear-button" onClick={clearHistory}><Trash2 size={16} /> {tr("Vaciar historial")}</button>}
              </div>
              <div className="history-account-note">{authUser ? tr("Historial sincronizado con tu cuenta.") : tr("Historial guardado en este navegador. Iniciá sesión para sincronizar tus QR entre dispositivos.")}</div>
              {historyItems.length > 0 && (
                <div className="history-tools">
                  <label className="history-search">
                    <Search size={17} aria-hidden="true" />
                    <input
                      type="search"
                      value={historySearch}
                      onChange={(event) => setHistorySearch(event.target.value)}
                      placeholder={tr("Buscar por nombre o contenido...")}
                      aria-label={tr("Buscar códigos QR")}
                    />
                  </label>
                  <div className="history-filter-group" role="group" aria-label={tr("Filtrar códigos QR")}>
                    <button type="button" className={historyFilter === "all" ? "active" : ""} onClick={() => setHistoryFilter("all")}>{tr("Todos")}</button>
                    <button type="button" className={historyFilter === "url" ? "active" : ""} onClick={() => setHistoryFilter("url")}>{tr("Enlaces")}</button>
                    <button type="button" className={historyFilter === "whatsapp" ? "active" : ""} onClick={() => setHistoryFilter("whatsapp")}>{tr("WhatsApp")}</button>
                  </div>
                </div>
              )}
              {historyError && <p className="history-feedback error">{historyError}</p>}
              {historyBusy ? <div className="history-empty"><LoaderCircle className="loading-spinner" size={28} /> {tr("Cargando tu historial...")}</div> : historyItems.length === 0 ? (
                <div className="history-empty"><QrCode size={48} /><h2>{tr("Todavía no tenés códigos guardados")}</h2><p>{tr("Generá tu primer QR y aparecerá automáticamente acá.")}</p><button type="button" className="generate-button history-create-button" onClick={() => navigateToPage("home")}>{tr("Crear mi primer QR")}</button></div>
              ) : (
                <>
                  <div className="history-results-note">{filteredHistoryItems.length} resultado(s)</div>
                  {filteredHistoryItems.length === 0 ? (
                    <div className="history-empty"><Search size={30} /><p>{tr("No encontramos códigos con esos filtros.")}</p></div>
                  ) : (
                    <div className="history-grid">
                      {filteredHistoryItems.map((item) => (
                        <article className="history-card" key={item.id}>
                          <div className="history-card-icon"><QrCode size={34} /></div>
                          <div className="history-card-content">
                            <h2>{item.name || (item.qr_type === "whatsapp" ? tr("Código de WhatsApp") : tr("Página web"))}</h2>
                            <p title={item.content}>{item.content}</p>
                            <div className="history-card-meta"><span>{item.qr_type === "whatsapp" ? "WhatsApp" : "Enlace"}</span><time>{new Date(item.created_at).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })}</time></div>
                            <div className="history-card-actions">
                              <button type="button" onClick={() => restoreHistoryItem(item)}><RotateCcw size={15} /> {tr("Recuperar diseño")}</button>
                              <button type="button" className="history-delete-button" onClick={() => deleteHistoryItem(item.id)} aria-label={`Eliminar ${item.name || tr("código QR")}`}><Trash2 size={15} /> {tr("Eliminar")}</button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          )}
          {activePage === "privacy" && (
            <article className="legal-document">
              <span className="eyebrow">{tr("INFORMACIÓN LEGAL")}</span><h1>{tr("Política de privacidad")}</h1>
              <p className="legal-updated">{tr("Última actualización: 17 de noviembre de 2026")}</p>
              <p>{tr("En fastqr nos importa la privacidad de quienes utilizan el servicio. Esta política explica qué información puede tratarse cuando visitás el sitio, creás una cuenta o te comunicás con nosotros.")}</p>
              <h2>{tr("1. Responsable y contacto")}</h2><p>{tr("fastqr es un proyecto radicado en Argentina. Para consultas sobre privacidad y datos personales, escribinos a")} <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
              <h2>{tr("2. Información que podemos tratar")}</h2>
              <ul><li><strong>{tr("Datos de cuenta:")}</strong> {tr("correo electrónico, nombre y datos técnicos necesarios para autenticarte y mantener tu perfil.")}</li><li><strong>{tr("Contenido para generar QR:")}</strong> {tr("el contenido se procesa en tu navegador. Si utilizás el historial, los datos del QR y su configuración se guardan en Supabase cuando iniciás sesión, o en el almacenamiento local de tu navegador si no tenés una cuenta.")}</li><li><strong>{tr("Mensajes de contacto:")}</strong> {tr("nombre, correo, asunto y contenido que incluyas al comunicarte con nosotros.")}</li><li><strong>{tr("Analíticas de QR dinámicos:")}</strong> {(language === "en" ? "When a dynamic QR code is scanned, we record the date and time, an estimated device category, browser and operating system, the country code when provided by the infrastructure, the referring domain (without path or parameters), and whether the user agent appears to be a bot. We do not store the IP address or the full referrer URL. This data is used to show analytics to the QR code owner." : "cuando se escanea un QR dinámico, registramos la fecha y hora, una categoría estimada de dispositivo, navegador y sistema operativo, el código de país cuando lo proporciona la infraestructura, el dominio de referencia (sin ruta ni parámetros) y si el agente parece ser un bot. No almacenamos la dirección IP ni la URL completa de referencia. Estos datos se utilizan para mostrar estadísticas al propietario del QR.")}</li>
    <li><strong>{tr("Datos técnicos:")}</strong> {tr("los proveedores de alojamiento, autenticación e infraestructura pueden procesar información técnica necesaria para operar y proteger el servicio.")}</li></ul>
              <h2>{tr("3. Finalidades")}</h2><p>{tr("La información se utiliza para proporcionar y mantener fastqr, gestionar el acceso a las cuentas, responder consultas, proteger el servicio y cumplir obligaciones legales. No utilizamos el contenido de tus códigos QR para crear perfiles publicitarios.")}</p>
              <h2>{tr("4. Almacenamiento y proveedores")}</h2><p>{tr("La autenticación, los perfiles y el historial de QR de usuarios registrados se gestionan mediante Supabase. Los QR de visitantes se conservan en el almacenamiento local del navegador y no se sincronizan entre dispositivos. Los datos de cuenta se almacenan en la infraestructura asociada a ese servicio. Los proveedores tecnológicos pueden tratar datos en servidores ubicados en otros países, de acuerdo con sus condiciones y la normativa aplicable.")}</p>
              <h2>{tr("5. Conservación y seguridad")}</h2><p>{tr("Conservamos la información durante el tiempo necesario para las finalidades indicadas, atender obligaciones legales y resolver posibles controversias. Aplicamos medidas técnicas y organizativas razonables, aunque ningún sistema puede garantizar seguridad absoluta.")}</p>
              <h2>{tr("6. Tus derechos")}</h2><p>{tr("Podés solicitar acceso, actualización o eliminación de tus datos personales, sujeto a las obligaciones legales aplicables. En Argentina, la Ley 25.326 reconoce derechos sobre los datos personales y contempla la intervención de la Agencia de Acceso a la Información Pública. Para ejercerlos, escribinos a")} <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
              <h2>{tr("7. Servicios de terceros")}</h2><p>{tr("fastqr utiliza servicios externos para autenticación, alojamiento e infraestructura. El uso de esos servicios también puede quedar sujeto a sus propias políticas y condiciones.")}</p>
              <h2>{tr("8. Cambios en esta política")}</h2><p>{tr("Podemos actualizar esta política para reflejar cambios en el servicio o en la normativa. La versión vigente estará publicada en esta página con su fecha de actualización.")}</p>
              <p className="legal-note">{tr("Versión inicial informativa. Antes del lanzamiento público debe revisarse con asesoramiento legal y completarse con la identidad del responsable, los datos efectivamente tratados y los proveedores contratados.")}</p>
            </article>
          )}
          {activePage === "terms" && (
            <article className="legal-document">
              <span className="eyebrow">{tr("INFORMACIÓN LEGAL")}</span><h1>{tr("Términos y condiciones")}</h1>
              <p className="legal-updated">{tr("Última actualización: 17 de noviembre de 2026")}</p>
              <p>{tr("Estos términos regulan el acceso y uso de fastqr. Al utilizar el sitio, aceptás estas condiciones. Si no estás de acuerdo, te pedimos que no utilices el servicio.")}</p>
              <h2>{tr("1. Sobre fastqr")}</h2><p>{tr("fastqr es una herramienta para crear y personalizar códigos QR. La disponibilidad de funciones puede variar y algunas características pueden encontrarse en desarrollo o ser modificadas.")}</p>
              <h2>{tr("2. Uso permitido")}</h2><p>{tr("Te comprometés a utilizar fastqr de manera lícita y responsable. No debés utilizarlo para crear, distribuir o facilitar contenido ilegal, fraudulento, engañoso, abusivo o que infrinja derechos de terceros. Sos responsable del contenido que ingresás y de los destinos a los que dirigen tus códigos QR.")}</p>
              <h2>{tr("3. Cuentas")}</h2><p>{tr("Algunas funciones pueden requerir una cuenta. Debés proporcionar información correcta, mantener la confidencialidad de tus credenciales y avisarnos si detectás un uso no autorizado.")}</p>
              <h2>{tr("4. Herramientas gratuitas, planes y cupos")}</h2><p>{tr("La generación de QR estáticos y todas sus opciones de personalización son gratuitas. Cada plan (Gratis, fastqr Pro y fastqr Premium) permite tener una cantidad máxima de QR dinámicos y enlaces cortos activos al mismo tiempo; al eliminar un recurso, su cupo se libera para crear otro. Los cupos extra comprados son permanentes y se suman al plan vigente. Si un plan vence, los recursos ya creados siguen funcionando y sus destinos pueden modificarse gratuitamente, pero no se pueden crear nuevos hasta quedar dentro del cupo disponible. Las solicitudes de devolución de dinero se revisan administrativamente y no generan un reembolso automático. Las donaciones son voluntarias, independientes de las compras y no otorgan funciones ni beneficios adicionales.")}</p>
              <h2>{tr("5. Disponibilidad de funciones")}</h2><p>{tr("Las funciones que se encuentran en desarrollo no están disponibles para su contratación ni generan cargos. fastqr comunicará oportunamente cualquier cambio en la disponibilidad de sus servicios y sus condiciones.")}</p>
              <h2>{tr("6. Disponibilidad y cambios")}</h2><p>{tr("Buscamos mantener fastqr disponible, pero no garantizamos un servicio ininterrumpido ni libre de errores. Podemos realizar mantenimiento, corregir fallas, modificar funciones o discontinuar características.")}</p>
              <h2>{tr("7. Propiedad intelectual")}</h2><p>{tr("La marca, el diseño y los componentes propios de fastqr pertenecen a sus respectivos titulares. El contenido que ingresás para crear un QR sigue siendo responsabilidad tuya y debés contar con los derechos necesarios para utilizarlo.")}</p>
              <h2>{tr("8. Responsabilidad")}</h2><p>{tr("Antes de distribuir un código QR, verificá su contenido y probá que dirija al destino correcto. Nada de lo aquí indicado limita derechos irrenunciables reconocidos por la normativa aplicable.")}</p>
              <h2>{tr("9. Privacidad")}</h2><p>{tr("El tratamiento de datos personales se describe en nuestra")} <button type="button" className="inline-page-link" onClick={() => navigateToPage("privacy")}>{tr("Política de privacidad")}</button>.</p>
              <h2>{tr("10. Ley aplicable y contacto")}</h2><p>{tr("Estos términos se interpretarán conforme a las leyes de la República Argentina, sin perjuicio de las normas imperativas de protección al consumidor que pudieran corresponder en el país de residencia del usuario. Contacto:")} <a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a>.</p>
              <p className="legal-note">{tr("Borrador inicial. Antes de publicar el servicio, debe revisarse con asesoramiento legal y completarse con la identidad y domicilio del titular y los mecanismos de atención al consumidor aplicables.")}</p>
            </article>
          )}
          {activePage === "contact" && (
            <article className="legal-document contact-document">
              <span className="eyebrow">{tr("ESTAMOS PARA AYUDARTE")}</span><h1>{tr("Contactate con fastqr")}</h1>
              <p className="legal-lead">{tr("¿Tenés una consulta, encontraste un problema o querés compartir una sugerencia? Escribinos.")}</p>
              <div className="contact-email-card"><Mail size={22} /><div><span>{tr("Correo de soporte")}</span><a href="mailto:fastqr.support@gmail.com">fastqr.support@gmail.com</a></div></div>
              <h2>{tr("Enviá tu consulta")}</h2><p>{tr("Al enviar el formulario, se abrirá tu aplicación de correo con el mensaje preparado para que puedas revisarlo y enviarlo.")}</p>
              <form className="contact-form" onSubmit={handleContactSubmit}>
                <label>{tr("Nombre")}<input value={contactName} onChange={(event) => setContactName(event.target.value)} required maxLength={100} placeholder={tr("Tu nombre")} /></label>
                <label>{tr("Correo electrónico")}<input type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} required maxLength={254} placeholder={language === "en" ? "you@email.com" : "tu@email.com"} /></label>
                <label>{tr("Motivo de contacto")}<select value={contactSubject} onChange={(event) => setContactSubject(event.target.value)}><option>Consulta general</option><option>{tr("Problema técnico")}</option><option>{tr("Cuenta y acceso")}</option><option>{tr("Créditos, QR dinámicos y enlaces")}</option><option>{tr("Privacidad y datos personales")}</option><option>Sugerencia</option></select></label>
                <label>Mensaje<textarea value={contactMessage} onChange={(event) => setContactMessage(event.target.value)} required minLength={10} maxLength={4000} rows={6} placeholder={tr("Contanos cómo podemos ayudarte...")} /></label>
                <button type="submit" className="contact-submit"><Mail size={17} /> {tr("Preparar correo")}</button>
              </form>
            </article>
          )}
        </main>
      )}

      <footer className="footer footer-expanded" aria-label={tr("Pie de página")}>
        <div className="footer-main">
          <div className="footer-brand-block">
            <a href="#top" className="footer-brand" aria-label={tr("fastqr, volver al inicio")} onClick={(event) => { event.preventDefault(); navigateToPage("home"); }}>
              <img src="/branding/fastqr-logo-icon.svg" alt="" className="brand-mark-default" />
              <img src="/branding/fastqr-logo-icon-reversed.svg" alt="" className="brand-mark-reversed" />
              <span className="brand-wordmark">fast<span>qr</span></span>
            </a>
            <p>{tr("Creá, personalizá y compartí tus códigos QR de manera rápida y sencilla.")}</p>
            <span className="footer-tagline">{tr("Simple. Rápido. A tu manera.")}</span>
          </div>

          <nav className="footer-links" aria-label="Explorar fastqr">
            <div className="footer-link-group">
              <h3>Explorar</h3>
              <button type="button" onClick={() => navigateToPage("home")}>{tr("Generador QR")}</button>
              <button type="button" onClick={() => navigateToPage("history")}>{tr("Mis QR")}</button>
              <button type="button" onClick={() => navigateToPage("shortener")}>{tr("Enlaces cortos")}</button>
              <button type="button" onClick={() => navigateToPage("dynamic-qr")}>{tr("QR dinámicos")}</button>
              <button type="button" onClick={() => navigateToPage("donate")}>{tr("Apoyar fastqr")}</button>
              <button type="button" onClick={() => authUser ? navigateToPage("profile") : openAuthModal("login")}>
                {authUser ? tr("Mi cuenta") : "Ingresar"}
              </button>
            </div>
            <div className="footer-link-group">
              <h3>{tr("Información")}</h3>
              <button type="button" onClick={() => navigateToPage("privacy")}>{tr("Privacidad")}</button>
              <button type="button" onClick={() => navigateToPage("terms")}>{tr("Términos y condiciones")}</button>
              <button type="button" onClick={() => navigateToPage("contact")}>{tr("Contacto")}</button>
            </div>
          </nav>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} {tr("fastqr. Todos los derechos reservados.")}</span>
          <span className="footer-made">{tr("Creado por Gabriel Arrieta · Hecho para crear, compartir y conectar.")}</span>
        </div>
      </footer>

    </div>

  );

}

export default App;
