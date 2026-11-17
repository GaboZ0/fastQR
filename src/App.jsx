import { useCallback, useEffect, useRef, useState } from "react";

import QRCodeStyling from "qr-code-styling";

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

  X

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

  onReset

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

      <div className="paint-mode-switch">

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

          className={mode === "gradient" ? "active" : ""}

          onClick={() => onModeChange("gradient")}

          aria-pressed={mode === "gradient"}

        >

          Degradado

        </button>

      </div>

      {mode === "solid" ? (

        <div className="paint-color-row">

          <input

            id={`${id}-solid`}

            type="color"

            value={solidColor}

            onChange={(e) => onSolidColorChange(e.target.value)}

          />

          <span>{solidColor.toUpperCase()}</span>

        </div>

      ) : (

        <div className="gradient-controls">

          <div className="gradient-color-row">

            <div className="gradient-color-field">

              <label htmlFor={`${id}-color1`}>Color inicial</label>

              <div className="paint-color-row">

                <input

                  id={`${id}-color1`}

                  type="color"

                  value={gradientColor1}

                  onChange={(e) => onGradientColor1Change(e.target.value)}

                />

                <span>{gradientColor1.toUpperCase()}</span>

              </div>

            </div>

            <div className="gradient-color-field">

              <label htmlFor={`${id}-color2`}>Color final</label>

              <div className="paint-color-row">

                <input

                  id={`${id}-color2`}

                  type="color"

                  value={gradientColor2}

                  onChange={(e) => onGradientColor2Change(e.target.value)}

                />

                <span>{gradientColor2.toUpperCase()}</span>

              </div>

            </div>

          </div>

          <label className="gradient-field-label" htmlFor={`${id}-type`}>

            Tipo de degradado

          </label>

          <select

            id={`${id}-type`}

            className="gradient-select"

            value={gradientType}

            onChange={(e) => onGradientTypeChange(e.target.value)}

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

                onChange={(e) => onRotationChange(e.target.value)}

              >

                <option value="0">Horizontal</option>

                <option value="45">Diagonal</option>

                <option value="90">Vertical</option>

                <option value="135">Diagonal inversa</option>

              </select>

            </>

          )}

          <div className="gradient-preview" style={{ background: gradientPreview }} />

        </div>

      )}

    </div>

  );

}

function App() {

  const qrContainerRef = useRef(null);

  const qrCodeRef = useRef(null);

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

  const [qrType, setQrType] = useState("url");

  const [content, setContent] = useState("https://fastqr.com.ar");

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

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  // Logo opcional que se coloca en el centro del código QR.
  const logoInputRef = useRef(null);
  const [logoData, setLogoData] = useState("");
  const [logoForQr, setLogoForQr] = useState("");
  const [logoFileName, setLogoFileName] = useState("");
  const [logoSize, setLogoSize] = useState(25);
  const [logoWhiteBackground, setLogoWhiteBackground] = useState(true);
  const [logoError, setLogoError] = useState("");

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

        : { color };

    const backgroundOptions =

      backgroundMode === "gradient"

        ? {

            gradient: createGradient(

              backgroundGradientType,

              backgroundGradientColor1,

              backgroundGradientColor2,

              backgroundGradientRotation

            )

          }

        : { color: backgroundColor };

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

      width: 260,

      height: 260,

      type: "canvas",

      data: "https://fastqr.com.ar",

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

  // Actualiza automáticamente el diseño cuando ya existe un QR.
  useEffect(() => {
    if (!generated || !qrCodeRef.current) return;

    smallDotsRef.current = dotStyle === "small-dots";
    qrCodeRef.current.update(getDesignOptions());
  }, [generated, dotStyle, getDesignOptions]);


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

  const generateQR = async () => {

    try {

      setError("");

      if (!content.trim()) {

        throw new Error("Ingresá el contenido que querés convertir en QR.");

      }

      if (!qrCodeRef.current) {

        throw new Error("El generador todavía se está iniciando. Intentá nuevamente.");

      }

      const data = getQRData();

      setGenerated(false);

      setLoading(true);

      await new Promise((resolve) => setTimeout(resolve, 450));

      smallDotsRef.current = dotStyle === "small-dots";

      qrCodeRef.current.update({

        data,

        ...getDesignOptions()

      });

      setGenerated(true);

    } catch (err) {

      setGenerated(false);

      setError(err.message || "No se pudo generar el código QR.");

    } finally {

      setLoading(false);

    }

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

    qrCodeRef.current.download({

      name: "FastQR",

      extension: "png"

    });

  };

  const updateContent = (value) => {

    setContent(value);

    setGenerated(false);

    setError("");

  };

  const changeType = (type) => {

    setQrType(type);

    setContent(type === "url" ? "https://fastqr.com.ar" : "");

    setGenerated(false);

    setError("");

  };

  return (

    <div className="app">

      <header className="header">

        <a href="#" className="logo">

          <QrCode size={27} strokeWidth={2.5} />

          <span>

            Fast<span>QR</span>

          </span>

        </a>

        <div className="header-actions">

          <div className="theme-switcher" role="group" aria-label="Elegir apariencia">

            <button

              type="button"

              className={themePreference === "system" ? "active" : ""}

              onClick={() => setThemePreference("system")}

              aria-label="Usar tema del sistema"

              aria-pressed={themePreference === "system"}

              title="Automático según tu computadora"

            >

              <Monitor size={16} />

            </button>

            <button

              type="button"

              className={themePreference === "light" ? "active" : ""}

              onClick={() => setThemePreference("light")}

              aria-label="Activar modo claro"

              aria-pressed={themePreference === "light"}

              title="Modo claro"

            >

              <Sun size={16} />

            </button>

            <button

              type="button"

              className={themePreference === "dark" ? "active" : ""}

              onClick={() => setThemePreference("dark")}

              aria-label="Activar modo oscuro"

              aria-pressed={themePreference === "dark"}

              title="Modo oscuro"

            >

              <Moon size={16} />

            </button>

          </div>

          <a href="#premium" className="premium-link">

            <Crown size={16} />

            Premium

          </a>

        </div>

      </header>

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

              <span className="free-label">GRATIS</span>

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

              placeholder={qrType === "url" ? "https://ejemplo.com" : "5492641234567"}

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

              onReset={() => {

                setBackgroundColor("#ffffff");

                setBackgroundMode("solid");

                setBackgroundGradientType("linear");

                setBackgroundGradientColor1("#ffffff");

                setBackgroundGradientColor2("#fed7aa");

                setBackgroundGradientRotation("0");

              }}

            />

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

              className="generate-button"

              onClick={generateQR}

              disabled={loading}

              type="button"

            >

              <Zap size={18} />

              {loading ? "Generando..." : "Generar QR"}

            </button>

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

            <div className="qr-frame">

              {loading && (

                <div className="loading-preview">

                  <LoaderCircle className="loading-spinner" size={43} />

                  <p>Generando tu código QR...</p>

                  <span>Estamos preparando tu código</span>

                </div>

              )}

              {!generated && !loading && (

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

                  : "Ingresá tu contenido y presioná Generar QR."}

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

      <footer className="footer">

        <span className="footer-logo">FastQR</span>

        <span>Simple. Rápido. A tu manera.</span>

      </footer>

    </div>

  );

}

export default App;
