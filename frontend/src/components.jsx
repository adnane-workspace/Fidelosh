import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Coffee, Info, Loader2, QrCode, Search, X } from 'lucide-react'
import { date, number, units } from './api.js'

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  pill = false,
  loading = false,
  disabled = false,
  className = '',
  icon: Icon,
  ...props
}) {
  const classes = [
    'button',
    variant,
    size !== 'md' ? size : '',
    pill ? 'pill' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    <button className={classes} disabled={disabled || loading} {...props}>
      {loading ? <Loader2 size={16} className="spin" style={{ animation: 'spin 1s linear infinite' }} /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  )
}

export function Input({ label, error, hint, icon: Icon, className = '', id, ...props }) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)
  return (
    <div className={'field-group ' + (className || '')} style={{ display: 'grid', gap: '0.35rem' }}>
      {label && <label htmlFor={inputId} className="field-label" style={{ fontSize: '0.87rem', fontWeight: 600 }}>{label}</label>}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        {Icon && <span style={{ position: 'absolute', insetInlineStart: '12px', color: 'var(--text-muted)', pointerEvents: 'none', display: 'flex' }}><Icon size={17}/></span>}
        <input
          id={inputId}
          className="field-input"
          style={{
            width: '100%',
            minHeight: '44px',
            padding: Icon ? '0.6rem 0.85rem 0.6rem 2.4rem' : '0.6rem 0.85rem',
            border: error ? '1px solid var(--status-error)' : '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            background: '#ffffff',
            color: 'var(--text-primary)',
          }}
          {...props}
        />
      </div>
      {hint && !error && <small style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{hint}</small>}
      {error && <small style={{ color: 'var(--status-error)', fontSize: '0.78rem' }}>{error}</small>}
    </div>
  )
}

export function Field({ label, ...props }) {
  return <label className="field"><span>{label}</span><input {...props}/></label>
}

export function Select({ label, children, error, id, className = '', ...props }) {
  const generatedId = useId()
  const selectId = id || generatedId
  return (
    <label className={'field ' + className}>
      <span>{label}</span>
      <div className="select-control">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? selectId + '-error' : undefined}
          {...props}
        >
          {children}
        </select>
        <ChevronDown size={16} aria-hidden="true"/>
      </div>
      {error && <small id={selectId + '-error'} className="field-error">{error}</small>}
    </label>
  )
}

export function Drawer({ isOpen, onClose, title, children, position = 'right' }) {
  const dialog = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const panel = dialog.current
    if (isOpen && !panel.open) panel.showModal()
    if (!isOpen && panel.open) panel.close()
  }, [isOpen])

  function closeFromBackdrop(event) {
    if (event.target !== event.currentTarget) return
    const bounds = event.currentTarget.getBoundingClientRect()
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) onClose()
  }

  return (
    <dialog ref={dialog} aria-labelledby={titleId} className="drawer" data-position={position}
      onCancel={event => { event.preventDefault(); onClose() }} onClick={closeFromBackdrop}>
      <div className="drawer-heading">
        <h2 id={titleId}>{title}</h2>
        <Button variant="quiet" onClick={onClose} aria-label="Fermer le menu"><X size={20}/></Button>
      </div>
      {children}
    </dialog>
  )
}

export function ConfirmDialog({ title, description, error, onCancel, onConfirm, busy }) {
  const ref = useRef(null)
  const labelId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby={labelId} aria-describedby={descriptionId}
      onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}>
      <h2 id={labelId}>{title}</h2>
      <p id={descriptionId}>{description}</p>
      <ErrorNote error={error}/>
      <form className="actions" onSubmit={onConfirm}>
        <Button type="button" variant="secondary" autoFocus onClick={onCancel} disabled={busy}>Annuler</Button>
        <Button type="submit" variant="danger" loading={busy}>Confirmer</Button>
      </form>
    </dialog>
  )
}

