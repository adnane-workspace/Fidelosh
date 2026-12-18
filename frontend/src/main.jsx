import { useData } from './use-data.js'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { api, home, segments } from './api.js'
import { Button, ErrorNote, Loading } from './components.jsx'
import { AuthPage, BusinessPublic, Landing, Wallet } from './public.jsx'
import { SiteNavbar } from './navbar.jsx'
import './style.css'

const loadDashboard = () => import('./dashboard.jsx')
const Admin = lazy(() => loadDashboard().then(module => ({ default: module.Admin })))
const Dashboard = lazy(() => loadDashboard().then(module => ({ default: module.Dashboard })))

function App() {
  const { data, error } = useData('/auth/me')
  const [notification, setNotification] = useState(null)
  const timeout = useRef(null)
  useEffect(() => () => clearTimeout(timeout.current), [])
  function toast(message, failure = false) {
    clearTimeout(timeout.current)
    setNotification({ message, failure })
    timeout.current = setTimeout(() => setNotification(null), 5500)
  }
  const [view, detail, action] = segments()
  const user = data?.user
  const protectedView = ['wallet', 'dashboard', 'admin'].includes(view)
  const authCheckedView = protectedView || (view === 'b' && detail)
  let screen
  if (authCheckedView && !data) screen = <main className="narrow">{error ? <ErrorNote error={error}/> : <Loading/>}</main>
  else if (protectedView && !user) screen = <AuthPage mode="login"/>
  else if (view === 'b' && detail) screen = <BusinessPublic slug={detail} action={action} user={user}/>
  else if (view === 'wallet' && user.role === 'customer') screen = <Wallet id={detail} toast={toast}/>
  else if (view === 'dashboard' && user.role === 'merchant') screen = <Dashboard tenants={data.tenants} section={detail} toast={toast}/>
  else if (view === 'admin' && user.role === 'admin') screen = <Admin toast={toast}/>
  else if (protectedView) screen = <main className="narrow"><ErrorNote error="Cet espace n’est pas disponible pour votre compte."/><a className="button secondary" href={home(user)}>Mon espace</a></main>
  else if (['register', 'login'].includes(view)) screen = <AuthPage mode={view}/>
  else screen = <Landing user={user}/>

  async function logout() {
    try {
      await api('/auth/logout', 'POST')
      location.assign('/')
    } catch (error) {
      toast(error.message, true)
    }
  }
  return <>
    <a className="skip-link" href="#contenu">Aller au contenu</a>
    <SiteNavbar view={view} user={user} onLogout={logout}/>
    <div id="contenu" tabIndex={-1}>
      <Suspense fallback={<main className="narrow"><Loading/></main>}>{screen}</Suspense>
    </div>
    {(!view || view === 'b') && (
      <footer className="site-footer"><a href="/">Fidelosh</a><a href={user ? home(user) : '/login'}>{user ? 'Mon espace' : 'Se connecter'}</a></footer>
    )}
    {notification && <div className={'toast ' + (notification.failure ? 'toast-error' : '')} role={notification.failure ? 'alert' : 'status'}>
      {notification.failure ? <CircleAlert size={19} aria-hidden="true"/> : <CircleCheck size={19} aria-hidden="true"/>}
      {notification.message}
      <Button variant="quiet" onClick={() => setNotification(null)} aria-label="Fermer"><X size={16}/></Button></div>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
