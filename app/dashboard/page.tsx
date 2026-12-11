import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "./sign-out-button";

export default async function DashboardPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login?setup=required");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: queue } = await supabase.from("queues").select("business_name, slug, is_open").eq("owner_id", user.id).maybeSingle();

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link className="brand" href="/" aria-label="QueueZero, inicio"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>queue<span className="brand-light">zero</span></span></Link>
        <div className="dashboard-user"><span>{user.email}</span><SignOutButton /></div>
      </header>
      <section className="dashboard-content">
        <span className="eyebrow"><span className="pulse-dot" /> ESPACIO DEL ANFITRIÓN</span>
        <h1>{queue ? <>Hola,<br /><span>{queue.business_name}.</span></> : <>Tu negocio<br /><span>empieza aquí.</span></>}</h1>
        {queue ? (
          <div className="dashboard-queue-card">
            <div><span className="card-kicker">TU FILA</span><h2>{queue.business_name}</h2><p>/{queue.slug}</p></div>
            <span className={queue.is_open ? "business-status" : "business-status closed"}><i />{queue.is_open ? "Abierta" : "Cerrada"}</span>
          </div>
        ) : (
          <div className="dashboard-empty"><span className="dashboard-empty-icon">＋</span><div><strong>Aún no tienes una fila configurada</strong><p>Tu cuenta está lista. La configuración del negocio estará disponible en el siguiente paso.</p></div></div>
        )}
        <Link className="button button-dark dashboard-back" href="/">Volver al sitio <span aria-hidden="true">↗</span></Link>
      </section>
      <footer className="auth-footer dashboard-footer"><span>© 2026 QueueZero</span><span>QUEUEZERO PARA EQUIPOS <i>✳</i></span></footer>
    </main>
  );
}
