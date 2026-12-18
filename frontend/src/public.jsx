import { useData } from './use-data.js'
import { useEffect, useState } from 'react'
import googleBadge from './assets/google-wallet-fr.svg'
import { ChevronRight, Coffee, Gift, QrCode, Wallet as WalletIcon } from 'lucide-react'
import { api, categories, home, pointsRule, units } from './api.js'
import { CustomerReceipts } from './receipts.jsx'
import { Back, Button, Empty, ErrorNote, Field, Forward, Heading, Loading, LoyaltyCard, Select, Transactions } from './components.jsx'

function LoyaltyPreview() {
  return (
    <div className="sample-card">
      <div>
        <span className="merchant-logo"><Coffee size={24} aria-hidden="true"/></span>
        <span><b>Maison Moka</b><small>Carte à tampons</small></span>
      </div>
      <strong>7 <small>sur 9 tampons</small></strong>
      <div className="stamp-grid" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <span className={i < 7 ? 'stamped' : ''} key={i}>{i < 7 ? '✓' : i + 1}</span>
        ))}
      </div>
      <small><Gift size={16} strokeWidth={1.5} aria-hidden="true"/> Café offert au 9ᵉ tampon</small>
    </div>
  )
}

export function AuthPage({ mode }) {
  return (
    <main className="auth-page">
      <aside className="auth-showcase" aria-label="Exemple de carte de fidélité"><LoyaltyPreview/></aside>
      <Auth mode={mode}/>
    </main>
  )
}

export function Landing({ user }) {
  return (
    <main className="landing">
      <section className="hero">
        <div>
          <h1>Votre carte de fidélité, sans appli</h1>
          <p>Vos clients scannent le QR du commerce, retrouvent leur carte et cumulent des points ou des tampons à chaque visite.</p>
          <div className="actions">
            <a className="button hero-primary lg" href={user ? home(user) : '/register'}>
              {user ? 'Ouvrir mon espace' : 'Créer mon programme'} <Forward/>
            </a>
            {!user && (
              <a className="button hero-secondary lg" href="/login">
                Se connecter
              </a>
            )}
          </div>
        </div>
        <div className="hero-card"><LoyaltyPreview/></div>
      </section>
      <section className="benefits" aria-label="Fonctionnement">
        <div>
          <QrCode size={18} strokeWidth={1.5} aria-hidden="true"/>
          <strong>Un QR code à afficher</strong>
          <p>Vos clients s’inscrivent depuis leur navigateur, sans rien installer.</p>
        </div>
        <div>
          <Gift size={18} strokeWidth={1.5} aria-hidden="true"/>
          <strong>Des récompenses sur-mesure</strong>
          <p>Choisissez un programme à points ou à tampons adapté à vos habitudes d’achat.</p>
        </div>
        <div>
          <WalletIcon size={18} strokeWidth={1.5} aria-hidden="true"/>
          <strong>Une carte toujours à portée</strong>
          <p>Vos clients retrouvent leur carte et leur solde à chaque visite.</p>
        </div>
      </section>
    </main>
  )
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"/>
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24z"/>
      <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.1z"/>
      <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.27 6.62l4 3.1C6.22 6.87 8.87 4.76 12 4.76z"/>
    </svg>
  )
}

