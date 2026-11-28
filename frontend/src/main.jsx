import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleCheck, LogOut, X } from 'lucide-react'
import { api, home, segments } from './api.js'
import { Brand, Button, ErrorNote, Loading, useData } from './components.jsx'
import { Auth, BusinessPublic, Landing, Wallet } from './public.jsx'
import { Admin, Dashboard } from './dashboard.jsx'
import './style.css'

function App() {
  const { data, error } = useData('/auth/me')
  const [notification, setNotification] = useState(null)
  const timeout = useRef(null)
  function toast(message, failure = false) {
    clearTimeout(timeout.current)
    setNotification({ message, failure })
    timeout.current = setTimeout(() => setNotification(null), 5500)
  }
  const [view, detail, action] = segments()
  const user = data?.user
  const protectedView = ['wallet', 'dashboard', 'admin'].includes(view)
  let screen
  if (protectedView && !data) screen = <main className="narrow">{error ? <ErrorNote error={error}/> : <Loading/>}</main>
  else if (protectedView && !user) screen = <main className="narrow"><Auth mode="login"/></main>
  else if (view === 'b' && detail) screen = <BusinessPublic slug={detail} action={action} user={user}/>
  else if (view === 'wallet' && user.role === 'customer') screen = <Wallet id={detail} toast={toast}/>
  else if (view === 'dashboard' && ['merchant','staff'].includes(user.role)) screen = <Dashboard tenants={data.tenants} section={detail} user={user} toast={toast}/>
  else if (view === 'admin' && user.role === 'admin') screen = <Admin toast={toast}/>
  else if (protectedView) screen = <main className="narrow"><ErrorNote error="Cet espace n’est pas disponible pour votre compte."/><a className="button secondary" href={home(user)}>Mon espace</a></main>
  else if (['register','login','invite'].includes(view)) {
    const target = new URLSearchParams(location.search).get('retour')
    const accepted = /^\/invite\/[\w-]{43}$/.test(target ?? '') ? target : undefined
    screen = <main className="narrow"><Auth mode={view} invite={detail} user={user} accepted={accepted}/></main>
  } else screen = <Landing user={user}/>

  async function logout() {
    try {
      await api('/auth/logout', 'POST')
      location.assign('/')
    } catch (error) {
      toast(error.message, true)
    }
  }
  return <>
    <header className="top"><div><Brand/><nav aria-label="Compte">
      {user ? <><a href={home(user)}>{user.name}</a><Button variant="quiet" onClick={logout} aria-label="Se déconnecter"><LogOut size={18}/></Button></>
        : <a href="/login">Se connecter</a>}
    </nav></div></header>
    {screen}
    {notification && <div className={'toast ' + (notification.failure ? 'toast-error' : '')} role={notification.failure ? 'alert' : 'status'}><CircleCheck size={19}/>{notification.message}
      <Button variant="quiet" onClick={() => setNotification(null)} aria-label="Fermer"><X size={16}/></Button></div>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
