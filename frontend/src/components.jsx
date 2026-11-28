import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, ChevronLeft, ChevronRight, CircleAlert, Coffee, QrCode, Search } from 'lucide-react'
import { date, number, units } from './api.js'

export function Brand() {
  return <a className="brand" href="/"><span><BadgeCheck size={21}/></span>Fidelosh<span className="brand-dot">.</span></a>
}
export function Button({ children, variant = 'primary', ...props }) {
  return <button className={'button ' + variant} {...props}>{children}</button>
}
export function Field({ label, ...props }) {
  return <label className="field">{label}<input {...props}/></label>
}
export function Select({ label, children, ...props }) {
  return <label className="field">{label}<select {...props}>{children}</select></label>
}
export function ErrorNote({ error }) {
  return error && <p className="error" role="alert"><CircleAlert size={17}/>{error}</p>
}
export function Loading() {
  return <div className="skeleton" role="status" aria-label="Chargement"><i/><i/><i/></div>
}
export function Empty({ children }) {
  return <div className="empty">{children}</div>
}
export function Heading({ kicker, title, children }) {
  return <div className="heading">{kicker && <p className="eyebrow">{kicker}</p>}<h1>{title}</h1>{children && <p>{children}</p>}</div>
}
export function Back({ href, children }) {
  return <a className="back" href={href}><ArrowLeft size={16}/>{children}</a>
}
export function useData(path, delay = 0, refresh = 0) {
  const [result, setResult] = useState({})
  useEffect(() => {
    if (!path) return
    let current = true
    const controller = new AbortController()
    const fetchData = async () => {
      try {
        const response = await fetch('/api' + path, { signal: controller.signal })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        if (current) setResult({ path, data })
      } catch (error) {
        if (current) setResult({ path, error: error.message })
      }
    }
    const timer = setTimeout(fetchData, delay)
    const interval = refresh ? setInterval(fetchData, refresh) : null
    return () => {
      current = false
      clearTimeout(timer)
      if (interval) clearInterval(interval)
      controller.abort()
    }
  }, [path, delay, refresh])
  return path === result.path ? result : {}
}
export function QR({ value, alt, size = 156 }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let current = true
    QRCode.toDataURL(value, { width: size * 2, margin: 3, errorCorrectionLevel: 'M' })
      .then(data => { if (current) setUrl(data) })
      .catch(() => { if (current) setUrl('') })
    return () => { current = false }
  }, [value, size])
  return url ? <img src={url} width={size} height={size} alt={alt}/> : <QrCode size={size} aria-label={alt}/>
}

export function LoyaltyCard({ card, rewards = [], showQR = false }) {
  const target = rewards.find(reward => reward.cost > card.balance) ?? rewards.at(-1)
  const percentage = target ? Math.min(100, card.balance / target.cost * 100) : 0
  const stampCells = card.kind === 'stamps' && target?.cost <= 15
  return <article className="loyalty-card" style={{ '--merchant': card.color }}>
    <div className="card-top">
      <span className="merchant-logo">{card.logo ? <img src={card.logo} alt=""/> : <Coffee size={22}/>}</span>
      <div><strong>{card.business}</strong><small>{card.program}</small></div>
      <span className="card-symbol"><BadgeCheck size={26}/></span>
    </div>
    <div className="loyalty-balance"><strong>{number.format(card.balance)}</strong> {units(card.kind)}</div>
    {target && (stampCells
      ? <div className="stamp-grid" aria-label={card.balance + ' tampons sur ' + target.cost}>{Array.from({ length: target.cost }, (_, i) => <span key={i} className={i < card.balance ? 'stamped' : ''}>{i < card.balance ? '✓' : i + 1}</span>)}</div>
      : <progress max="100" value={percentage} aria-label="Progression vers la prochaine récompense"/>)}
    {target && <small>{card.balance >= target.cost ? 'Récompense disponible' : 'Prochaine récompense · ' + target.name}</small>}
    <div className="card-footer"><span>{card.customer}</span><span title={card.id}>{card.id.slice(0, 8).toUpperCase()}</span></div>
    {showQR && <div className="card-qr"><QR value={'fidelosh:' + card.code} alt="QR code de votre carte de fidélité"/><small>Présentez ce code en caisse.</small>
      <details className="card-code"><summary>Afficher le code de secours</summary><code>{'fidelosh:' + card.code}</code></details>
    </div>}
  </article>
}

export function Transactions({ items, detailed = false }) {
  return items.length ? <div className="table-wrap"><table>
    <thead><tr><th>{detailed ? 'Opération' : 'Client'}</th>{!detailed && <th>Opération</th>}<th>Variation</th><th>Date</th></tr></thead>
    <tbody>{items.map(item => <tr key={item.id}>
      {!detailed && <td>{item.name}</td>}<td>{item.kind === 'earn' ? 'Crédit de fidélité' : item.reward ?? 'Récompense'}</td>
      <td><span className={item.delta >= 0 ? 'positive' : ''}>{item.delta >= 0 ? '+' : ''}{number.format(item.delta)}</span></td>
      <td>{date(item.created_at)}</td>
    </tr>)}</tbody>
  </table></div> : <Empty>Aucune transaction pour le moment.</Empty>
}

export function ListControls({ q, setQ, sort, setSort, filter, setFilter }) {
  return <div className="list-controls">
    <label className="search"><Search size={17}/><input type="search" aria-label="Rechercher" value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher…"/></label>
    <label className="compact-select"><ArrowDown size={15}/><select aria-label="Trier" value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Plus récents</option><option value="oldest">Plus anciens</option></select></label>
    {setFilter && <select aria-label="Type de transaction" value={filter} onChange={e => setFilter(e.target.value)}><option value="">Toutes les opérations</option><option value="earn">Crédits</option><option value="redeem">Récompenses</option></select>}
  </div>
}
export function Pagination({ page, setPage, next }) {
  return <div className="pagination"><Button variant="secondary" aria-label="Page précédente" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16}/></Button><span>Page {page}</span><Button variant="secondary" aria-label="Page suivante" disabled={!next} onClick={() => setPage(page + 1)}><ChevronRight size={16}/></Button></div>
}
export const Forward = () => <ArrowRight size={17}/>
export const External = () => <ArrowUpRight size={16}/>
