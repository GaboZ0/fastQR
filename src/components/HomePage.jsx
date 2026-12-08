import { useEffect, useRef, useState } from "react";
import { StyleSelector, ColorEditor } from "./editor/StyleControls";
import { dotStyles, cornerSquareStyles, cornerDotStyles } from "./editor/styleOptions";
import QrPresetGallery from "../components/QrPresetGallery";
import { shouldSuggestType } from "../components/editor/rubroTemplates";
import { DesignToolbar, SavedStyles, QrInsights, EditorSectionNav } from "../components/editor/EditorTools";
import QrTypeFields from "../components/QrTypeFields";
import { isExtraType } from "../lib/qrFormats";
import { QrCode, Download, Heart, ImagePlus, X, Lock, RefreshCw, CheckCircle2, Copy, Check, Share2 } from "lucide-react";
import { translateText } from "../i18n";
// Extraído de App.jsx sin cambios de comportamiento. Recibe por props el estado que usa.
export default function HomePage({ language, applyDesign, authUser, backgroundColor, backgroundGradientColor1, backgroundGradientColor2, backgroundGradientRotation, backgroundGradientType, backgroundMode, canCopyImage, canShareFiles, changeType, color, content, copyQrImage, cornerDotStyle, cornerSquareStyle, customCornerDotColor, customCornerDotColorEnabled, customCornerSquareColor, customCornerSquareColorEnabled, customDotsColor, customDotsColorEnabled, deleteSavedStyle, designHistory, dotStyle, downloadQR, downloadQrAs, editorScrollRef, error, errorCorrectionLevel, extra, generated, generatorUnlocked, goPremium, handleLogoUpload, hasRenderedQr, loading, logoBackgroundKeyColor, logoError, logoFileName, logoForQr, logoInputRef, logoIsOfficial, logoPresetId, logoRemoveAllWhites, logoRemoveWhiteBackground, logoSize, logoWhiteBackground, logoWhiteTolerance, navigateToPage, qrAnalysis, qrColorMode, qrContainerRef, qrGradientColor1, qrGradientColor2, qrGradientRotation, qrGradientType, qrResolution, qrSuccessVisible, qrType, quietZone, removeLogo, saveCurrentStyle, savedStyles, setBackgroundColor, setBackgroundGradientColor1, setBackgroundGradientColor2, setBackgroundGradientRotation, setBackgroundGradientType, setBackgroundMode, setColor, setCornerDotStyle, setCornerSquareStyle, setCustomCornerDotColor, setCustomCornerDotColorEnabled, setCustomCornerSquareColor, setCustomCornerSquareColorEnabled, setCustomDotsColor, setCustomDotsColorEnabled, setDotStyle, setError, setErrorCorrectionLevel, setExtra, setGenerated, setLogoData, setLogoError, setLogoFileName, setLogoForQr, setLogoIsOfficial, setLogoPresetId, setLogoRemoveAllWhites, setLogoRemoveWhiteBackground, setLogoSize, setLogoWhiteBackground, setManualRefreshKey, setQrColorMode, setQrGradientColor1, setQrGradientColor2, setQrGradientRotation, setQrGradientType, setQrResolution, setQuietZone, setTransparentBackground, setVcardEmail, setVcardName, setVcardOrganization, setVcardPhone, setWifiHidden, setWifiName, setWifiPassword, setWifiSecurity, shareQrImage, shuffleDesign, swapDesignColors, toggleLogoRemoveAllWhites, toggleLogoWhiteBackground, toggleLogoWhiteRemoval, transparentBackground, types, updateContent, updateLogoBackgroundKeyColor, updateLogoWhiteTolerance, vcardEmail, vcardName, vcardOrganization, vcardPhone, wifiHidden, wifiName, wifiPassword, wifiSecurity }) {
  const tr = (value) => translateText(language, value);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef(0);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const handleCopy = async () => {
    if (!(await copyQrImage())) return;
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1800);
  };
  const [showAllTypes, setShowAllTypes] = useState(false);
  return (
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
        ) : isExtraType(qrType) ? (
          <QrTypeFields type={qrType} values={extra} language={language}
            onChange={(name, value) => { setExtra((prev) => ({ ...prev, [name]: value })); setGenerated(false); setError(""); }} />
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


        <EditorSectionNav language={language} scrollRootRef={editorScrollRef} />

        <label className="field-label editor-anchor" id="editor-content">{tr("Tipo de contenido")}</label>

        <div className={`type-selector type-selector-priority ${showAllTypes ? "is-expanded" : ""}`} role="group" aria-label={tr("Elegí qué querés compartir")}>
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

        <button className="type-selector-toggle" type="button" aria-expanded={showAllTypes} onClick={() => setShowAllTypes((value) => !value)}>
          {showAllTypes ? tr("Ver menos") : tr("Ver todos")}
          <span aria-hidden="true">{showAllTypes ? "⌃" : "⌄"}</span>
        </button>

        <p className="bulk-entry">
          <button type="button" className="bulk-entry-link" onClick={() => navigateToPage("bulk-qr")}>{tr("Crear varios QR desde un CSV")}</button>
        </p>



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
            qrType={qrType}
            content={content}
            onPremiumClick={goPremium}
            onApplyPreset={(preset) => {
              setColor(preset.color); setQrColorMode("solid");
              setBackgroundColor(preset.background); setBackgroundMode("solid");
              setTransparentBackground(false); setDotStyle(preset.dots);
              setCornerSquareStyle(preset.corners); setCornerDotStyle(preset.cornerDots);
              setCustomDotsColorEnabled(false); setCustomCornerSquareColorEnabled(false);
              setCustomCornerDotColorEnabled(false); setQuietZone(16);
              setErrorCorrectionLevel("H"); setGenerated(false);
              // Las plantillas por rubro sugieren el tipo, solo si no hay nada escrito.
              const suggested = shouldSuggestType(preset, { qrType, content, wifiName, wifiPassword, vcardName, vcardPhone, vcardEmail, vcardOrganization, extra });
              if (suggested) changeType(suggested);
            }}
            onSelectLogo={(logo) => {
              if (!generatorUnlocked) return;
              setLogoForQr(logo.data); setLogoData(logo.data); setLogoPresetId(logo.id); setLogoIsOfficial(Boolean(logo.official));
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
              {!logoIsOfficial ? (
              <>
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
              ) : (
                <p className="logo-official-note">{tr("Logo oficial: se usa sin modificar, como piden las pautas de la marca. Solo podés cambiar su tamaño.")}</p>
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
                <button type="button" className={`qr-quick-action ${copied ? "is-done" : ""}`} onClick={handleCopy} disabled={!generated || loading}>
                  {copied ? <Check size={16} className="fq-check-pop" /> : <Copy size={16} />} {copied ? tr("¡Copiado!") : tr("Copiar imagen")}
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

    <section className="seo-home-content" aria-labelledby="seo-home-title">
      <div className="seo-home-intro">
        <span className="seo-home-eyebrow">{language === "en" ? "FREE ONLINE QR CODE GENERATOR" : "GENERADOR DE CÓDIGOS QR ONLINE"}</span>
        <h2 id="seo-home-title">
          {language === "en"
            ? "Free QR code generator: create static QR codes online with fastqr"
            : "Generador de QR gratis: creá códigos QR estáticos online con fastqr"}
        </h2>
        <p>
          {language === "en"
            ? "Create static QR codes to share website links, WhatsApp chats, Wi-Fi access, social profiles, documents and contact details. Choose what you want to share, customize the design and download your code in your browser."
            : "Creá códigos QR estáticos para compartir enlaces, conversaciones de WhatsApp, acceso a redes Wi-Fi, perfiles sociales, documentos y datos de contacto. Elegí qué querés compartir, personalizá el diseño y descargá tu código desde el navegador."}
        </p>
      </div>

      <div className="seo-home-grid">
        <article>
          <h3>{language === "en" ? "Create a free QR code online" : "Crear un código QR gratis online"}</h3>
          <p>
            {language === "en"
              ? "Use fastqr to generate a static QR code without installing an app or creating an account. The information you enter is encoded in the QR image, ready to scan, download and share."
              : "Usá fastqr para generar un código QR estático sin instalar aplicaciones ni crear una cuenta. La información que ingresás queda codificada en la imagen, lista para escanear, descargar y compartir."}
          </p>
        </article>

        <article>
          <h3>{language === "en" ? "Customize and download your QR code" : "Personalizá y descargá tu código QR"}</h3>
          <p>
            {language === "en"
              ? "Adjust colors, gradients, dot and corner shapes, add a logo, choose a template or use a transparent background. Download the result in PNG, SVG, PDF or WEBP and test it before printing."
              : "Ajustá colores, degradados y formas de puntos y esquinas; agregá un logo, elegí una plantilla o usá un fondo transparente. Descargá el resultado en PNG, SVG, PDF o WEBP y probalo antes de imprimirlo."}
          </p>
        </article>

        <article>
          <h3>{language === "en" ? "Create a QR code for Wi-Fi" : "Crear un QR para Wi-Fi"}</h3>
          <p>
            {language === "en"
              ? "Share your network name and password in a scannable code. Guests with compatible devices can use it to connect without typing the details manually."
              : "Compartí el nombre y la contraseña de tu red en un código escaneable. Los invitados con dispositivos compatibles pueden usarlo para conectarse sin escribir los datos manualmente."}
          </p>
          <a href={language === "en" ? "/en/create-wifi-qr/" : "/crear-qr-wifi/"}>
            {language === "en" ? "Create a free Wi-Fi QR code" : "Crear un QR Wi-Fi gratis"}
          </a>
        </article>

        <article>
          <h3>{language === "en" ? "Make a QR code for WhatsApp" : "Crear un QR para WhatsApp"}</h3>
          <p>
            {language === "en"
              ? "Let customers and contacts open a chat with your number after scanning. The code opens the conversation; it does not send a message automatically."
              : "Permití que clientes y contactos abran un chat con tu número al escanear. El código abre la conversación, pero no envía mensajes automáticamente."}
          </p>
          <a href={language === "en" ? "/en/create-whatsapp-qr/" : "/crear-qr-whatsapp/"}>
            {language === "en" ? "Create a WhatsApp QR code" : "Crear un QR para WhatsApp"}
          </a>
        </article>

        <article>
          <h3>{language === "en" ? "Turn links and PDFs into QR codes" : "Convertir enlaces y PDF en códigos QR"}</h3>
          <p>
            {language === "en"
              ? "Link to a website, catalog, form or publicly accessible PDF. A static QR code keeps the destination that was encoded when it was created, so check that the link works before sharing."
              : "Enlazá un sitio web, catálogo, formulario o PDF de acceso público. Un QR estático conserva el destino que se codificó al crearlo; por eso conviene comprobar que el enlace funcione antes de compartirlo."}
          </p>
          <nav className="seo-tool-links" aria-label={language === "en" ? "Link and PDF QR tools" : "Herramientas QR para enlaces y PDF"}>
            <a href={language === "en" ? "/en/create-link-qr/" : "/crear-qr-enlace/"}>{language === "en" ? "QR code for a link" : "QR para un enlace"}</a>
            <a href={language === "en" ? "/en/create-pdf-qr/" : "/crear-qr-pdf/"}>{language === "en" ? "QR code for PDF" : "QR para PDF"}</a>
          </nav>
        </article>

        <article>
          <h3>{language === "en" ? "Share social profiles and contact details" : "Compartir perfiles y datos de contacto"}</h3>
          <p>
            {language === "en"
              ? "Create QR codes for Instagram, Facebook, TikTok, YouTube, LinkedIn, maps and digital contact cards. Add them to business cards, menus, packaging, signs or presentations."
              : "Creá códigos QR para Instagram, Facebook, TikTok, YouTube, LinkedIn, mapas y tarjetas de contacto digitales. Agregalos a tarjetas personales, menús, envases, carteles o presentaciones."}
          </p>
          <nav className="seo-tool-links" aria-label={language === "en" ? "Social and contact QR tools" : "Herramientas QR para redes y contacto"}>
            <a href={language === "en" ? "/en/create-instagram-qr/" : "/crear-qr-instagram/"}>{language === "en" ? "Instagram QR" : "QR para Instagram"}</a>
            <a href={language === "en" ? "/en/create-contact-qr/" : "/crear-qr-contacto/"}>{language === "en" ? "Contact QR" : "QR de contacto"}</a>
            <a href={language === "en" ? "/en/create-google-maps-qr/" : "/crear-qr-google-maps/"}>{language === "en" ? "Google Maps QR" : "QR para Google Maps"}</a>
            <a href={language === "en" ? "/en/create-restaurant-menu-qr/" : "/crear-qr-menu-restaurante/"}>{language === "en" ? "Restaurant menu QR" : "QR para menú de restaurante"}</a>
          </nav>
        </article>
      </div>

      <section className="seo-home-howto" aria-labelledby="seo-home-howto-title">
        <h3 id="seo-home-howto-title">
          {language === "en" ? "How to create a QR code with fastqr" : "Cómo crear un código QR con fastqr"}
        </h3>
        <ol>
          <li>
            <strong>{language === "en" ? "Choose the content type." : "Elegí el tipo de contenido."}</strong>{" "}
            {language === "en" ? "Select a link, WhatsApp, Wi-Fi, text, contact or another available option in the generator above." : "Seleccioná un enlace, WhatsApp, Wi-Fi, texto, contacto u otra opción disponible en el generador de arriba."}
          </li>
          <li>
            <strong>{language === "en" ? "Enter the information." : "Completá la información."}</strong>{" "}
            {language === "en" ? "Add the destination or details you want people to open when they scan the code." : "Ingresá el destino o los datos que querés que otras personas abran al escanear el código."}
          </li>
          <li>
            <strong>{language === "en" ? "Customize, download and test." : "Personalizá, descargá y probá."}</strong>{" "}
            {language === "en" ? "Choose the appearance, download your QR code and scan it with another device before publishing or printing it." : "Elegí el diseño, descargá tu QR y escanealo con otro dispositivo antes de publicarlo o imprimirlo."}
          </li>
        </ol>
      </section>

      <section className="seo-home-faq" aria-labelledby="seo-home-faq-title">
        <h3 id="seo-home-faq-title">
          {language === "en" ? "Frequently asked questions about the free QR code generator" : "Preguntas frecuentes sobre el generador de QR gratis"}
        </h3>
        <details>
          <summary>{language === "en" ? "Is fastqr a free QR code generator?" : "¿fastqr es un generador de QR gratis?"}</summary>
          <p>
            {language === "en"
              ? "Yes. You can create and download static QR codes for free. Premium plans and credits are for separate services such as dynamic QR codes and short links."
              : "Sí. Podés crear y descargar códigos QR estáticos gratis. Los planes Premium y los créditos corresponden a servicios distintos, como los QR dinámicos y los enlaces cortos."}
          </p>
        </details>
        <details>
          <summary>{language === "en" ? "Do I need to sign up to create a static QR code?" : "¿Necesito registrarme para crear un QR estático?"}</summary>
          <p>
            {language === "en"
              ? "No. You can use the static QR generator without creating an account. An account is useful if you want to save codes in your history and access them later."
              : "No. Podés usar el generador de QR estáticos sin crear una cuenta. Registrarte sirve para guardar códigos en tu historial y consultarlos más adelante."}
          </p>
        </details>
        <details>
          <summary>{language === "en" ? "What is the difference between a static and a dynamic QR code?" : "¿Cuál es la diferencia entre un QR estático y uno dinámico?"}</summary>
          <p>
            {language === "en"
              ? "A static QR code stores its content in the image and cannot be edited after it is created. A dynamic QR code uses a managed destination that can be updated later; fastqr offers dynamic QR tools separately through its plans."
              : "Un QR estático guarda su contenido en la imagen y no se puede editar después de crearlo. Un QR dinámico utiliza un destino administrado que puede actualizarse más adelante; fastqr ofrece esa herramienta por separado mediante sus planes."}
          </p>
        </details>
        <details>
          <summary>{language === "en" ? "Does a static QR code expire?" : "¿Un código QR estático vence?"}</summary>
          <p>
            {language === "en"
              ? "A static QR code has no built-in expiration date. It will keep working as long as the website, file or destination it points to remains available."
              : "Un QR estático no tiene una fecha de vencimiento propia. Seguirá funcionando mientras el sitio, archivo o destino al que dirige permanezca disponible."}
          </p>
        </details>
        <details>
          <summary>{language === "en" ? "Which file formats can I download?" : "¿En qué formatos puedo descargar mi código QR?"}</summary>
          <p>
            {language === "en"
              ? "fastqr supports PNG, SVG, PDF and WEBP downloads. Choose the format that best fits your screen, document or print workflow."
              : "fastqr permite descargar en PNG, SVG, PDF y WEBP. Elegí el formato que mejor se adapte a tu pantalla, documento o material impreso."}
          </p>
        </details>
        <details>
          <summary>{language === "en" ? "Can I create a QR code for Wi-Fi?" : "¿Puedo crear un código QR para Wi-Fi?"}</summary>
          <p>
            {language === "en"
              ? "Yes. Choose Wi-Fi in the generator, enter your network name and security type, and add the password if the network requires one. Share the code only with people you want to let access your network."
              : "Sí. Elegí Wi-Fi en el generador, ingresá el nombre de la red y el tipo de seguridad, y agregá la contraseña si corresponde. Compartí el código solo con las personas a las que quieras dar acceso a tu red."}
          </p>
        </details>
        <details>
          <summary>{language === "en" ? "Can I create a QR code that opens a WhatsApp chat?" : "¿Puedo crear un QR que abra un chat de WhatsApp?"}</summary>
          <p>
            {language === "en"
              ? "Yes. Select WhatsApp and enter the number with its country code. Scanning the QR opens a chat with that number; it does not send a message automatically."
              : "Sí. Seleccioná WhatsApp e ingresá el número con su código de país. Al escanear el QR se abre un chat con ese número; no se envía ningún mensaje automáticamente."}
          </p>
        </details>
      </section>

      <nav className="seo-home-related" aria-label={language === "en" ? "Explore QR code guides" : "Explorá las guías para crear códigos QR"}>
        <span>{language === "en" ? "Explore more QR tools:" : "Conocé más herramientas QR:"}</span>
        <a href={language === "en" ? "/en/create-link-qr/" : "/crear-qr-enlace/"}>{language === "en" ? "QR code for a link" : "QR para enlaces"}</a>
        <a href={language === "en" ? "/en/create-whatsapp-qr/" : "/crear-qr-whatsapp/"}>{language === "en" ? "WhatsApp QR" : "QR para WhatsApp"}</a>
        <a href={language === "en" ? "/en/create-wifi-qr/" : "/crear-qr-wifi/"}>{language === "en" ? "Wi-Fi QR" : "QR para Wi-Fi"}</a>
        <a href={language === "en" ? "/en/create-instagram-qr/" : "/crear-qr-instagram/"}>{language === "en" ? "Instagram QR" : "QR para Instagram"}</a>
        <a href={language === "en" ? "/en/create-pdf-qr/" : "/crear-qr-pdf/"}>{language === "en" ? "PDF QR" : "QR para PDF"}</a>
        <a href={language === "en" ? "/en/create-contact-qr/" : "/crear-qr-contacto/"}>{language === "en" ? "Contact QR" : "QR de contacto"}</a>
      </nav>
    </section>

  </main>
  );
}
