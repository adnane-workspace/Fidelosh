import { useState } from 'react'
import googleBadge from './assets/google-wallet-fr.svg'
import { BadgeCheck, ChevronRight, Coffee, Gift, QrCode, Wallet as WalletIcon } from 'lucide-react'
import { api, categories, home, units } from './api.js'
import { Back, Button, Empty, ErrorNote, Field, Forward, Heading, Loading, LoyaltyCard, Select, Transactions, useData } from './components.jsx'

export function Landing({ user }) {
  return <main className="landing">
    <section className="hero">
      <div><p className="eyebrow"><BadgeCheck size={17}/> La fidélité, sans application</p>
        <h1>Les bonnes adresses méritent <em>qu’on y revienne.</em></h1>
        <p>Créez des cartes de fidélité numériques que vos clients peuvent rejoindre en un scan et retrouver sur leur téléphone.</p>
        <div className="actions"><a className="button primary" href={user ? home(user) : '/register'}>{user ? 'Ouvrir mon espace' : 'Créer mon programme'} <Forward/></a>
          {!user && <a className="button secondary" href="/login">Se connecter</a>}</div>
      </div>
      <div className="hero-card"><div className="sample-card"><div><span className="merchant-logo"><Coffee size={24}/></span><span><b>Maison Moka</b><small>Club café</small></span></div><strong>7 <small>/ 9 tampons</small></strong><div className="stamp-grid">{Array.from({ length: 9 }, (_, i) => <span className={i < 7 ? 'stamped' : ''} key={i}>{i < 7 ? '✓' : i+1}</span>)}</div><small>Prochain café offert</small></div></div>
    </section>
    <section className="benefits" aria-label="Fonctionnement">
      <div><QrCode/><strong>Un QR à afficher</strong><p>Vos clients s’inscrivent depuis leur navigateur.</p></div>
      <div><Gift/><strong>Des récompenses à votre image</strong><p>Choisissez un programme à points ou à tampons.</p></div>
      <div><WalletIcon/><strong>Une carte toujours à portée</strong><p>Le solde se met à jour après chaque passage.</p></div>
    </section>
  </main>
}

