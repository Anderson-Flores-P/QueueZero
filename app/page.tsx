"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Ticket = {
  id: string;
  code: string;
  customer_name: string;
  status: "waiting" | "called" | "completed" | "no_show";
  created_at: string;
};

const SAVED_TICKET_KEY = "queuezero_ticket_id";

export default function HomePage() {
  const [client, setClient] = useState<Ticket | null>(null);
  const [current, setCurrent] = useState<Ticket | null>(null);
  const [ahead, setAhead] = useState(0);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async (savedId?: string | null) => {
    const supabase = createClient();
    if (!supabase) {
      setError("Falta configurar la conexión con Supabase.");
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from("tickets")
      .select("id, code, customer_name, status, created_at")
      .order("created_at", { ascending: true });
    if (queryError) {
      setError("No pudimos cargar los turnos. Revisa la conexión y las políticas de tickets.");
      setLoading(false);
      return;
    }

    const tickets = (data ?? []) as Ticket[];
    setCurrent(tickets.find((ticket) => ticket.status === "called") ?? null);
    const id = savedId === undefined ? window.localStorage.getItem(SAVED_TICKET_KEY) : savedId;
    const mine = id ? tickets.find((ticket) => ticket.id === id) ?? null : null;
    setClient(mine);

    if (!mine || mine.status === "no_show" || mine.status === "completed") {
      if (mine?.status === "no_show") setNotice("Tu turno pasó porque no te presentaste. Genera un nuevo ticket.");
      if (mine?.status === "completed") setNotice("Tu turno ya fue atendido. ¡Gracias!");
      if (mine) window.localStorage.removeItem(SAVED_TICKET_KEY);
      setAhead(0);
    } else {
      setNotice("");
      setAhead(tickets.filter((ticket) => ticket.status === "waiting" && ticket.created_at < mine.created_at).length);
    }
    setError("");
    setLoading(false);
  }, []);

  useEffect(() => {
    const savedId = window.localStorage.getItem(SAVED_TICKET_KEY);
    void refresh(savedId);
    const supabase = createClient();
    if (!supabase) return;
    const channel = supabase
      .channel("public-ticket-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, () => {
        void refresh();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [refresh]);

  async function getTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const customerName = name.trim();
    if (!customerName) return;
    const supabase = createClient();
    if (!supabase) {
      setError("Falta configurar la conexión con Supabase.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    const { count, error: countError } = await supabase.from("tickets").select("*", { count: "exact", head: true });
    if (countError) {
      setError("No pudimos consultar los turnos. Revisa los permisos de la tabla.");
      setBusy(false);
      return;
    }
    const code = `T-${String((count ?? 0) + 1).padStart(2, "0")}`;
    const { data, error: insertError } = await supabase
      .from("tickets")
      .insert({ code, customer_name: customerName, status: "waiting" })
      .select("id, code, customer_name, status, created_at")
      .single();
    if (insertError || !data) {
      setError("No pudimos crear tu turno. Inténtalo de nuevo.");
      setBusy(false);
      return;
    }
    window.localStorage.setItem(SAVED_TICKET_KEY, data.id);
    setName("");
    setNotice("Tu turno está listo.");
    await refresh(data.id);
    setBusy(false);
  }

  const cardTone = client?.status === "called"
    ? "border-emerald-300 bg-emerald-50 text-emerald-950"
    : client?.status === "no_show"
      ? "border-rose-300 bg-rose-50 text-rose-950"
      : "border-lime-200 bg-white text-stone-950";

  return (
    <main className="min-h-screen bg-stone-50 px-5 py-6 text-stone-950 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between">
          <Link href="/" className="text-lg font-extrabold tracking-tight">queue<span className="font-medium text-stone-500">zero</span></Link>
          <Link href="/admin" className="text-sm font-medium text-stone-500 transition hover:text-stone-950">Panel Anfitrión →</Link>
        </header>

        <section className="mt-12 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:mt-16 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-stone-500">Turnos en vivo</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Espera donde quieras.</h1>
          <p className="mt-3 text-sm text-stone-600 sm:text-base">Toma tu turno y te avisaremos cuando sea tu momento.</p>

          <div className="mt-8 rounded-2xl bg-stone-950 p-6 text-white sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-stone-400">Atendiendo ahora</p>
            <p className="mt-3 text-5xl font-bold tracking-tight sm:text-6xl">{current?.code ?? "Ninguno"}</p>
            {current && <p className="mt-2 text-sm text-stone-300">{current.customer_name}</p>}
          </div>

          {client ? (
            <div className={`mt-5 rounded-2xl border p-6 transition-colors sm:p-8 ${cardTone}`} aria-live="polite">
              <p className="text-xs font-bold uppercase tracking-[.16em] opacity-70">Tu ticket</p>
              <p className="mt-2 text-4xl font-bold tracking-tight">{client.code}</p>
              <p className="mt-2 text-sm font-semibold">
                {client.status === "called" ? "¡Es tu turno! Pasa ahora" : client.status === "no_show" ? "Tu turno pasó porque no te presentaste. Genera un nuevo ticket" : client.status === "completed" ? "Tu turno fue atendido." : `${ahead} ${ahead === 1 ? "persona" : "personas"} delante de ti`}
              </p>
              {client.status === "no_show" && <button type="button" onClick={() => { setClient(null); setNotice(""); }} className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-800">Generar un nuevo ticket</button>}
            </div>
          ) : (
            <form onSubmit={getTicket} className="mt-7 grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="sr-only" htmlFor="customer-name">Tu nombre</label>
              <input id="customer-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Tu nombre" maxLength={100} required className="h-12 rounded-xl border border-stone-300 bg-white px-4 text-sm outline-none transition placeholder:text-stone-400 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10" />
              <button type="submit" disabled={busy || loading} className="h-12 rounded-xl bg-lime-300 px-6 text-sm font-bold text-stone-950 transition hover:bg-lime-200 disabled:cursor-wait disabled:opacity-60">{busy ? "Preparando…" : "Obtener mi turno"}</button>
            </form>
          )}
          {loading && <p className="mt-4 text-xs text-stone-500">Conectando con la fila…</p>}
          {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
          {notice && !client && <p role="status" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{notice}</p>}
          {!client && <p className="mt-4 text-xs leading-5 text-stone-500">Tu ticket se guarda en este dispositivo para que puedas consultar tu posición.</p>}
        </section>
        <footer className="mt-7 text-center text-xs text-stone-400">QueueZero · Menos fila. Más vida.</footer>
      </div>
    </main>
  );
}
