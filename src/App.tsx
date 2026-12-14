import { useEffect } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { supabase, configurado } from './lib/supabase'
import { sincronizar } from './lib/fila'
import Login from './pages/Login'
import Checklist from './pages/Checklist'
import EmBreve from './pages/EmBreve'
import Frota from './pages/Frota'
import Inventario from './pages/Inventario'
import Manutencao from './pages/Manutencao'
import Painel from './pages/Painel'

const GESTOR = ['Painel', 'Frota', 'Checklist', 'Inventário', 'Manutenção', 'Abastecimento', 'Rotas', 'Alertas', 'Relatório']
const MOTORISTA = ['Checklist', 'Avaria', 'Meu histórico']
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')

function Shell() {
  const { sessao, perfil, carregando } = useAuth()
  useEffect(() => { const f = () => { sincronizar() }; window.addEventListener('online', f); f(); return () => window.removeEventListener('online', f) }, [])
  if (!configurado) return <div className="box">Configure o arquivo .env com os dados do Supabase (veja .env.example).</div>
  if (carregando) return <p>Carregando…</p>
  if (!sessao) return <Login />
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
          {perfil.perfil === 'gestor' && <>
            <Route path="/painel" element={<Painel />} />
            <Route path="/frota" element={<Frota />} />
            <Route path="/inventario" element={<Inventario />} />
            <Route path="/manutencao" element={<Manutencao />} />
          </>}
          {abas.filter(a => !['Checklist', 'Painel', 'Frota', 'Inventário', 'Manutenção'].includes(a)).map(a => <Route key={a} path={'/' + slug(a)} element={<EmBreve titulo={a} />} />)}
          <Route path="*" element={<Navigate to={'/' + slug(abas[0])} />} />
        </Routes>
      </main>
    </>
  )
}

export default function App() {
  return <AuthProvider><BrowserRouter><Shell /></BrowserRouter></AuthProvider>
}