export function Pagination({ page, setPage, next }) {
  return (
    <div className="pagination">
      <Button variant="secondary" size="sm" aria-label="Page précédente" disabled={page <= 1} onClick={() => setPage(page - 1)}>
        <ChevronLeft size={16}/>
      </Button>
      <span className="page-counter" aria-live="polite">Page {page}</span>
      <Button variant="secondary" size="sm" aria-label="Page suivante" disabled={!next} onClick={() => setPage(page + 1)}>
        <ChevronRight size={16}/>
      </Button>
    </div>
  )
}

export function Skeleton({ lines = 3, className = '' }) {
  return (
    <div className={'skeleton ' + className} role="status" aria-label="Chargement">
      {Array.from({ length: lines }).map((_, i) => (
        <i key={i} />
      ))}
    </div>
  )
}
export function Loading() {
  return <Skeleton lines={3} />
}

export function EmptyState({ icon: Icon = Info, title, description, action, children }) {
  return (
    <div className="empty">
      <div style={{ display: 'grid', placeItems: 'center', gap: '0.6rem' }}>
        <span style={{ color: 'var(--text-muted)' }}><Icon size={28}/></span>
        {title && <strong style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>{title}</strong>}
        {(description || children) && <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', maxWidth: '40ch', margin: 0 }}>{description || children}</p>}
        {action && <div style={{ marginBlockStart: '0.5rem' }}>{action}</div>}
      </div>
    </div>
  )
}
export function Empty({ children }) {
  return <EmptyState>{children}</EmptyState>
}

export function ErrorState({ error, onRetry }) {
  if (!error) return null
  return (
    <div className="error" role="alert">
      <CircleAlert size={18} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1 }}>{error}</span>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Réessayer
        </Button>
      )}
    </div>
  )
}
export function ErrorNote({ error }) {
  return <ErrorState error={error} />
}

export function StatCard({ label, value, icon: Icon, trend, className = '' }) {
  return (
    <article className={'metric ' + className}>
      {Icon && (
        <span>
          <Icon size={19} />
        </span>
      )}
      <small>{label}</small>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <strong>{typeof value === 'number' ? number.format(value) : value}</strong>
        {trend && (
          <span style={{ fontSize: '0.78rem', color: trend.startsWith('+') ? 'var(--status-success)' : 'var(--text-muted)', fontWeight: 600 }}>
            {trend}
          </span>
        )}
      </div>
    </article>
  )
}

export function SearchBar({ value, onChange, placeholder = 'Rechercher…', onClear }) {
  return (
    <div className="search">
      <Search size={17} aria-hidden="true"/>
      <input
        type="search"
        aria-label="Rechercher"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {value && onClear && (
        <button
          type="button"
          onClick={onClear}
          className="search-clear"
          aria-label="Effacer la recherche"
        >
          <X size={15} />
        </button>
      )}
    </div>
  )
}

export function PageHeader({ kicker, title, description, children, actions }) {
  return (
    <header className="heading">
      <div>
        {kicker && <p className="eyebrow">{kicker}</p>}
        <h1>{title}</h1>
        {(description || children) && <p>{description || children}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  )
}
export function Heading({ kicker, title, children }) {
  return <PageHeader kicker={kicker} title={title}>{children}</PageHeader>
}

export function Brand() {
  return (
    <a className="brand" href="/">
      <span><BadgeCheck size={21}/></span>
      Fidelosh<span className="brand-dot">.</span>
    </a>
  )
}

export function Back({ href, children }) {
  return <a className="back" href={href}><ArrowLeft size={16}/>{children}</a>
}

export function QR({ value, alt, size = 156 }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let current = true
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(value, { width: size * 2, margin: 4, errorCorrectionLevel: 'M' }))
      .then(data => { if (current) setUrl(data) })
      .catch(() => { if (current) setUrl('') })
    return () => { current = false }
  }, [value, size])
  return url ? <img src={url} width={size} height={size} alt={alt}/> : <QrCode size={size} aria-label={alt}/>
}

