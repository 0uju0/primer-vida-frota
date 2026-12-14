import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { supabase, configurado, veioDeLinkDeSenha } from './lib/supabase'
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

const GESTOR = ['Painel', 'Frota', 'Checklist', 'Itens do checklist', 'Histórico', 'Inventário', 'Manutenção', 'Abastecimento', 'Rotas', 'Alertas', 'Relatório', 'Usuários']
const MOTORISTA = ['Checklist', 'Avaria', 'Abastecimento', 'Meu histórico']
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')

function Shell() {
  const { sessao, perfil, carregando } = useAuth()
  const [pedirSenha, setPedirSenha] = useState(veioDeLinkDeSenha)
  useEffect(() => { const f = () => { sincronizar() }; window.addEventListener('online', f); f(); return () => window.removeEventListener('online', f) }, [])
  if (!configurado) return <div className="box">Configure o arquivo .env com os dados do Supabase (veja .env.example).</div>
  if (carregando) return <p>Carregando…</p>
  if (!sessao) return <Login />
  if (pedirSenha) return <DefinirSenha aoConcluir={() => { setPedirSenha(false); location.hash = '' }} />
  if (!perfil) return <div className="box">Seu usuário ainda não tem perfil. Peça ao gestor para cadastrar.</div>
  const abas = perfil.perfil === 'gestor' ? GESTOR : MOTORISTA
  return (
    <>
      <header>
        <h1>Primer Vida · Gestão de Frota</h1>
        <nav>{abas.map(a => <NavLink key={a} to={'/' + slug(a)}>{a}</NavLink>)}</nav>
        <span>{perfil.nome} <button onClick={() => supabase.auth.signOut()}>Sair</button></span>
      </header>
      <main>
        <Routes>
          <Route path="/checklist" element={<Checklist />} />
          <Route path="/avaria" element={<Avaria />} />
          <Route path="/abastecimento" element={<Abastecimento />} />
          <Route path="/meu-historico" element={<Historico />} />
          {perfil.perfil === 'gestor' && <>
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
          <Route path="*" element={<Navigate to={'/' + slug(abas[0])} />} />
        </Routes>
      </main>
    </>
  )
}

export default function App() {
  return <AuthProvider><HashRouter><Shell /></HashRouter></AuthProvider>
}
