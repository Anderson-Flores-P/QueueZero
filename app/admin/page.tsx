"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Queue = { id: string; business_name: string; slug: string; is_open: boolean };
type Ticket = { id: string; ticket_code: string; customer_name: string; status: "waiting" | "called" | "completed" | "no_show"; created_at: string };

export default function AdminPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [queue, setQueue] = useState<Queue | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [businessName, setBusinessName] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingStatus, setPendingStatus] = useState<"completed" | "no_show" | null>(null);

  const refresh = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) { setError("Falta configurar la conexión con Supabase."); setLoading(false); return; }
    const { data: authData } = await supabase.auth.getUser();
    const user = authData.user;
    setUserId(user?.id ?? null);
    if (!user) { setQueue(null); setTickets([]); setLoading(false); return; }
    const { data: queueData, error: queueError } = await supabase.from("queues").select("id, business_name, slug, is_open").eq("owner_id", user.id).maybeSingle();
    if (queueError) { setError(queueError.message); setLoading(false); return; }
    const ownQueue = queueData as Queue | null;
    setQueue(ownQueue);
    if (ownQueue) {
      const { data, error: ticketError } = await supabase.from("tickets").select("id, ticket_code, customer_name, status, created_at").eq("queue_id", ownQueue.id).order("created_at");
      if (ticketError) setError(ticketError.message);
      else { setTickets((data ?? []) as Ticket[]); setError(""); }
    } else setTickets([]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const supabase = createClient();
    if (!supabase) return;
    const channel = supabase.channel("host-ticket-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, () => { void refresh(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "queues" }, () => { void refresh(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [refresh]);

  const current = tickets.find((ticket) => ticket.status === "called") ?? null;
  const waiting = tickets.filter((ticket) => ticket.status === "waiting");

  async function createQueue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = createClient();
    if (!supabase || !userId) { setError("Inicia sesión como anfitrión para configurar tu fila."); return; }
    const cleanName = businessName.trim();
    const base = cleanName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
    setBusy(true); setError("");
    const { error: insertError } = await supabase.from("queues").insert({ owner_id: userId, business_name: cleanName, slug: `${base || "mi-negocio"}-${userId.slice(0, 6)}` }).select().single();
    if (insertError) setError(insertError.message);
    else { setBusinessName(""); await refresh(); }
    setBusy(false);
  }

  async function addManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!queue || !customerName.trim()) return;
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true); setError("");
    const { error: rpcError } = await supabase.rpc("create_atomic_ticket", { p_queue_id: queue.id, p_customer_name: customerName.trim() });
    if (rpcError) setError(rpcError.message);
    else { setCustomerName(""); await refresh(); }
    setBusy(false);
  }

  async function callNext() {
    if (!queue) return;
    const supabase = createClient();
    if (!supabase) throw new Error("Supabase no está configurado.");
    const { data: next, error: queryError } = await supabase.from("tickets").select("id").eq("queue_id", queue.id).eq("status", "waiting").order("created_at").limit(1).maybeSingle();
    if (queryError) throw queryError;
    if (!next) return;
    const { error: updateError } = await supabase.from("tickets").update({ status: "called", called_at: new Date().toISOString() }).eq("id", next.id);
    if (updateError) throw updateError;
    await refresh();
  }

  async function finishCurrent(status: "completed" | "no_show") {
    if (!current || !queue) return;
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true); setError("");
    const { error: updateError } = await supabase.from("tickets").update({ status, completed_at: status === "completed" ? new Date().toISOString() : null }).eq("id", current.id);
    if (updateError) { setError(updateError.message); setBusy(false); return; }
    try { await callNext(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "No pudimos llamar al siguiente ticket."); await refresh(); }
    setBusy(false);
  }

  return <main className="min-h-screen bg-stone-100 px-5 py-6 text-stone-950 sm:px-8 sm:py-10"><div className="mx-auto max-w-5xl">
    <header className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-stone-500">QueueZero</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Panel Anfitrión</h1></div><div className="flex items-center gap-3"><Link href="/" className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold hover:border-stone-500">Vista cliente →</Link>{userId && <button type="button" onClick={async () => { await createClient()?.auth.signOut(); router.replace("/login"); }} className="text-sm text-stone-500 hover:text-stone-950">Salir</button>}</div></header>

    {!loading && !userId && <section className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6"><h2 className="font-bold">Inicia sesión para gestionar tu fila</h2><p className="mt-2 text-sm text-amber-900">La fila y sus tickets pertenecen a una cuenta anfitriona.</p><Link href="/login" className="mt-4 inline-block rounded-lg bg-stone-950 px-5 py-3 text-sm font-bold text-white">Entrar como anfitrión →</Link></section>}

    {!loading && userId && !queue && <form onSubmit={createQueue} className="mt-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:flex sm:items-end sm:gap-4"><div className="flex-1"><h2 className="text-lg font-bold">Configura tu fila</h2><p className="mb-4 mt-1 text-sm text-stone-500">Solo necesitas el nombre de tu negocio para empezar.</p><label htmlFor="business-name" className="mb-2 block text-sm font-semibold">Nombre del negocio</label><input id="business-name" value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={100} required placeholder="Ej. Café Central" className="h-12 w-full rounded-lg border border-stone-300 px-3 text-sm outline-none focus:border-stone-900"/></div><button disabled={busy} className="mt-4 h-12 w-full rounded-lg bg-stone-950 px-6 text-sm font-bold text-white hover:bg-stone-800 disabled:opacity-60 sm:mt-0 sm:w-auto">Crear fila</button></form>}

    {queue && <><div className="mt-7 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-stone-500">Tu fila</p><h2 className="mt-1 text-2xl font-bold">{queue.business_name}</h2></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">/{queue.slug}</span></div>
      <form onSubmit={addManual} className="mt-5 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:flex sm:items-center sm:gap-4 sm:p-5"><div className="mb-3 sm:mb-0 sm:min-w-48"><p className="text-sm font-bold">Agregar turno manual</p><p className="mt-1 text-xs text-stone-500">Para clientes en mostrador</p></div><label htmlFor="manual-name" className="sr-only">Nombre del cliente</label><input id="manual-name" value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Nombre del cliente" maxLength={100} required className="h-11 w-full rounded-lg border border-stone-300 px-3 text-sm outline-none focus:border-stone-900 sm:flex-1"/><button disabled={busy} type="submit" className="mt-3 h-11 w-full rounded-lg bg-stone-950 px-5 text-sm font-bold text-white hover:bg-stone-800 disabled:opacity-60 sm:mt-0 sm:w-auto">Agregar turno</button></form>
      <section className="mt-6 rounded-2xl bg-stone-950 p-6 text-white shadow-lg sm:mt-8 sm:p-9"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-stone-400">En atención</p><div className="mt-3 inline-flex rounded-2xl border border-lime-300/30 bg-lime-300/10 px-5 py-2"><p className="text-5xl font-extrabold tracking-tight text-lime-200 sm:text-7xl">{current?.ticket_code ?? "—"}</p></div>{current && <p className="mt-3 text-base text-stone-300">{current.customer_name}</p>}</div><div className="rounded-xl bg-white/10 px-4 py-3 text-sm"><span className="font-bold">{waiting.length}</span><span className="ml-2 text-stone-300">en espera</span></div></div>{current ? <div className="mt-7 grid gap-3 sm:grid-cols-2"><button disabled={busy} onClick={() => setPendingStatus("completed")} className="min-h-14 rounded-xl bg-emerald-400 px-5 py-4 text-base font-extrabold text-emerald-950 hover:bg-emerald-300 disabled:opacity-60">✓ Asistió</button><button disabled={busy} onClick={() => setPendingStatus("no_show")} className="min-h-14 rounded-xl bg-rose-500 px-5 py-4 text-base font-extrabold text-white hover:bg-rose-400 disabled:opacity-60">× No se presentó</button></div> : <button disabled={busy || waiting.length === 0} onClick={() => { setBusy(true); setError(""); void callNext().catch((cause) => setError(cause instanceof Error ? cause.message : "No se pudo llamar al siguiente ticket.")).finally(() => setBusy(false)); }} className="mt-7 min-h-14 w-full rounded-xl bg-lime-300 px-5 py-4 text-base font-extrabold text-stone-950 hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-40">Llamar siguiente</button>}</section>
      <section className="mt-8"><div className="mb-3 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-stone-500">En vivo</p><h2 className="mt-1 text-xl font-bold">Próximos turnos</h2></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">{waiting.length} esperando</span></div><div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">{loading ? <p className="p-6 text-sm text-stone-500">Cargando tickets…</p> : waiting.length === 0 ? <p className="p-6 text-sm text-stone-500">No hay tickets en espera.</p> : waiting.map((ticket, index) => <article key={ticket.id} className="flex items-center gap-4 border-b border-stone-100 px-5 py-4 last:border-b-0 sm:px-6"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lime-100 text-sm font-extrabold">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{ticket.customer_name}</p><p className="mt-1 text-xs text-stone-500">En espera · {new Date(ticket.created_at).toLocaleTimeString("es-SV", { hour: "2-digit", minute: "2-digit" })}</p></div><span className="text-sm font-extrabold tracking-wide">{ticket.ticket_code}</span></article>)}</div></section>
    </>}
    {loading && <p className="mt-8 text-sm text-stone-500">Conectando con la fila…</p>}{error && <p role="alert" className="mt-4 rounded-xl bg-rose-100 px-4 py-3 text-sm font-medium text-rose-900">{error}</p>}<footer className="mt-7 text-center text-xs text-stone-400">Los cambios se sincronizan en tiempo real.</footer>
    {pendingStatus && current && <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 px-5 py-8 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setPendingStatus(null); }}><section role="dialog" aria-modal="true" aria-labelledby="ticket-confirm-title" className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl sm:p-8"><div className={`grid h-14 w-14 place-items-center rounded-2xl text-2xl font-black ${pendingStatus === "completed" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>{pendingStatus === "completed" ? "✓" : "×"}</div><p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-stone-500">Confirmar ticket</p><h2 id="ticket-confirm-title" className="mt-2 text-2xl font-extrabold tracking-tight">{pendingStatus === "completed" ? "¿Sí pasó?" : "¿No se presentó?"}</h2><div className="my-5 rounded-2xl bg-stone-950 px-5 py-4 text-center text-white"><p className="text-4xl font-black tracking-wide text-lime-200">{current.ticket_code}</p><p className="mt-1 text-sm text-stone-300">{current.customer_name}</p></div><p className="text-sm leading-6 text-stone-600">{pendingStatus === "completed" ? "Marcaremos el turno como atendido y llamaremos al siguiente." : "Marcaremos el turno como ausente y llamaremos al siguiente."}</p><div className="mt-6 grid grid-cols-2 gap-3"><button type="button" disabled={busy} onClick={() => setPendingStatus(null)} className="rounded-xl border border-stone-300 px-4 py-3 text-sm font-bold text-stone-700 hover:bg-stone-50">Volver</button><button type="button" disabled={busy} onClick={() => { const action = pendingStatus; setPendingStatus(null); if (action) void finishCurrent(action); }} className={`rounded-xl px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60 ${pendingStatus === "completed" ? "bg-emerald-700 hover:bg-emerald-800" : "bg-rose-700 hover:bg-rose-800"}`}>{busy ? "Guardando…" : "Confirmar"}</button></div></section></div>}
  </div></main>;
}
