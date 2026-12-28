import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Sugerir({ pagina }: { pagina: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [texto, setTexto] = useState(''), [msg, setMsg] = useState('')
  async function enviar() {
    if (!texto.trim()) return setMsg('Escreva a sugestão ou o problema.')
    const { error } = await supabase.from('sugestoes').insert({ texto: texto.trim(), pagina })
    if (error) return setMsg('Não foi enviada: ' + error.message)
    setTexto(''); setMsg('Sugestão enviada.')
  }
  return (
    <>
      <button className="sugerir noprint" onClick={() => { setMsg(''); ref.current?.showModal() }}>Enviar sugestão</button>
      <dialog ref={ref} aria-label="Enviar sugestão">
        <h2>Enviar sugestão</h2>
        <label className="campo">O que faltou, confundiu ou deu errado nesta tela?<textarea rows={4} value={texto} onChange={e => setTexto(e.target.value)} /></label>
        {msg && <p role="status">{msg}</p>}
        <div className="row"><button className="p" onClick={enviar}>Enviar sugestão</button><button className="p g" onClick={() => ref.current?.close()}>Fechar</button></div>
      </dialog>
    </>)
}