export function Auth({ mode, slug, selectedProgram, receiptEnabled }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [googleNotice, setGoogleNotice] = useState(false)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const merchant = mode === 'register' && !slug
  const register = mode === 'register'
  const login = mode === 'login'
  const labels = { customer: 'Client', merchant: 'Marchand', admin: 'Super administrateur' }
  const { data: demo, error: demoError } = useData(login ? '/auth/demo' : null)
  const demoAccounts = demo?.accounts?.filter(account => !slug || account.role === 'customer') ?? []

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
        window.location.assign('/wallet/' + card.id + (receiptEnabled ? '#tickets' : ''))
      } else if (merchant) window.location.assign('/dashboard/qr')
      else window.location.assign(slug && account.role === 'customer' ? '/b/' + slug : home(account))
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }

  const title = merchant ? 'Créer mon espace commerce' : register ? 'Créer mon compte' : 'Connexion'

  return (
    <section className="auth panel">
      <Heading title={title}>
        {slug && (register
          ? 'Créez votre compte client pour accéder au programme de fidélité.'
          : 'Connectez-vous à votre compte client pour accéder au programme de fidélité.')}
      </Heading>
      {!merchant && (
        <>
          <Button type="button" variant="secondary" className="auth-google" disabled={busy} onClick={() => setGoogleNotice(true)}>
            <GoogleMark/> Continuer avec Google
          </Button>
          {googleNotice && <p className="auth-notice" role="status">Connexion Google bientôt disponible.</p>}
          <div className="auth-divider" aria-hidden="true"><span>ou</span></div>
        </>
      )}
      <form className="form" onSubmit={submit}>
        {register && <Field label="Nom complet" name="name" autoComplete="name" required minLength={2}/>}
        <Field
          label="Adresse e-mail"
          name="email"
          type="email"
          autoComplete="email"
          required
          {...(login ? { value: loginEmail, onChange: event => setLoginEmail(event.target.value) } : {})}
        />
        <Field
          label="Mot de passe"
          name="password"
          type="password"
          required
          minLength={10}
          autoComplete={login ? 'current-password' : 'new-password'}
          {...(login ? { value: loginPassword, onChange: event => setLoginPassword(event.target.value) } : {})}
        />
        {merchant && (
          <>
            <Field label="Nom du commerce" name="business" required minLength={2}/>
            <Select label="Catégorie" name="category">
              {categories.map(item => <option key={item}>{item}</option>)}
            </Select>
          </>
        )}
        <ErrorNote error={error}/>
        <Button className="auth-submit" disabled={busy}>
          {busy ? 'En cours…' : title} <Forward/>
        </Button>
      </form>
      {demoError && (
        <ErrorNote error="Impossible de charger les comptes de démonstration. Réessayez en actualisant la page."/>
      )}
      {demoAccounts.length > 0 && (
        <div className="demo-login">
          <p>Comptes de démonstration</p>
          <div className="demo-roles">
            {demoAccounts.map(account => (
              <Button
                key={account.role}
                type="button"
                variant="secondary"
                pill
                onClick={() => fillDemoCredentials(account)}
                disabled={busy}
              >
                {labels[account.role] || account.role}
              </Button>
            ))}
          </div>
        </div>
      )}
      <p className="auth-switch">
        {register ? 'Déjà un compte ? ' : 'Nouveau sur Fidelosh ? '}
        <a href={slug ? '/b/' + slug + (register ? '/login' : '/register') + (selectedProgram ? '?programme=' + selectedProgram : '') : register ? '/login' : '/register'}>
          {register ? 'Se connecter' : 'Créer un compte'}
        </a>
      </p>
    </section>
  )
}

export function BusinessPublic({ slug, action, user }) {
  const { data, error } = useData('/public/' + slug)
  const selected = new URLSearchParams(location.search).get('programme')
  const [failure, setFailure] = useState('')
  const [working, setWorking] = useState(false)
  const cardPath = data?.cardId ? '/wallet/' + data.cardId + (data.cardKind === 'points' ? '#tickets' : '') : null
  useEffect(() => {
    if (cardPath) window.location.replace(cardPath)
  }, [cardPath])

  async function join(id) {
    if (!user) return window.location.assign('/b/' + slug + '/register?programme=' + id)
    if (user.role !== 'customer') return setFailure('Connectez-vous avec un compte client pour obtenir une carte.')
    setWorking(true)
    setFailure('')
    try {
      const card = await api('/public/' + slug + '/join', 'POST', { programId: id })
      window.location.assign('/wallet/' + card.id + (programs.find(program => program.id === id)?.kind === 'points' ? '#tickets' : ''))
    } catch (err) {
      setFailure(err.message)
      setWorking(false)
    }
  }

  if (error) return <main className="narrow"><ErrorNote error={error}/></main>
  if (!data) return <main className="narrow"><Loading/></main>
  const { business, programs } = data

  return (
    <main className="narrow merchant-public" style={{ '--merchant': business.color }}>
      <div className="public-brand">
        <span className="merchant-logo">
          {business.logo ? <img src={business.logo} alt={business.name}/> : <Coffee/>}
        </span>
        <Heading kicker={business.category} title={business.name}>
          {business.description}
        </Heading>
      </div>

      {!user ? (
        <Auth mode={action === 'register' ? 'register' : 'login'} slug={slug} selectedProgram={selected}
          receiptEnabled={programs.some(program => program.id === selected && program.kind === 'points')}/>
      ) : cardPath ? (
        <a className="button primary" href={cardPath}>Voir ma carte <Forward/></a>
      ) : (
        <>
          <h2>Programmes de fidélité</h2>
          <ErrorNote error={failure}/>
          {programs.length ? (
            programs.map(program => (
              <section className="panel public-program" key={program.id}>
                <div>
                  <span className="tag">
                    {program.kind === 'stamps' ? 'Carte à tampons' : 'Carte à points'}
                  </span>
                  <h3>{program.name}</h3>
                  <p>
                    {program.kind === 'stamps'
                      ? 'Cumulez des tampons à chaque passage éligible en caisse.'
                      : pointsRule(program) + '.'}
                  </p>
                  {program.rewards.map(reward => (
                    <small key={reward.id} className="program-reward">
                      <Gift size={16} aria-hidden="true"/> {reward.name} · {reward.cost} {units(program.kind)}
                    </small>
                  ))}
                </div>
                <Button pill disabled={working} onClick={() => join(program.id)}>
                  {program.kind === 'points' ? 'Ajouter un ticket' : 'Obtenir ma carte'} <Forward/>
                </Button>
              </section>
            ))
          ) : (
            <Empty>Le commerce prépare son premier programme de fidélité.</Empty>
          )}
        </>
      )}
    </main>
  )
}

