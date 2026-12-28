import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { buscarEventos, CATEGORIAS, type Evento } from '../lib/calendario'
import { fmtData, hoje, iso, somaDias } from '../lib/util'

export default function ProximosDias() {
  const [ev, setEv] = useState<Evento[] | null>(null)
  useEffect(() => { buscarEventos(iso(hoje()), iso(somaDias(hoje(), 7))).then(r => setEv(r.eventos.filter(e => !e.feita))) }, [])
  if (!ev) return null
  return (
    <div className="box"><b>Próximos 7 dias</b>
      {ev.length ? <ul className="agenda">{ev.slice(0, 5).map(e => <li key={e.chave} className={'cat-' + e.tipo}><span className="quando">{fmtData(e.data).slice(0, 5)}{e.hora && ` ${e.hora}`}</span><span>{e.prefixo && <b>{e.prefixo} </b>}{e.titulo}<small>{CATEGORIAS[e.tipo] ?? 'Outro'}</small></span></li>)}</ul>
        : <p className="nota">Nenhum compromisso ou vencimento até {fmtData(iso(somaDias(hoje(), 7)))}.</p>}
      <Link to="/calendario">{ev.length > 5 ? `Ver os ${ev.length} no calendário` : 'Abrir o calendário'}</Link></div>)
}