export function LoyaltyCard({ card, rewards = [], showQR = false }) {
  const target = rewards.reduce((next, reward) => !next || reward.cost < next.cost ? reward : next, null)
  const remaining = target ? Math.max(0, target.cost - card.balance) : 0
  const singularUnit = card.kind === 'stamps' ? 'tampon' : 'point'
  const percentage = target ? Math.min(100, (card.balance / target.cost) * 100) : 0
  const stampCells = card.kind === 'stamps' && target?.cost <= 15
  return (
    <article className="loyalty-card" style={{ '--merchant': card.color || '#087755' }}>
      <div className="card-top">
        <span className="merchant-logo">{card.logo ? <img src={card.logo} alt=""/> : <Coffee size={22}/>}</span>
        <div><strong>{card.business}</strong><small>{card.program}</small></div>
        <span className="card-symbol"><BadgeCheck size={26}/></span>
      </div>
      <div className="loyalty-balance"><strong>{number.format(card.balance)}</strong> {card.balance === 1 ? singularUnit : units(card.kind)}</div>
      {target && (stampCells
        ? <div className="stamp-grid" aria-label={card.balance + ' tampons sur ' + target.cost}>
            {Array.from({ length: target.cost }, (_, i) => (
              <span key={i} className={i < card.balance ? 'stamped' : ''}>
                {i < card.balance ? <Check size={14}/> : i + 1}
              </span>
            ))}
          </div>
        : <progress max="100" value={percentage} aria-label="Progression vers la prochaine récompense"/>)}
      {target && (
        <div className="card-reward">
          <small>{remaining ? 'Prochaine récompense' : 'Récompense disponible'}</small>
          <strong>{target.name}</strong>
          <small>{remaining
            ? 'Il vous manque ' + number.format(remaining) + ' ' + (remaining === 1 ? singularUnit : units(card.kind))
              + ' sur ' + number.format(target.cost)
            : 'À demander en caisse'}</small>
        </div>
      )}
      <div className="card-footer"><span>{card.customer}</span><span title={card.id}>{card.id.slice(0, 8).toUpperCase()}</span></div>
      {showQR && (
        <details className="card-presentation">
          <summary className="button primary"><QrCode size={18} aria-hidden="true"/> Présenter ma carte</summary>
          <div className="card-qr">
            <QR value={'fidelosh:' + card.code} alt="QR code de votre carte de fidélité" size={216}/>
            <small>Présentez ce code en caisse.</small>
            <details className="card-code"><summary>Afficher le code de secours</summary><code>{'fidelosh:' + card.code}</code></details>
          </div>
        </details>
      )}
    </article>
  )
}

export function Transactions({ items = [], detailed = false }) {
  return items.length ? (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Transactions">
      <table>
        <thead>
          <tr>
            <th>{detailed ? 'Opération' : 'Client'}</th>
            {!detailed && <th>Opération</th>}
            <th>Variation</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
          {items.map(item => (
            <tr key={item.id}>
              {!detailed && <td>{item.name}</td>}
              <td>{item.kind === 'earn' ? 'Crédit de fidélité' : item.reward ?? 'Récompense'}</td>
              <td><span className={item.delta >= 0 ? 'positive' : ''} style={{ fontWeight: 700 }}>{item.delta >= 0 ? '+' : ''}{number.format(item.delta)}</span></td>
              <td>{date(item.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : <Empty>Aucune transaction pour le moment.</Empty>
}

export function ListControls({ q, setQ, sort, setSort, filter, setFilter }) {
  return (
    <div className="list-controls">
      <SearchBar value={q} onChange={setQ} onClear={() => setQ('')} />
      <label className="compact-select">
        <ArrowDown size={15}/>
        <select aria-label="Trier" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="newest">Plus récents</option>
          <option value="oldest">Plus anciens</option>
        </select>
      </label>
      {setFilter && (
        <select aria-label="Type de transaction" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">Toutes les opérations</option>
          <option value="earn">Crédits</option>
          <option value="redeem">Récompenses</option>
        </select>
      )}
    </div>
  )
}

export const Forward = () => <ArrowRight size={17}/>
export const External = () => <ArrowUpRight size={16}/>
