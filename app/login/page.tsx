"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const supabase = createClient();
    if (!supabase) {
      setError("Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
      setBusy(false);
      return;
    }

    if (mode === "signup") {
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (authError) setError(authError.message);
      else if (data.session) router.replace("/dashboard");
      else setMessage("Revisa tu correo para confirmar la cuenta. Después podrás iniciar sesión.");
    } else {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) setError("No pudimos iniciar sesión. Revisa tu correo y contraseña.");
      else {
        router.replace("/dashboard");
        router.refresh();
      }
    }
    setBusy(false);
  }

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link className="brand" href="/" aria-label="QueueZero, inicio"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>queue<span className="brand-light">zero</span></span></Link>
        <Link className="auth-home-link" href="/">Volver al sitio <span aria-hidden="true">↗</span></Link>
      </header>
      <section className="auth-layout">
        <div className="auth-story">
          <span className="eyebrow"><span className="pulse-dot" /> QUEUEZERO PARA EQUIPOS</span>
          <h1>Tu fila,<br /><span>a tu ritmo.</span></h1>
          <p>Atiende con calma. Tus clientes siguen su turno en tiempo real mientras recuperan su día.</p>
          <div className="auth-note"><span>01</span><div><strong>Un espacio para tu negocio</strong><small>Administra tu fila desde un solo lugar.</small></div><span className="auth-note-arrow">↗</span></div>
        </div>
        <div className="auth-card">
          <div className="auth-card-top"><span className="eyebrow eyebrow-muted">ACCESO PARA ANFITRIONES</span><span className="auth-card-mark">Q<span>0</span></span></div>
          <h2>{mode === "signin" ? "Qué bueno verte." : "Empieza por aquí."}</h2>
          <p className="auth-card-copy">{mode === "signin" ? "Entra a tu espacio de QueueZero." : "Crea tu cuenta para gestionar tu fila."}</p>
          <div className="auth-tabs" role="tablist" aria-label="Acceso o registro">
            <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "active" : ""} onClick={() => { setMode("signin"); setError(""); setMessage(""); }}>Iniciar sesión</button>
            <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); setMessage(""); }}>Crear cuenta</button>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <label htmlFor="host-email">Correo electrónico</label>
            <input id="host-email" name="email" type="email" autoComplete="email" placeholder="tu@negocio.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label htmlFor="host-password">Contraseña</label>
            <input id="host-password" name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} placeholder="Al menos 8 caracteres" value={password} onChange={(event) => setPassword(event.target.value)} required />
            {error && <p className="auth-feedback error" role="alert">{error}</p>}
            {message && <p className="auth-feedback success" role="status">{message}</p>}
            <button className="button button-dark auth-submit" type="submit" disabled={busy}>{busy ? "Un momento…" : mode === "signin" ? "Entrar a mi cuenta" : "Crear mi cuenta"}<span aria-hidden="true">↗</span></button>
          </form>
          <p className="auth-terms">Al continuar, aceptas usar QueueZero para administrar tu negocio.</p>
        </div>
      </section>
      <footer className="auth-footer"><span>© 2026 QueueZero</span><span>MENOS FILA. MÁS VIDA. <i>✳</i></span></footer>
    </main>
  );
}