export function Wallet({ id, toast }) {
  const appleBadge = import.meta.env.VITE_APPLE_WALLET_BADGE_URL
  const { data, error } = useData(id ? '/customer/cards/' + id : '/customer/cards', 0, 4000)
  const { data: wallets } = useData(id ? '/wallet/status' : null)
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
    } catch (err) {
      toast(err.message, true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={id ? 'page wallet-detail' : 'page wallet-home'}>
      {id && <Back href="/wallet">Mon portefeuille</Back>}
      <Heading title={id ? data?.card.business ?? 'Ma carte' : 'Mon portefeuille'}>
        {id ? data?.card.program : 'Retrouvez vos cartes de fidélité et leurs récompenses à portée de main.'}
      </Heading>
      <ErrorNote error={error}/>
      {!data && !error && <Loading/>}
      {data && (id ? (
        <div className="wallet-detail-grid">
          <div className="wallet-card-column">
          <LoyaltyCard card={data.card} rewards={data.card.archived_at ? [] : data.rewards}
            showQR={!data.card.archived_at && data.card.business_active && data.card.program_active}/>
          {data.card.kind === 'points' && data.card.program_active && data.card.business_active && (
            <p className="muted">{pointsRule(data.card)}</p>
          )}
          {data.card.archived_at ? (
            <p className="panel">Cette ancienne carte est archivée. Son solde et son historique restent consultables.</p>
          ) : (!data.card.business_active || !data.card.program_active) && (
            <ErrorNote error="Ce programme est actuellement suspendu ou désactivé."/>
          )}
          {data.card.business_active && data.card.program_active && (
            <div className="actions wallet-buttons">
              {wallets?.apple === 'live' && (
                <button className="wallet-badge" onClick={() => add('apple')} disabled={busy}>
                  {appleBadge ? <img src={appleBadge} alt="Ajouter à Apple Wallet"/> : "Ajouter à Apple Wallet"}
                </button>
              )}
              {wallets?.google === 'live' && (
                <button className="wallet-badge" onClick={() => add('google')} disabled={busy}>
                  <img src={googleBadge} alt="Ajouter à Google Wallet"/>
                </button>
              )}
              {wallets?.google === 'mock' && (
                <Button variant="secondary" pill onClick={() => add('google')} disabled={busy}>
                  Google Wallet · Démo
                </Button>
              )}
            </div>
          )}
          </div>
          <div className="wallet-information">
          {data.card.kind === 'points' && (
            <CustomerReceipts card={id} canSubmit={!data.card.archived_at && data.card.business_active && data.card.program_active}/>
          )}
          {!data.card.archived_at && <section className="panel">
            <h2>Récompenses du programme</h2>
            {data.rewards.length ? data.rewards.map(reward => (
              <div className="reward-row" key={reward.id}>
                <Gift size={18} style={{ color: 'var(--accent)' }}/>
                <div>
                  <strong>{reward.name}</strong>
                  <small>{reward.cost} {units(data.card.kind)}</small>
                </div>
                <span className={data.card.balance >= reward.cost ? 'tag' : 'muted'}>
                  {data.card.balance >= reward.cost ? 'Prêt à utiliser' : 'À débloquer'}
                </span>
              </div>
            )) : <Empty>Aucune récompense disponible pour ce programme.</Empty>}
          </section>}
          <section className="panel">
            <h2>Historique des transactions</h2>
            <Transactions items={data.history} detailed/>
          </section>
          {data.archives?.length > 0 && (
            <details className="panel">
              <summary>Anciennes cartes de ce commerce</summary>
              {data.archives.map(card => (
                <div className="reward-row" key={card.id}>
                  <strong>{card.program}</strong>
                  <small>{card.balance} {units(card.kind)}</small>
                  <a className="button secondary" href={'/wallet/' + card.id}>Voir l’historique</a>
                </div>
              ))}
            </details>
          )}
          </div>
        </div>
      ) : data.length ? (
        <div className="wallet-grid">
          {data.map(card => (
            <a className="wallet-link" key={card.id} href={'/wallet/' + card.id} aria-label={'Voir la carte ' + card.business + ' · ' + card.program}>
              <LoyaltyCard card={card} rewards={card.rewards}/>
              <span>Voir les détails de la carte <ChevronRight size={16}/></span>
            </a>
          ))}
        </div>
      ) : (
        <Empty>Scannez le QR code d’un commerce partenaire pour obtenir votre première carte.</Empty>
      ))}
    </main>
  )
}
