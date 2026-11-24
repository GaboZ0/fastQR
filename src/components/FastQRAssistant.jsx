import { useEffect, useRef, useState } from "react";
import { Bot, CircleHelp, LoaderCircle, Send, X } from "lucide-react";
import { supabase } from "../lib/supabase";

const PAGE_LABELS = {
  home: "Generador de códigos QR",
  "dynamic-qr": "QR dinámicos",
  shortener: "Enlaces cortos",
  history: "Historial de QR",
  credits: "Créditos",
  profile: "Perfil y cuenta",
  admin: "Administración",
  "credits-admin": "Administración de créditos",
  donate: "Apoyar FastQR",
  privacy: "Política de privacidad",
  terms: "Términos y condiciones",
  contact: "Contacto"
};

const INITIAL_MESSAGE = {
  role: "assistant",
  content: "¡Hola! Soy el asistente virtual de FastQR. 🤖\n\nPuedo ayudarte a crear códigos QR, personalizarlos, entender los QR dinámicos, los enlaces cortos, los créditos y el funcionamiento de tu cuenta. ¿Qué necesitás saber?"
};

export default function FastQRAssistant({ activePage = "home" }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      inputRef.current?.focus();
    }
  }, [isOpen, messages, isSending]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const sendMessage = async (event) => {
    event?.preventDefault();
    const cleanMessage = input.trim();
    if (!cleanMessage || isSending) return;
    if (cleanMessage.length > 1200) {
      setError("Tu consulta es demasiado larga. Resumila en menos de 1200 caracteres.");
      return;
    }

    const nextMessages = [...messages, { role: "user", content: cleanMessage }];
    setMessages(nextMessages);
    setInput("");
    setError("");
    setIsSending(true);

    try {
      const { data, error: invokeError } = await supabase.functions.invoke("fastqr-assistant", {
        body: {
          messages: nextMessages.slice(-10).map(({ role, content }) => ({ role, content })),
          currentPage: PAGE_LABELS[activePage] || "FastQR"
        }
      });
      if (invokeError) throw invokeError;
      if (!data?.reply) throw new Error(data?.error || "El asistente no pudo responder. Intentá nuevamente.");
      setMessages((current) => [...current, { role: "assistant", content: data.reply }]);
    } catch (sendError) {
      console.error("Error al consultar el asistente de FastQR:", sendError);
      setError("No pude conectarme en este momento. Intentá nuevamente dentro de unos instantes.");
    } finally {
      setIsSending(false);
    }
  };

  const resetChat = () => {
    if (isSending) return;
    setMessages([INITIAL_MESSAGE]);
    setError("");
    setInput("");
  };

  return (
    <div className="fastqr-assistant">
      {isOpen && (
        <section className="fastqr-assistant-panel" role="dialog" aria-label="Asistente virtual de FastQR" aria-modal="false">
          <header className="fastqr-assistant-header">
            <div className="fastqr-assistant-avatar"><Bot size={21} /></div>
            <div className="fastqr-assistant-heading">
              <strong>Ayudante FastQR</strong>
              <span><i /> Asistente virtual con IA</span>
            </div>
            <button type="button" className="fastqr-assistant-close" onClick={() => setIsOpen(false)} aria-label="Cerrar asistente">
              <X size={19} />
            </button>
          </header>

          <div className="fastqr-assistant-context">
            Estás en: <strong>{PAGE_LABELS[activePage] || "FastQR"}</strong>
          </div>

          <div className="fastqr-assistant-messages" aria-live="polite" aria-relevant="additions text">
            {messages.map((message, index) => (
              <div className={`fastqr-assistant-message ${message.role === "user" ? "is-user" : "is-assistant"}`} key={index}>
                {message.role === "assistant" && <span className="fastqr-assistant-message-icon"><Bot size={15} /></span>}
                <p>{message.content}</p>
              </div>
            ))}
            {isSending && (
              <div className="fastqr-assistant-message is-assistant is-loading">
                <span className="fastqr-assistant-message-icon"><Bot size={15} /></span>
                <p><LoaderCircle size={15} className="fastqr-assistant-spinner" /> Estoy pensando...</p>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {error && <p className="fastqr-assistant-error" role="alert">{error}</p>}

          <form className="fastqr-assistant-form" onSubmit={sendMessage}>
            <label className="fastqr-assistant-sr-only" htmlFor="fastqr-assistant-input">Escribí tu consulta</label>
            <textarea
              id="fastqr-assistant-input"
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Escribí tu pregunta..."
              rows={1}
              maxLength={1200}
              disabled={isSending}
            />
            <button type="submit" disabled={!input.trim() || isSending} aria-label="Enviar consulta">
              {isSending ? <LoaderCircle size={18} className="fastqr-assistant-spinner" /> : <Send size={18} />}
            </button>
          </form>
          <div className="fastqr-assistant-footer">
            <span>Las respuestas pueden contener errores.</span>
            <button type="button" onClick={resetChat} disabled={isSending}>Nueva conversación</button>
          </div>
        </section>
      )}

      <button
        type="button"
        className={`fastqr-assistant-launcher ${isOpen ? "is-open" : ""}`}
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Cerrar ayudante virtual" : "Abrir ayudante virtual"}
        aria-expanded={isOpen}
      >
        {isOpen ? <X size={24} /> : <CircleHelp size={27} />}
      </button>
    </div>
  );
}
