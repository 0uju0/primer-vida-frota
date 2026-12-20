import type { ReactNode } from 'react'
import { marca } from '../marca'

// Tela de entrada: painel da marca de um lado, formulário do outro.
export default function Entrada({ children }: { children: ReactNode }) {
  return (
    <div className="entrada">
      <section className="hero">
        <svg viewBox="0 0 400 400" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => <ellipse key={i} cx="200" cy="95" rx="22" ry="70" fill={i % 2 ? 'var(--lima)' : 'var(--ciano)'} opacity={i % 2 ? .9 : .55} transform={`rotate(${i * 30} 200 200) translate(0 -5)`} />)}
          <circle cx="200" cy="200" r="16" fill="var(--c)" />
        </svg>
        <img alt={marca.nome} src={marca.logoClara} />
        <h2>{marca.lema}</h2>
        <p>{marca.apresentacao}</p>
        <ul>{marca.topicos.map(t => <li key={t}>{t}</li>)}</ul>
      </section>
      <section className="lado">{children}</section>
    </div>
  )
}
