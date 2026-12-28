import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { supabase, configurado, veioDeLinkDeSenha } from './lib/supabase'
import { marca } from './marca'
import DefinirSenha from './pages/DefinirSenha'
import { sincronizar } from './lib/fila'
import Login from './pages/Login'
import Checklist from './pages/Checklist'
import Frota from './pages/Frota'
import Inventario from './pages/Inventario'
import Manutencao from './pages/Manutencao'
import Painel from './pages/Painel'
import Avaria from './pages/Avaria'
import Historico from './pages/Historico'
import Abastecimento from './pages/Abastecimento'
import Rotas from './pages/Rotas'
import Alertas from './pages/Alertas'
import Relatorio from './pages/Relatorio'
import Usuarios from './pages/Usuarios'
import ItensChecklist from './pages/ItensChecklist'
import Motoristas from './pages/Motoristas'

type Sub = [string, string]
type Item = { n: string; to?: string; sub?: Sub[]; contador?: boolean }
// Menu do gestor: 7 entradas; as telas parecidas ficam em abas dentro de cada uma.
const GESTOR: Item[] = [
  { n: 'Início', to: '/painel' },
  { n: 'Checklist', sub: [['Conferência', '/checklist'], ['Histórico', '/historico']] },
  { n: 'Alertas', to: '/alertas', contador: true },
  { n: 'Frota e materiais', sub: [['Viaturas', '/frota'], ['Inventário', '/inventario'], ['Manutenção', '/manutencao'], ['Motoristas', '/motoristas']] },
  { n: 'Custos e rotas', sub: [['Abastecimento', '/abastecimento'], ['Rotas', '/rotas']] },
  { n: 'Relatório', to: '/relatorio' },
  { n: 'Ajustes', sub: [['Usuários', '/usuarios'], ['Itens do checklist', '/itens-do-checklist']] },
]
const MOTORISTA: Item[] = [
  { n: 'Checklist', to: '/checklist' }, { n: 'Avaria', to: '/avaria' }, { n: 'Abastecimento', to: '/abastecimento' }, { n: 'Meu histórico', to: '/meu-historico' },
]
const TITULOS: Record<string, string> = { '/painel': 'Início', '/alertas': 'Alertas', '/relatorio': 'Relatório mensal', '/avaria': 'Registrar avaria', '/abastecimento': 'Abastecimento', '/meu-historico': 'Meu histórico', '/checklist': 'Checklist do turno' }

function Shell() {
  const { sessao, perfil, carregando } = useAuth()
  const { pathname } = useLocation()
  const [pedirSenha, setPedirSenha] = useState(veioDeLinkDeSenha)
  const [criticos, setCriticos] = useState(0)
  const gestor = perfil?.perfil === 'gestor'
  const fora = !configurado || carregando || !sessao || pedirSenha || !perfil
  useEffect(() => { const f = () => { sincronizar() }; window.addEventListener('online', f); f(); return () => window.removeEventListener('online', f) }, [])
  useEffect(() => { document.body.classList.toggle('fora', !!(!sessao || pedirSenha)) }, [sessao, pedirSenha])
  useEffect(() => {
    if (!gestor) return
    supabase.from('v_alertas').select('origem', { count: 'exact', head: true }).eq('nivel', 3).then(r => setCriticos(r.count ?? 0))
  }, [gestor, pathname])
  if (!configurado) return <div className="box">Configure o arquivo .env com os dados do Supabase (veja .env.example).</div>
  if (carregando) return <p style={{ padding: 20 }}>Carregando…</p>
  if (!sessao) return <Login />
  if (pedirSenha) return <DefinirSenha aoConcluir={() => { setPedirSenha(false); location.hash = '' }} />
  if (fora) return <div className="box" style={{ margin: 20 }}>Seu usuário ainda não tem perfil. Peça ao gestor para cadastrar.</div>

  const itens = gestor ? GESTOR : MOTORISTA
  const grupo = itens.find(i => i.sub?.some(([, to]) => to === pathname))
  const titulo = grupo?.n ?? TITULOS[pathname] ?? ''
  return (
    <div className="app">
      <aside>
        <div className="marca"><img alt={marca.nome} src={marca.logoClara} /><small>{marca.produto}</small></div>
        <nav aria-label="Menu principal">{itens.map(i => {
          const destino = i.to ?? i.sub![0][1], ativo = i.to ? pathname === i.to : i === grupo
          return <NavLink key={i.n} to={destino} className={ativo ? 'ativo' : ''}>{i.n}{i.contador && criticos > 0 && <span className="cont" aria-label={`${criticos} críticos`}>{criticos}</span>}</NavLink>
        })}</nav>
        <div className="rodape"><span className={'net' + (navigator.onLine ? '' : ' off')}>{navigator.onLine ? 'online' : 'sem internet'}</span>
          <span className="user">{perfil!.nome}<br /><button onClick={() => supabase.auth.signOut()}>Sair</button></span></div>
      </aside>
      <div className="conteudo">
        <div className="topo"><h1>{titulo}</h1></div>
        <main>
          {grupo?.sub && <div className="sub">{grupo.sub.map(([nome, to]) => <NavLink key={to} to={to} className={pathname === to ? 'active' : ''}>{nome}</NavLink>)}</div>}
          <Routes>
            <Route path="/motoristas" element={<Motoristas />} />
            <Route path="/checklist" element={<Checklist />} />
            <Route path="/avaria" element={<Avaria />} />
            <Route path="/abastecimento" element={<Abastecimento />} />
            <Route path="/meu-historico" element={<Historico />} />
            {gestor && <>
              <Route path="/painel" element={<Painel />} />
              <Route path="/frota" element={<Frota />} />
              <Route path="/historico" element={<Historico gestor />} />
              <Route path="/inventario" element={<Inventario />} />
              <Route path="/manutencao" element={<Manutencao />} />
              <Route path="/rotas" element={<Rotas />} />
              <Route path="/alertas" element={<Alertas />} />
              <Route path="/relatorio" element={<Relatorio />} />
              <Route path="/usuarios" element={<Usuarios />} />
              <Route path="/itens-do-checklist" element={<ItensChecklist />} />
            </>}
            <Route path="*" element={<Navigate to={itens[0].to ?? itens[0].sub![0][1]} />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return <AuthProvider><HashRouter><Shell /></HashRouter></AuthProvider>
}
