import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useMeuTurno, useViaturas } from '../lib/dados'
import { pendentes } from '../lib/fila'
import type { Demanda } from '../lib/tipos'
import { fmtData, fmtNum, hoje, iso, somaDias } from '../lib/util'

export default function MeuTurno() {
  const { vs } = useViaturas(), { turno, lido, recarregar } = useMeuTurno()
  const [vid, setVid] = useState(0), [km, setKm] = useState(''), [msg, setMsg] = useState(''), [enviando, setEnviando] = useState(false)
  const [dems, setDems] = useState<Demanda[]>([])
  const [feito, setFeito] = useState({ checklist: 0, avaria: 0, abastecimento: 0 })
  const v = vs.find(x => x.id === (turno?.viatura_id ?? vid))

  const contar = useCallback(async () => {
    if (!turno) return
    const conta = async (tabela: string, dono: string, data: string) =>
      (await supabase.from(tabela).select('id', { count: 'exact', head: true }).eq(dono, turno.motorista_id).eq('viatura_id', turno.viatura_id).gte(data, turno.inicio)).count ?? 0
    const [checklist, avaria, abastecimento] = await Promise.all([conta('checklists', 'motorista_id', 'feito_em'), conta('avarias', 'motorista_id', 'criado_em'), conta('abastecimentos', 'feito_por', 'feito_em')])
    setFeito({ checklist, avaria, abastecimento })
  }, [turno])
  useEffect(() => { contar() }, [contar])
  useEffect(() => { supabase.auth.getSession().then(({ data }) => {
    if (data.session) supabase.from('demandas').select('*').eq('motorista_id', data.session.user.id).eq('status', 'aberta').lte('inicio', iso(somaDias(hoje(), 7))).order('inicio').then(r => setDems((r.data as Demanda[]) ?? []))
  }) }, [])

  async function gravar(acao: () => PromiseLike<{ error: { message: string; code?: string } | null }>, certo: string) {
    if (!navigator.onLine) return setMsg('Sem internet. O turno precisa de conexão para começar ou terminar; o checklist funciona sem ela.')
    setEnviando(true); const { error } = await acao(); setEnviando(false)
    if (error) return setMsg(error.code === '23505' ? 'Você já tem um turno aberto. Atualize a página.' : error.code === 'P0001' ? error.message : 'Não foi salvo: ' + error.message)
    setKm(''); setMsg(certo); recarregar()
  }
  function iniciar() {
    if (!v) return setMsg('Escolha a viatura.')
    if (!km) return setMsg('Informe o km do painel.')
    if (+km < v.km_atual) return setMsg(`O km informado é menor que o último registrado (${fmtNum(v.km_atual)}). Confira o painel; se estiver certo, avise o gestor.`)
    if (+km - v.km_atual > 1000 && !confirmarSalto(+km - v.km_atual)) return
    gravar(() => supabase.from('turnos').insert({ viatura_id: v.id, km_inicial: +km }), 'Turno iniciado. Agora faça o checklist.')
  }
  function terminar() {
    if (!turno) return
    if (!km) return setMsg('Informe o km do painel no fim do turno.')
    if (+km < turno.km_inicial) return setMsg(`O km final não pode ser menor que o inicial (${fmtNum(turno.km_inicial)}).`)
    if (+km - turno.km_inicial > 1000 && !confirmarSalto(+km - turno.km_inicial)) return
    gravar(() => supabase.from('turnos').update({ km_final: +km, fim: new Date().toISOString() }).eq('id', turno.id).select('id').single(), `Turno encerrado: ${fmtNum(+km - turno.km_inicial)} km rodados.`)
  }
  const confirmarSalto = (dif: number) => window.confirm(`São ${fmtNum(dif)} km a mais que o último registro. O km está certo?`)

  if (!lido) return <p className="nota">Carregando…</p>
  const combinados = dems.length > 0 && <div className="box estreita"><b>Marcado para você</b><ul className="agenda">{dems.map(d => <li key={d.id} className={'cat-' + d.tipo}><span className="quando">{fmtData(d.inicio).slice(0, 5)}{d.hora && ` ${d.hora.slice(0, 5)}`}</span><span>{d.viatura_id && <b>{vs.find(x => x.id === d.viatura_id)?.prefixo} </b>}{d.titulo}{d.descricao && <small>{d.descricao}</small>}</span></li>)}</ul></div>
  if (!turno) return (<>
    <div className="box estreita"><b>Iniciar turno</b>
      <label className="campo">Viatura<select value={vid} onChange={e => setVid(+e.target.value)}><option value={0}>Escolha…</option>{vs.filter(x => x.status === 'operando').map(x => <option key={x.id} value={x.id}>{x.prefixo}{x.placa && ` (${x.placa})`}</option>)}</select></label>
      <label className="campo">Km no painel<input type="number" inputMode="numeric" min={0} value={km} onChange={e => setKm(e.target.value)} />{v && <small>Último registro: {fmtNum(v.km_atual)}</small>}</label>
      {msg && <p role="status">{msg}</p>}
      <button className="p largo" disabled={enviando} onClick={iniciar}>Iniciar turno</button></div>{combinados}</>)
  const fila = pendentes()
  const passo = (to: string, nome: string, situacao: string, ok = false) => <li className={ok ? 'feito' : ''}><Link to={to}><b>{nome}</b><small>{situacao}</small></Link></li>
  return (
    <>
      <div className="box estreita"><b>{v?.prefixo ?? 'Viatura'} desde {new Date(turno.inicio).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</b>
        <p className="nota">Km inicial: {fmtNum(turno.km_inicial)}</p>
        <ul className="passos">
          {passo('/checklist', 'Checklist', feito.checklist ? 'Feito' : fila ? 'Guardado no aparelho, será enviado com internet' : 'Pendente: faça antes de sair', feito.checklist > 0 || fila > 0)}
          {passo('/abastecimento', 'Abastecimento', feito.abastecimento ? `${feito.abastecimento} neste turno` : 'Registre se abastecer', feito.abastecimento > 0)}
          {passo('/avaria', 'Ocorrência', feito.avaria ? `${feito.avaria} neste turno` : 'Avaria, pane ou acidente', feito.avaria > 0)}
        </ul></div>
      <div className="box estreita"><b>Encerrar turno</b>
        <label className="campo">Km no painel<input type="number" inputMode="numeric" min={0} value={km} onChange={e => setKm(e.target.value)} /></label>
        {!feito.checklist && !fila && <p className="nota">O checklist deste turno ainda não foi feito.</p>}
        {msg && <p role="status">{msg}</p>}
        <button className="p largo" disabled={enviando} onClick={terminar}>Encerrar turno</button></div>
      {combinados}
    </>)
}
