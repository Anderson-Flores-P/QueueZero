import Link from "next/link";

export default async function QueuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <main className="placeholder-page"><Link className="brand" href="/"><span className="brand-mark"><i /><i /><i /></span><span>queue<span className="brand-light">zero</span></span></Link><div className="placeholder-card"><span className="eyebrow eyebrow-muted">TURNO VIRTUAL</span><h1>Tu próximo turno<br /><span>está cerca.</span></h1><p>La fila de <strong>{slug.replaceAll("-", " ")}</strong> estará disponible pronto.</p><Link className="button button-dark" href="/">Explorar otros lugares <span>↗</span></Link></div></main>;
}
