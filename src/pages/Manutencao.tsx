import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { OCORRENCIAS, SERVICOS, type Avaria, type OS, type Parceiro, type Viatura } from '../lib/tipos'
import Cotacoes from '../components/Cotacoes'
import Foto from '../components/Foto'
import { diasAte, fmtData, fmtNum, fmtReais, iso, STATUS, STATUS_COR } from '../lib/util'
import { Tag } from '../components/Tag'
import FecharOS from '../components/FecharOS'
import { urlFoto } from '../lib/dados'

export default function Manutencao() {
  const [vs, setVs] = useState<Viatura[]>([]), [os, setOs] = useState<OS[]>([]), [av, setAv] = useState<Avaria[]>([])
  const [nova, setNova] = useState({ viatura_id: 0, tipo: 'preventiva', categoria: 'mecanica', descricao: '', retorno_previsto: '', parceiro_id: 0, oficina: true }), [erro, setErro] = useState('')
  const [pars, setPars] = useState<Pick<Parceiro, 'id' | 'nome'>[]>([]), [fechar, setFechar] = useState<OS | null>(null), [cotar, setCotar] = useState<OS | null>(null)
  async function carregar() {
    const [a, b, c] = await Promise.all([supabase.from('viaturas').select('*').order('prefixo'), supabase.from('ordens_servico').select('*').order('aberta_em', { ascending: false }), supabase.from('avarias').select('*, perfis(nome)').order('criado_em', { ascending: false })])
    setVs(a.data ?? []); setOs(b.data ?? []); setAv((c.data as Avaria[]) ?? [])
  }
  useEffect(() => { carregar(); supabase.from('parceiros').select('id,nome').eq('ativo', true).order('nome').then(r => setPars(r.data ?? [])) }, [])
  const pref = (id: number) => vs.find(v => v.id === id)?.prefixo ?? '?'

  async function abrir(dados: Partial<OS>, oficina: boolean) {
    const { error } = await supabase.from('ordens_servico').insert({ ...dados, km_na_os: vs.find(v => v.id === dados.viatura_id)?.km_atual ?? null })
    if (error) { setErro(error.message); return false }
    if (oficina && dados.viatura_id) await supabase.from('viaturas').update({ status: 'oficina' }).eq('id', dados.viatura_id)
    setErro(''); carregar(); return true
  }
  async function abrirNova() {
    if (!nova.viatura_id || !nova.descricao) return setErro('Escolha a viatura e descreva o serviço.')
    const { oficina, ...d } = nova
    if (await abrir({ ...d, tipo: d.tipo as OS['tipo'], retorno_previsto: d.retorno_previsto || null, parceiro_id: d.parceiro_id || null }, oficina)) setNova({ ...nova, descricao: '', retorno_previsto: '' })
  }
  async function verAnexo(caminho: string) {
    const aba = window.open('', '_blank') // abre já no clique, senão o navegador bloqueia
    const u = await urlFoto(caminho)
    if (u && aba) aba.location.href = u; else { aba?.close(); setErro('Não foi possível abrir o anexo.') }
  }
  async function avariaVirarOS(a: Avaria) {
    const prev = new Date(); prev.setDate(prev.getDate() + 3)
    const ok = await abrir({ viatura_id: a.viatura_id, tipo: 'corretiva', descricao: a.descricao, avaria_id: a.id, retorno_previsto: iso(prev) }, a.impede_uso)
    if (!ok) return
    await supabase.from('avarias').update({ status: 'virou_os' }).eq('id', a.id); carregar()
  }
  async function descartar(a: Avaria) {
    const parada = vs.find(v => v.id === a.viatura_id)?.status === 'oficina'
    if (!window.confirm('Descartar esta ocorrência sem abrir ordem de serviço?' + (parada ? ' A viatura continua em Oficina até você mudar a situação na tela Frota.' : ''))) return
    const { error } = await supabase.from('avarias').update({ status: 'descartada' }).eq('id', a.id); setErro(error?.message ?? ''); carregar()
  }
  return (
    <>
      <div className="box"><b>Nova ordem de serviço</b>
        <div className="row">
          <select value={nova.viatura_id} onChange={e => setNova({ ...nova, viatura_id: +e.target.value })}><option value={0}>Viatura…</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select>
          <select value={nova.tipo} onChange={e => setNova({ ...nova, tipo: e.target.value })}><option value="preventiva">Preventiva (planejada)</option><option value="corretiva">Corretiva (não planejada)</option></select>
          <select aria-label="Serviço" value={nova.categoria} onChange={e => setNova({ ...nova, categoria: e.target.value })}>{Object.entries(SERVICOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          <input placeholder="Descrição" value={nova.descricao} onChange={e => setNova({ ...nova, descricao: e.target.value })} style={{ flex: 1 }} />
          <label>Retorno <input type="date" value={nova.retorno_previsto} onChange={e => setNova({ ...nova, retorno_previsto: e.target.value })} /></label>
          <select aria-label="Parceiro que faz o serviço" value={nova.parceiro_id} onChange={e => setNova({ ...nova, parceiro_id: +e.target.value })}><option value={0}>Quem faz o serviço…</option>{pars.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
          <label><input type="checkbox" checked={nova.oficina} onChange={e => setNova({ ...nova, oficina: e.target.checked })} /> enviar para oficina</label>
          <button className="p" onClick={abrirNova}>Abrir OS</button>
        </div>{erro && <p className="erro">{erro}</p>}
      </div>
      {cotar && <Cotacoes key={'c' + cotar.id} os={cotar} prefixo={pref(cotar.viatura_id)} aoMudar={carregar} aoFechar={() => setCotar(null)} />}
      {fechar && <FecharOS key={fechar.id} os={fechar} viatura={vs.find(v => v.id === fechar.viatura_id)} parceiros={pars} outraAberta={os.some(o => o.id !== fechar.id && o.viatura_id === fechar.viatura_id && o.status === 'aberta')} aoTerminar={() => { setFechar(null); carregar() }} aoCancelar={() => setFechar(null)} />}
      <table>
        <thead><tr><th>OS</th><th>Viatura</th><th>Tipo</th><th>Descrição</th><th>Aberta</th><th>Retorno previsto</th><th>Custo</th><th>Situação</th></tr></thead>
        <tbody>{os.map(o => (
          <tr key={o.id}><td>{o.id}</td><td>{pref(o.viatura_id)}</td><td>{o.tipo === 'preventiva' ? 'Preventiva' : 'Corretiva'}{o.categoria && <div className="nota">{SERVICOS[o.categoria]}</div>}</td><td>{o.descricao}{o.interno && <div className="nota">Equipe própria{o.profissional && `, ${o.profissional}`}{o.valor_economizado ? `, economia de ${fmtReais(o.valor_economizado)}` : ''}</div>}{o.parceiro_id && <div className="nota">{pars.find(p => p.id === o.parceiro_id)?.nome}</div>}</td><td>{fmtData(o.aberta_em.slice(0, 10))}</td>
            <td>{fmtData(o.retorno_previsto)} {o.status === 'aberta' && (diasAte(o.retorno_previsto) ?? 0) < 0 && <Tag cor="al">atrasada</Tag>}</td>
            <td>{Number(o.custo) ? fmtReais(o.custo) : '—'}{Number(o.custo_pecas) + Number(o.custo_mao_obra) > 0 && <div className="nota">peças {fmtReais(o.custo_pecas)}, mão de obra {fmtReais(o.custo_mao_obra)}</div>}{o.anexo_path && <button className="p s g" onClick={() => verAnexo(o.anexo_path!)}>Ver nota</button>}</td><td>{o.status === 'aberta' ? <span className="row"><button className="p s g" onClick={() => setCotar(o)}>Cotações</button><button className="p s" onClick={() => setFechar(o)}>Concluir</button>{o.autorizada_em && <Tag cor="ok">autorizada</Tag>}</span> : <Tag cor={o.status === 'concluida' ? 'ok' : 'bx'}>{o.status === 'concluida' ? 'Concluída' : 'Cancelada'}</Tag>}</td></tr>))}</tbody>
      </table>
      <div className="box"><b>Ocorrências informadas pelos motoristas</b>
        {av.length ? <table><thead><tr><th>Data</th><th>Viatura</th><th>Motorista</th><th>Descrição</th><th>Foto</th><th></th></tr></thead>
          <tbody>{av.map(a => <tr key={a.id}><td>{new Date(a.criado_em).toLocaleString('pt-BR')}</td><td>{pref(a.viatura_id)}</td><td>{a.perfis?.nome ?? '—'}</td>
            <td>{a.tipo && a.tipo !== 'avaria' && <b>{OCORRENCIAS[a.tipo]}: </b>}{a.descricao}{a.local && `, em ${a.local}`} {a.paciente_a_bordo && <Tag cor="al">havia paciente a bordo</Tag>} {a.impede_uso && <Tag cor="al">impede uso</Tag>}</td><td><Foto caminho={a.foto_path} /></td><td>{a.status === 'aberta' ? <span className="row"><button className="p s" onClick={() => avariaVirarOS(a)}>Gerar OS</button><button className="p s g" onClick={() => descartar(a)}>Descartar</button></span> : a.status === 'virou_os' ? 'OS aberta' : 'Descartada'}</td></tr>)}</tbody></table>
          : <p className="nota">Nenhuma ocorrência registrada.</p>}
      </div>
      <table>
        <thead><tr><th>Viatura</th><th>Situação</th><th>Km</th><th>Revisão por km</th><th>Revisão por data</th></tr></thead>
        <tbody>{vs.map(v => { const fk = v.revisao_km != null ? v.revisao_km - v.km_atual : null, fd = diasAte(v.revisao_data); return (
          <tr key={v.id}><td>{v.prefixo}</td><td><Tag cor={STATUS_COR[v.status]}>{STATUS[v.status]}</Tag></td><td>{fmtNum(v.km_atual)}</td>
            <td>{fmtNum(v.revisao_km)} {fk != null && fk <= 1500 && <Tag cor="wn">faltam {fk} km</Tag>}</td>
            <td>{fmtData(v.revisao_data)} {fd != null && fd <= 15 && <Tag cor="wn">em {fd} dias</Tag>}</td></tr>) })}</tbody>
      </table>
    </>
  )
}
