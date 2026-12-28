import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type S = { id: number; texto: string; pagina: string | null; criado_em: string; perfis: { nome: string } | null }
export default function Sugestoes() {
  const [ss, setSs] = useState<S[]>([])
  useEffect(() => { supabase.from('sugestoes').select('*, perfis(nome)').order('criado_em', { ascending: false }).then(r => setSs((r.data as S[]) ?? [])) }, [])
  return ss.length ? <table><thead><tr><th>Data</th><th>Quem</th><th>Tela</th><th>Sugestão</th></tr></thead>
    <tbody>{ss.map(s => <tr key={s.id}><td>{new Date(s.criado_em).toLocaleString('pt-BR')}</td><td>{s.perfis?.nome}</td><td>{s.pagina}</td><td>{s.texto}</td></tr>)}</tbody></table>
    : <div className="box">Nenhuma sugestão ainda. Elas chegam pelo botão "Enviar sugestão", no canto de todas as telas.</div>
}
