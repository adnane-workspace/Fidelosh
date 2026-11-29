import { useEffect, useState } from 'react'
import { House, LogIn, LogOut, Menu, UserRound } from 'lucide-react'
import { home } from './api.js'
import { Brand, Button, Drawer } from './components.jsx'

export function SiteNavbar({ view, user, onLogout }) {
  const [compact, setCompact] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    let anchor = Math.max(0, window.scrollY)
    function updateScroll() {
      const y = Math.max(0, window.scrollY)
      setCompact(y > 30)
      if (y <= 64) {
        setHidden(false)
        anchor = y
      } else if (y <= anchor - 8) {
        setHidden(false)
        anchor = y
      } else if (y >= anchor + 12) {
        setHidden(y > 140)
        anchor = y
      }
    }
    updateScroll()
    window.addEventListener('scroll', updateScroll, { passive: true })
    return () => window.removeEventListener('scroll', updateScroll)
  }, [])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)')
    function closeOnDesktop(event) {
      if (event.matches) setMenuOpen(false)
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  const account = user ? home(user) : '/login'
  const links = [
    { href: '/', label: 'Accueil', active: !view, icon: House },
    { href: account, label: user?.name ?? 'Se connecter', active: '/' + view === account, icon: user ? UserRound : LogIn },
  ]
  return (
    <>
      <header className="top" data-compact={compact} data-hidden={hidden && !menuOpen}>
        <div className="top-bar">
          <Brand/>
          <nav className="top-desktop" aria-label="Navigation principale">
            {links.map(({ href, label, active }) => (
              <a key={href} href={href} aria-current={active ? 'page' : undefined}>
                <span className="top-link-label"><span>{label}</span><span aria-hidden="true">{label}</span></span>
              </a>
            ))}
          </nav>
          <div className="top-actions">
            {user && <Button variant="quiet" className="top-logout" onClick={onLogout} aria-label="Se déconnecter"><LogOut size={18}/></Button>}
            <Button variant="quiet" className="top-menu" aria-label="Ouvrir le menu" aria-haspopup="dialog" aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}><Menu size={20}/></Button>
          </div>
        </div>
      </header>
      <Drawer isOpen={menuOpen} onClose={() => setMenuOpen(false)} title="Navigation">
        <nav className="top-drawer-nav" aria-label="Navigation mobile">
          {links.map(({ href, label, active, icon: Icon }) => (
            <a key={href} href={href} aria-current={active ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
              <Icon size={18} aria-hidden="true"/>{label}
            </a>
          ))}
          {user && <Button variant="quiet" onClick={() => { setMenuOpen(false); void onLogout() }}><LogOut size={18}/> Se déconnecter</Button>}
        </nav>
      </Drawer>
    </>
  )
}
