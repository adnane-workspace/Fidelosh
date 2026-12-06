import { useEffect, useId, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Coffee,
  Info,
  Loader2,
  QrCode,
  Search,
  X,
} from 'lucide-react'
import { date, number, units } from './api.js'

/* -------------------------------------------------------------------------- */
/* 1. BUTTON                                                                  */
/* -------------------------------------------------------------------------- */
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

/* -------------------------------------------------------------------------- */
/* 2. INPUT & FIELD                                                           */
/* -------------------------------------------------------------------------- */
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
  return <label className="field">{label}<input {...props}/></label>
}

/* -------------------------------------------------------------------------- */
/* 3. SELECT                                                                  */
/* -------------------------------------------------------------------------- */
export function Select({ label, children, error, id, className = '', ...props }) {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)
  return (
    <label className={'field ' + className}>
      {label}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <select
          id={selectId}
          style={{
            width: '100%',
            minHeight: '44px',
            padding: '0.6rem 2.2rem 0.6rem 0.85rem',
            border: error ? '1px solid var(--status-error)' : '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            background: '#ffffff',
            color: 'var(--text-primary)',
            appearance: 'none',
          }}
          {...props}
        >
          {children}
        </select>
        <ChevronDown size={16} style={{ position: 'absolute', insetInlineEnd: '12px', pointerEvents: 'none', color: 'var(--text-secondary)' }} />
      </div>
      {error && <small style={{ color: 'var(--status-error)' }}>{error}</small>}
    </label>
  )
}

/* -------------------------------------------------------------------------- */
/* 4. CHECKBOX                                                                */
/* -------------------------------------------------------------------------- */
export function Checkbox({ label, checked, onChange, disabled, id, ...props }) {
  const checkboxId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)
  return (
    <label
      htmlFor={checkboxId}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.6rem',
        cursor: disabled ? 'not-allowed' : 'pointer',
        userSelect: 'none',
        fontSize: '0.88rem',
        fontWeight: 500,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <input
        type="checkbox"
        id={checkboxId}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        style={{
          width: '18px',
          height: '18px',
          borderRadius: '4px',
          accentColor: 'var(--primary)',
          cursor: 'inherit',
        }}
        {...props}
      />
      <span>{label}</span>
    </label>
  )
}

/* -------------------------------------------------------------------------- */
/* 5. BADGE                                                                   */
/* -------------------------------------------------------------------------- */
export function Badge({ children, variant = 'default', size = 'md', className = '' }) {
  const variantStyles = {
    default: { background: 'var(--accent-subtle)', color: 'var(--accent-dark)', border: '1px solid rgba(8, 119, 85, 0.2)' },
    accent: { background: 'var(--accent)', color: '#ffffff', border: '1px solid transparent' },
    neutral: { background: 'rgba(13, 27, 42, 0.06)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' },
    success: { background: 'var(--status-success-bg)', color: 'var(--status-success)', border: '1px solid rgba(8, 119, 85, 0.2)' },
    warning: { background: 'var(--status-warning-bg)', color: 'var(--status-warning)', border: '1px solid rgba(180, 83, 9, 0.2)' },
    error: { background: 'var(--status-error-bg)', color: 'var(--status-error)', border: '1px solid rgba(186, 26, 26, 0.2)' },
  }

  const selected = variantStyles[variant] || variantStyles.default
  const isSm = size === 'sm'

  return (
    <span
      className={'badge ' + className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.3rem',
        borderRadius: 'var(--radius-full)',
        padding: isSm ? '0.15rem 0.5rem' : '0.25rem 0.75rem',
        fontSize: isSm ? '0.72rem' : '0.78rem',
        fontWeight: 700,
        letterSpacing: '0.04em',
        whiteSpace: 'nowrap',
        ...selected,
      }}
    >
      {children}
    </span>
  )
}

/* -------------------------------------------------------------------------- */
/* 6. CARD                                                                    */
/* -------------------------------------------------------------------------- */
export function Card({ children, title, subtitle, footer, action, variant = 'default', className = '', style = {}, ...props }) {
  const isDark = variant === 'dark'
  return (
    <article
      className={'card panel ' + (isDark ? 'card-dark ' : '') + className}
      style={{
        background: isDark ? 'var(--primary)' : 'var(--surface-card)',
        color: isDark ? 'var(--on-primary)' : 'var(--text-primary)',
        border: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        padding: 'clamp(1.1rem, 3.2vw, 1.75rem)',
        boxShadow: isDark ? 'var(--shadow-elevated)' : 'var(--shadow-card)',
        ...style,
      }}
      {...props}
    >
      {(title || action) && (
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBlockEnd: '1rem' }}>
          <div>
            {title && <h3 style={{ margin: 0, fontSize: '1.15rem', color: isDark ? '#ffffff' : 'var(--text-primary)' }}>{title}</h3>}
            {subtitle && <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: isDark ? 'rgba(224, 225, 221, 0.75)' : 'var(--text-secondary)' }}>{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </header>
      )}
      <div className="card-body">{children}</div>
      {footer && <footer style={{ marginBlockStart: '1.2rem', paddingBlockStart: '0.85rem', borderBlockStart: isDark ? '1px solid rgba(255,255,255,0.1)' : '1px solid var(--border-subtle)' }}>{footer}</footer>}
    </article>
  )
}

