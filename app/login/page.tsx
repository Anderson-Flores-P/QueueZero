import Link from "next/link";

export default function LoginPage() {
  return <main className="placeholder-page"><Link className="brand" href="/"><span className="brand-mark"><i /><i /><i /></span><span>queue<span className="brand-light">zero</span></span></Link><div className="placeholder-card"><span className="eyebrow eyebrow-muted">QUEUEZERO PARA EQUIPOS</span><h1>Tu fila empieza<br /><span>aquí.</span></h1><p>El acceso para anfitriones y negocios estará disponible pronto.</p><Link className="button button-dark" href="/">Volver al inicio <span>↗</span></Link></div></main>;
}
