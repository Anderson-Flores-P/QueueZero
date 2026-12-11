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

export default function AdminPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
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
    if (queryError) setError("No pudimos leer los tickets. Revisa la conexión y las políticas de la tabla.");
    else {
      setTickets((data ?? []) as Ticket[]);
      setError("");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const supabase = createClient();
    if (!supabase) return;
    const channel = supabase
      .channel("host-ticket-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, () => { void refresh(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [refresh]);

  const current = tickets.find((ticket) => ticket.status === "called") ?? null;
  const waiting = tickets.filter((ticket) => ticket.status === "waiting");

  async function createTicket(customerName: string) {
    const supabase = createClient();
    if (!supabase) throw new Error("Falta configurar la conexión con Supabase.");
    const { count, error: countError } = await supabase.from("tickets").select("*", { count: "exact", head: true });
    if (countError) throw countError;
    const code = `T-${String((count ?? 0) + 1).padStart(2, "0")}`;
    const { error: insertError } = await supabase.from("tickets").insert({ code, customer_name: customerName, status: "waiting" });
    if (insertError) throw insertError;
    await refresh();
  }

  async function addManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const customerName = name.trim();
    if (!customerName) return;
    setBusy(true);
    setError("");
    try {
      await createTicket(customerName);
      setName("");
    } catch {
      setError("No se pudo agregar el ticket. Comprueba los permisos de escritura de Supabase.");
    }
    setBusy(false);
  }

  async function callNext() {
    const supabase = createClient();
    if (!supabase) throw new Error("Falta configurar la conexión con Supabase.");
    const { data: next, error: queryError } = await supabase
      .from("tickets")
      .select("id")
      .eq("status", "waiting")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (queryError) throw queryError;
    if (!next) return;
    const { error: updateError } = await supabase.from("tickets").update({ status: "called" }).eq("id", next.id);
    if (updateError) throw updateError;
    await refresh();
  }

  async function finishCurrent(status: "completed" | "no_show") {
    if (!current) return;
    const supabase = createClient();
    if (!supabase) {
      setError("Falta configurar la conexión con Supabase.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.from("tickets").update({ status }).eq("id", current.id);
    if (updateError) {
      setError("No se pudo actualizar el ticket actual.");
      setBusy(false);
      return;
    }
    try {
      await callNext();
    } catch {
      setError("El ticket se cerró, pero no pudimos llamar al siguiente.");
      await refresh();
    }
    setBusy(false);
  }

  return (
    <main className="min-h-screen bg-stone-100 px-5 py-6 text-stone-950 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[.18em] text-stone-500">QueueZero</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Panel Anfitrión</h1></div>
          <Link href="/" className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold transition hover:border-stone-500">Vista cliente →</Link>
        </header>

        <form onSubmit={addManual} className="mt-7 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:mt-9 sm:flex sm:items-center sm:gap-4 sm:p-5">
          <div className="mb-3 sm:mb-0 sm:min-w-48"><p className="text-sm font-bold">Agregar turno manual</p><p className="mt-1 text-xs text-stone-500">Para clientes en mostrador</p></div>
          <label htmlFor="manual-name" className="sr-only">Nombre del cliente</label>
          <input id="manual-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Nombre del cliente" maxLength={100} required className="h-11 w-full rounded-lg border border-stone-300 px-3 text-sm outline-none focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10 sm:flex-1" />
          <button disabled={busy} type="submit" className="mt-3 h-11 w-full rounded-lg bg-stone-950 px-5 text-sm font-bold text-white transition hover:bg-stone-800 disabled:opacity-60 sm:mt-0 sm:w-auto">Agregar turno</button>
        </form>

        <section className="mt-6 rounded-2xl bg-stone-950 p-6 text-white shadow-lg sm:mt-8 sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-xs font-bold uppercase tracking-[.18em] text-stone-400">En atención</p><p className="mt-3 text-5xl font-extrabold tracking-tight sm:text-7xl">{current?.code ?? "—"}</p>{current && <p className="mt-2 text-base text-stone-300">{current.customer_name}</p>}</div>
            <div className="rounded-xl bg-white/10 px-4 py-3 text-sm"><span className="font-bold">{waiting.length}</span><span className="ml-2 text-stone-300">en espera</span></div>
          </div>
          {current ? (
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <button disabled={busy} onClick={() => void finishCurrent("completed")} className="min-h-14 rounded-xl bg-emerald-400 px-5 py-4 text-base font-extrabold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-60">✓ Asistió</button>
              <button disabled={busy} onClick={() => void finishCurrent("no_show")} className="min-h-14 rounded-xl bg-rose-500 px-5 py-4 text-base font-extrabold text-white transition hover:bg-rose-400 disabled:opacity-60">× No se presentó</button>
            </div>
          ) : (
            <button disabled={busy || waiting.length === 0} onClick={() => { setBusy(true); setError(""); void callNext().catch(() => setError("No se pudo llamar al siguiente ticket.")).finally(() => setBusy(false)); }} className="mt-7 min-h-14 w-full rounded-xl bg-lime-300 px-5 py-4 text-base font-extrabold text-stone-950 transition hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-40">Llamar siguiente</button>
          )}
        </section>

        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-100 px-4 py-3 text-sm font-medium text-rose-900">{error}</p>}

        <section className="mt-8">
          <div className="mb-3 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-stone-500">En vivo</p><h2 className="mt-1 text-xl font-bold">Próximos turnos</h2></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">{waiting.length} esperando</span></div>
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
            {loading ? <p className="p-6 text-sm text-stone-500">Cargando tickets…</p> : waiting.length === 0 ? <p className="p-6 text-sm text-stone-500">No hay tickets en espera.</p> : waiting.map((ticket, index) => (
              <article key={ticket.id} className="flex items-center gap-4 border-b border-stone-100 px-5 py-4 last:border-b-0 sm:px-6">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lime-100 text-sm font-extrabold text-stone-900">{index + 1}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{ticket.customer_name}</p><p className="mt-1 text-xs text-stone-500">En espera · {new Date(ticket.created_at).toLocaleTimeString("es-SV", { hour: "2-digit", minute: "2-digit" })}</p></div>
                <span className="text-sm font-extrabold tracking-wide">{ticket.code}</span>
              </article>
            ))}
          </div>
        </section>
        <footer className="mt-7 text-center text-xs text-stone-400">Los cambios se sincronizan en tiempo real.</footer>
      </div>
    </main>
  );
}