/* -------------------------------------------------------------------------- */
/* 7. MODAL                                                                   */
/* -------------------------------------------------------------------------- */
export function Modal({ isOpen, onClose, title, children, maxWidth = '520px' }) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-modal)',
        display: 'grid',
        placeItems: 'center',
        padding: '1.5rem',
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(13, 27, 42, 0.65)',
          backdropFilter: 'blur(6px)',
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          maxWidth,
          background: '#ffffff',
          borderRadius: 'var(--radius-2xl)',
          padding: '1.75rem',
          boxShadow: 'var(--shadow-modal)',
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBlockEnd: '1.25rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem' }}>{title}</h2>
          <Button variant="quiet" size="sm" onClick={onClose} aria-label="Fermer"><X size={18} /></Button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 8. DRAWER                                                                  */
/* -------------------------------------------------------------------------- */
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

/* -------------------------------------------------------------------------- */
/* 9. DROPDOWN                                                                */
/* -------------------------------------------------------------------------- */
export function Dropdown({ trigger, items = [] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    function handleClickOutside(event) {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <div onClick={() => setOpen(!open)} style={{ cursor: 'pointer' }}>
        {trigger}
      </div>
      {open && (
        <div
          style={{
            position: 'absolute',
            insetInlineEnd: 0,
            marginBlockStart: '0.4rem',
            zIndex: 100,
            minWidth: '180px',
            background: '#ffffff',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-floating)',
            padding: '0.4rem',
            display: 'grid',
            gap: '0.2rem',
          }}
        >
          {items.map((item, idx) => (
            <button
              key={idx}
              onClick={() => {
                item.onClick?.()
                setOpen(false)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                width: '100%',
                padding: '0.55rem 0.75rem',
                border: 0,
                borderRadius: 'var(--radius-md)',
                background: 'transparent',
                color: item.danger ? 'var(--status-error)' : 'var(--text-primary)',
                fontSize: '0.88rem',
                fontWeight: 500,
                textAlign: 'start',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-muted)' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
            >
              {item.icon && <item.icon size={16} />}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 10. DATATABLE                                                              */
/* -------------------------------------------------------------------------- */
export function DataTable({ columns, data = [], emptyMessage = 'Aucune donnée disponible.' }) {
  if (!data.length) {
    return <EmptyState title="Aucun résultat">{emptyMessage}</EmptyState>
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((col, idx) => (
              <th key={idx} style={{ textAlign: col.align || 'start' }}>{col.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIdx) => (
            <tr key={row.id || rowIdx}>
              {columns.map((col, colIdx) => (
                <td key={colIdx} style={{ textAlign: col.align || 'start' }}>
                  {col.render ? col.render(row) : row[col.accessor]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 11. PAGINATION                                                             */
/* -------------------------------------------------------------------------- */
export function Pagination({ page, setPage, next }) {
  return (
    <div className="pagination">
      <Button variant="secondary" size="sm" aria-label="Page précédente" disabled={page <= 1} onClick={() => setPage(page - 1)}>
        <ChevronLeft size={16}/>
      </Button>
      <span style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Page {page}</span>
      <Button variant="secondary" size="sm" aria-label="Page suivante" disabled={!next} onClick={() => setPage(page + 1)}>
        <ChevronRight size={16}/>
      </Button>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 12. SIDEBAR                                                                */
/* -------------------------------------------------------------------------- */
export function Sidebar({ children, workspace, navItems = [], activeKey, onSelect }) {
  return (
    <aside className="sidebar">
      {workspace && <div className="workspace">{workspace}</div>}
      <nav aria-label="Navigation principale">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = activeKey === item.key
          return (
            <a
              key={item.key}
              href={item.href || '#'}
              aria-current={isActive ? 'page' : undefined}
              onClick={(e) => {
                if (item.onClick) {
                  e.preventDefault()
                  item.onClick()
                } else if (onSelect) {
                  e.preventDefault()
                  onSelect(item.key)
                }
              }}
            >
              {Icon && <Icon size={18} />}
              <span>{item.label}</span>
            </a>
          )
        })}
      </nav>
      {children}
    </aside>
  )
}

/* -------------------------------------------------------------------------- */
/* 13. NAVBAR                                                                 */
/* -------------------------------------------------------------------------- */
export function Navbar({ brand, navLinks = [], actions }) {
  return (
    <header className="top">
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          {brand || <Brand />}
        </div>
        <nav aria-label="Menu principal">
          {navLinks.map((link, idx) => (
            <a key={idx} href={link.href}>{link.label}</a>
          ))}
          {actions}
        </nav>
      </div>
    </header>
  )
}

/* -------------------------------------------------------------------------- */
/* 14. TABS                                                                   */
/* -------------------------------------------------------------------------- */
export function Tabs({ tabs = [], activeTab, onChange, className = '' }) {
  return (
    <div
      className={'tabs ' + className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        background: 'rgba(13, 27, 42, 0.05)',
        padding: '4px',
        borderRadius: 'var(--radius-full)',
      }}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            style={{
              border: 0,
              background: isActive ? 'var(--primary)' : 'transparent',
              color: isActive ? 'var(--on-primary)' : 'var(--text-secondary)',
              padding: '0.45rem 1rem',
              borderRadius: 'var(--radius-full)',
              fontSize: '0.86rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all var(--transition-fast)',
            }}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 15. TOOLTIP                                                                */
/* -------------------------------------------------------------------------- */
export function Tooltip({ text, children }) {
  const [visible, setVisible] = useState(false)
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex' }}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          style={{
            position: 'absolute',
            bottom: '100%',
            left: '50%',
            transform: 'translateX(-50%) translateY(-6px)',
            background: 'var(--primary)',
            color: 'var(--on-primary)',
            padding: '4px 8px',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.75rem',
            fontWeight: 500,
            whiteSpace: 'nowrap',
            zIndex: 'var(--z-tooltip)',
            boxShadow: 'var(--shadow-subtle)',
            pointerEvents: 'none',
          }}
        >
          {text}
        </span>
      )}
    </span>
  )
}

/* -------------------------------------------------------------------------- */
/* 16. TOAST                                                                  */
/* -------------------------------------------------------------------------- */
export function Toast({ message, failure = false, onClose }) {
  if (!message) return null
  return (
    <div className={'toast ' + (failure ? 'toast-error' : '')} role={failure ? 'alert' : 'status'}>
      {failure ? <CircleAlert size={19}/> : <BadgeCheck size={19}/>}
      <span>{message}</span>
      <Button variant="quiet" size="sm" onClick={onClose} aria-label="Fermer"><X size={15}/></Button>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 17. SKELETON                                                               */
/* -------------------------------------------------------------------------- */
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

/* -------------------------------------------------------------------------- */
/* 18. EMPTYSTATE & ERRORSTATE                                                */
/* -------------------------------------------------------------------------- */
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

/* -------------------------------------------------------------------------- */
/* 19. CONFIRMATION DIALOG                                                    */
/* -------------------------------------------------------------------------- */
export function ConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirmation',
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  danger = false,
  loading = false,
}) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="460px">
      <div style={{ display: 'grid', gap: '1.25rem' }}>
        <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'flex-start' }}>
          <span style={{ color: danger ? 'var(--status-error)' : 'var(--accent)', marginTop: '2px' }}>
            <AlertTriangle size={24} />
          </span>
          <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            {message}
          </p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <Button variant="secondary" onClick={onClose} disabled={loading}>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </div>
      </div>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* 20. STATCARD                                                               */
/* -------------------------------------------------------------------------- */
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

/* -------------------------------------------------------------------------- */
/* 21. SEARCHBAR                                                              */
/* -------------------------------------------------------------------------- */
export function SearchBar({ value, onChange, placeholder = 'Rechercher…', onClear }) {
  return (
    <label className="search" style={{ position: 'relative' }}>
      <Search size={17} />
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
          style={{ border: 0, background: 'transparent', cursor: 'pointer', padding: 0, display: 'flex', color: 'var(--text-muted)' }}
          aria-label="Effacer la recherche"
        >
          <X size={15} />
        </button>
      )}
    </label>
  )
}

/* -------------------------------------------------------------------------- */
/* 22. PAGEHEADER                                                             */
/* -------------------------------------------------------------------------- */
export function PageHeader({ kicker, title, description, children, actions }) {
  return (
    <header className="heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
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

/* -------------------------------------------------------------------------- */
/* 23. EXISTING FIDELOSH SPECIFIC UTILITIES & COMPONENTS                       */
/* -------------------------------------------------------------------------- */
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
    QRCode.toDataURL(value, { width: size * 2, margin: 4, errorCorrectionLevel: 'M' })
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
    <div className="table-wrap">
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
