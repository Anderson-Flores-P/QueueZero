import Link from "next/link";

export default function DashboardPage() {
  return <main className="placeholder-page"><Link className="brand" href="/"><span className="brand-mark"><i /><i /><i /></span><span>queue<span className="brand-light">zero</span></span></Link><div className="placeholder-card"><span className="eyebrow eyebrow-muted">PANEL DE CONTROL</span><h1>Un espacio<br /><span>para cada fila.</span></h1><p>El panel de gestión de tu negocio estará disponible pronto.</p><Link className="button button-dark" href="/">Volver al inicio <span>↗</span></Link></div></main>;
}
