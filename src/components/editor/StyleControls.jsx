import { Heart } from "lucide-react";
import { translateText } from "../../i18n";
import { SwatchRow } from "./EditorTools";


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

export function StyleSelector({ title, description, category, options, value, onChange, language = "es" }) {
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

export function ColorEditor({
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
          {tr("Degradado")}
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

