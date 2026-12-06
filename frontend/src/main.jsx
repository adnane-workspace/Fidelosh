import { useData } from './use-data.js'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleCheck, X } from 'lucide-react'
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
  let screen
  if (protectedView && !data) screen = <main className="narrow">{error ? <ErrorNote error={error}/> : <Loading/>}</main>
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
    <SiteNavbar view={view} user={user} onLogout={logout}/>
    <Suspense fallback={<main className="narrow"><Loading/></main>}>{screen}</Suspense>
    {notification && <div className={'toast ' + (notification.failure ? 'toast-error' : '')} role={notification.failure ? 'alert' : 'status'}><CircleCheck size={19}/>{notification.message}
      <Button variant="quiet" onClick={() => setNotification(null)} aria-label="Fermer"><X size={16}/></Button></div>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
