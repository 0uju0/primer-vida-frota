import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export type Ponto = { id: number; nome: string; lat: number; lng: number }
type Props = { pontos: Ponto[]; ativo?: number | null; aoEscolher?: (id: number) => void; editar?: { lat: number; lng: number } | null; aoMover?: (lat: number, lng: number) => void }
const CENTRO: L.LatLngTuple = [-20.3, -40.3] // Grande Vitória, enquanto não há parceiros no mapa
const icone = (ativo: boolean) => L.divIcon({ className: 'pino' + (ativo ? ' ativo' : ''), iconSize: [28, 28], iconAnchor: [14, 34], popupAnchor: [0, -32] })

/** Mapa de parceiros; com aoMover, vira seletor de posição (clicar no mapa ou arrastar o pino). */
export default function Mapa({ pontos, ativo, aoEscolher, editar, aoMover }: Props) {
  const div = useRef<HTMLDivElement>(null), mapa = useRef<L.Map | null>(null), camada = useRef<L.LayerGroup | null>(null)
  const cb = useRef({ aoEscolher, aoMover })
  useEffect(() => { cb.current = { aoEscolher, aoMover } })
  useEffect(() => {
    const m = L.map(div.current!).setView(CENTRO, 10)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m)
    m.on('click', e => cb.current.aoMover?.(e.latlng.lat, e.latlng.lng))
    camada.current = L.layerGroup().addTo(m); mapa.current = m
    return () => { m.remove(); mapa.current = null }
  }, [])
  const chave = pontos.map(p => `${p.id}:${p.lat}:${p.lng}`).join()
  useEffect(() => {
    if (!mapa.current || aoMover || !pontos.length) return
    mapa.current.fitBounds(L.latLngBounds(pontos.map(p => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 14 })
    // reenquadra só quando os pontos mudam, não a cada seleção
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  useEffect(() => { if (mapa.current && editar) mapa.current.setView([editar.lat, editar.lng], Math.max(mapa.current.getZoom(), 15)) }, [editar?.lat, editar?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const c = camada.current; if (!c) return
    c.clearLayers()
    if (aoMover) {
      if (editar) L.marker([editar.lat, editar.lng], { icon: icone(true), draggable: true, title: 'Arraste para ajustar' }).on('dragend', e => { const p = (e.target as L.Marker).getLatLng(); cb.current.aoMover?.(p.lat, p.lng) }).addTo(c)
      return
    }
    pontos.forEach(p => {
      const rotulo = document.createElement('b'); rotulo.textContent = p.nome
      const mk = L.marker([p.lat, p.lng], { icon: icone(p.id === ativo), title: p.nome, alt: p.nome }).bindPopup(rotulo).on('click', () => cb.current.aoEscolher?.(p.id)).addTo(c)
      if (p.id === ativo) { mk.openPopup(); mapa.current?.panTo([p.lat, p.lng]) }
    })
  }, [chave, ativo, editar?.lat, editar?.lng, !!aoMover]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={div} className="mapa" role="region" aria-label="Mapa" />
}
