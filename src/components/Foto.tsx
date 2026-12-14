import { useEffect, useState } from 'react'
import { urlFoto } from '../lib/dados'
export default function Foto({ caminho }: { caminho: string | null }) {
  const [url, setUrl] = useState('')
  useEffect(() => { if (caminho) urlFoto(caminho).then(setUrl) }, [caminho])
  if (!caminho) return <>—</>
  return url ? <a href={url} target="_blank" rel="noreferrer"><img className="thumb" src={url} alt="foto" /></a> : <>…</>
}