export function Auth({ mode, slug, selectedProgram }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const merchant = mode === 'register' && !slug
  const register = mode === 'register'
  const login = mode === 'login'
  const labels = { customer: 'Client', merchant: 'Marchand', admin: 'Super administrateur' }
  const { data: demo } = useData(login && !slug ? '/auth/demo' : null)

  function fillDemoCredentials(account) {
    setError('')
    setLoginEmail(account.email)
    setLoginPassword(account.password)
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    try {
      const { user: account } = register
        ? await api('/auth/register', 'POST', {
            name: fields.name, email: fields.email, password: fields.password,
            type: merchant ? 'merchant' : 'customer',
            ...(merchant ? { business: { name: fields.business, category: fields.category } } : {}),
          })
        : await api('/auth/login', 'POST', { email: fields.email, password: fields.password })
      if (slug && account.role === 'customer' && selectedProgram) {
        const card = await api('/public/' + slug + '/join', 'POST', { programId: selectedProgram })
        window.location.assign('/wallet/' + card.id)
      } else window.location.assign(slug && account.role === 'customer' ? '/b/' + slug : home(account))
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }
  const title = merchant ? 'Créer mon espace commerce' : register ? 'Créer mon compte' : 'Connexion'
  return <section className="auth panel"><Heading title={title}/>
    <form className="form" onSubmit={submit}>
      {register && <Field label="Nom complet" name="name" autoComplete="name" required minLength={2}/>}
      <Field label="Adresse e-mail" name="email" type="email" autoComplete="email" required
        {...(login ? { value: loginEmail, onChange: event => setLoginEmail(event.target.value) } : {})}/>
      <Field label="Mot de passe" name="password" type="password" required minLength={10}
        autoComplete={login ? 'current-password' : 'new-password'}
        {...(login ? { value: loginPassword, onChange: event => setLoginPassword(event.target.value) } : {})}/>
      {merchant && <><Field label="Nom du commerce" name="business" required minLength={2}/><Select label="Catégorie" name="category">{categories.map(item => <option key={item}>{item}</option>)}</Select></>}
      <ErrorNote error={error}/><Button disabled={busy}>{busy ? 'En cours…' : title}<Forward/></Button>
    </form>
    {demo?.accounts?.length > 0 && <div className="demo-login">
      <p>Comptes de démonstration</p>
      <div className="demo-roles">{demo.accounts.map(account =>
        <Button key={account.role} type="button" variant="secondary" onClick={() => fillDemoCredentials(account)} disabled={busy}>{labels[account.role]}</Button>
      )}</div>
    </div>}
    <p className="auth-switch">{register ? 'Déjà un compte ? ' : 'Nouveau sur Fidelosh ? '}<a href={slug ? (register ? 'login' : 'register') + (selectedProgram ? '?programme=' + selectedProgram : '') : register ? '/login' : '/register'}>{register ? 'Se connecter' : 'Créer un compte'}</a></p>
  </section>
}

export function BusinessPublic({ slug, action, user }) {
  const { data, error } = useData('/public/' + slug)
  const selected = new URLSearchParams(location.search).get('programme')
  const [failure, setFailure] = useState('')
  const [working, setWorking] = useState(false)
  async function join(id) {
    if (!user) return window.location.assign('/b/' + slug + '/register?programme=' + id)
    if (user.role !== 'customer') return setFailure('Connectez-vous avec un compte client pour obtenir une carte.')
    setWorking(true)
    setFailure('')
    try {
      const card = await api('/public/' + slug + '/join', 'POST', { programId: id })
      window.location.assign('/wallet/' + card.id)
    } catch (error) {
      setFailure(error.message)
      setWorking(false)
    }
  }
  if (error) return <main className="narrow"><ErrorNote error={error}/></main>
  if (!data) return <main className="narrow"><Loading/></main>
  const { business, programs } = data
  return <main className="narrow merchant-public" style={{ '--accent': business.color }}>
    <div className="public-brand"><span className="merchant-logo">{business.logo ? <img src={business.logo} alt=""/> : <Coffee/>}</span>
      <Heading kicker={business.category} title={business.name}>{business.description}</Heading>
    </div>
    {['register','login'].includes(action) ? <Auth mode={action} slug={slug} selectedProgram={selected}/> : <>
      <h2>Programmes de fidélité</h2><ErrorNote error={failure}/>
      {programs.length ? programs.map(program => <section className="panel public-program" key={program.id}><div>
        <span className="tag">{program.kind === 'stamps' ? 'Carte à tampons' : 'Carte à points'}</span><h3>{program.name}</h3>
        <p>{program.kind === 'stamps' ? 'Cumulez des tampons à chaque achat éligible.' : '1 point par tranche de ' + (program.spend_minor / 100).toFixed(2) + ' MAD.'}</p>
        {program.rewards.map(reward => <small key={reward.id}>{reward.name} · {reward.cost} {units(program.kind)}</small>)}
      </div><Button disabled={working} onClick={() => join(program.id)}>Obtenir ma carte <Forward/></Button></section>) : <Empty>Le commerce prépare son programme de fidélité.</Empty>}
    </>}
  </main>
}

export function Wallet({ id, toast }) {
  const appleBadge = import.meta.env.VITE_APPLE_WALLET_BADGE_URL
  const { data, error } = useData(id ? '/customer/cards/' + id : '/customer/cards', 0, 4000)
  const { data: wallets } = useData('/wallet/status')
  const [busy, setBusy] = useState(false)
  async function add(provider) {
    setBusy(true)
    try {
      const output = await api('/customer/cards/' + id + '/wallet/' + provider, 'POST')
      if (output instanceof Blob) {
        const url = URL.createObjectURL(output)
        const link = document.createElement('a')
        link.href = url
        link.download = 'fidelosh.pkpass'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
      } else if (output.url) location.assign(output.url)
      else toast(output.message)
    } catch (error) {
      toast(error.message, true)
    } finally {
      setBusy(false)
    }
  }
  return <main className={id ? 'narrow wallet-detail' : 'page'}>
    {id && <Back href="/wallet">Mon portefeuille</Back>}
    <Heading title={id ? data?.card.business ?? 'Ma carte' : 'Mon portefeuille'}>{id ? data?.card.program : 'Retrouvez vos cartes de fidélité et leurs récompenses.'}</Heading>
    <ErrorNote error={error}/>
    {!data && !error && <Loading/>}
    {data && (id ? <>
      <LoyaltyCard card={data.card} rewards={data.rewards} showQR/>
      {(!data.card.business_active || !data.card.program_active) && <ErrorNote error="Ce programme est indisponible."/>}
      {data.card.business_active && data.card.program_active && <div className="actions wallet-buttons">
        {wallets?.apple === 'live' && <button className="wallet-badge" onClick={() => add('apple')} disabled={busy}>{appleBadge ? <img src={appleBadge} alt="Ajouter à Apple Wallet"/> : "Ajouter à Apple Wallet"}</button>}
        {wallets?.google === 'live' && <button className="wallet-badge" onClick={() => add('google')} disabled={busy}><img src={googleBadge} alt="Ajouter à Google Wallet"/></button>}
        {wallets?.google === 'mock' && <Button variant="secondary" onClick={() => add('google')} disabled={busy}>Google Wallet · démo</Button>}
      </div>}
      <section className="panel"><h2>Récompenses</h2>{data.rewards.map(reward => <div className="reward-row" key={reward.id}>
        <Gift size={18}/><div><strong>{reward.name}</strong><small>{reward.cost} {units(data.card.kind)}</small></div>
        <span className={data.card.balance >= reward.cost ? 'tag' : 'muted'}>{data.card.balance >= reward.cost ? 'À utiliser en caisse' : 'À débloquer'}</span>
      </div>)}</section>
      <section className="panel"><h2>Historique</h2><Transactions items={data.history} detailed/></section>
    </> : data.length ? <div className="wallet-grid">{data.map(card => <a className="wallet-link" key={card.id} href={'/wallet/' + card.id} aria-label={'Voir la carte ' + card.business + ' · ' + card.program}><LoyaltyCard card={card} rewards={card.rewards}/><span>Voir la carte <ChevronRight size={16}/></span></a>)}</div> : <Empty>Scannez le QR code d’un commerce partenaire pour obtenir votre première carte.</Empty>)}
  </main>
}
