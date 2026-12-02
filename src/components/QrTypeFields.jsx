import { TYPE_FIELDS } from "../lib/qrFormats";
import { tx } from "../i18n";

// Campos de los tipos de QR que se arman con varios datos (correo, SMS, teléfono, ubicación, evento y perfiles).
export default function QrTypeFields({ type, values, onChange, language }) {
  const fields = TYPE_FIELDS[type];
  if (!fields) return null;
  return (
    <div className="wifi-qr-fields">
      {fields.map((field) => {
        const id = `qr-extra-${field.name}`;
        const common = {
          id,
          value: values[field.name] || "",
          placeholder: field.placeholder,
          onChange: (event) => onChange(field.name, event.target.value)
        };
        return (
          <div key={field.name}>
            <label className="field-label" htmlFor={id}>{tx(language, field.es, field.en)}</label>
            {field.input === "textarea"
              ? <textarea rows={3} maxLength={1000} {...common} />
              : <input type={field.input || "text"} autoComplete="off" maxLength={300} {...common} />}
          </div>
        );
      })}
    </div>
  );
}
