import { useData } from './use-data.js'
import { useEffect, useRef, useState } from 'react'
import {
  Building2,
  Camera,
  ChevronDown,
  Download,
  Gift,
  LayoutDashboard,
  List,
  Palette,
  QrCode,
  ReceiptText,
  Settings,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react'
import { api, categories, date, pointsRule, units } from './api.js'
import { MerchantReceipts } from './receipts.jsx'
import {
  Brand,
  Button,
  ConfirmDialog,
  Empty,
  ErrorNote,
  External,
  Field,
  Heading,
  ListControls,
  Loading,
  Pagination,
  PageHeader,
  Select,
  StatCard,
  Transactions,
} from './components.jsx'

const links = [
  ['overview', 'Vue d’ensemble', LayoutDashboard],
  ['programs', 'Programmes', Ticket],
  ['customers', 'Clients', Users],
  ['transactions', 'Transactions', List],
  ['receipts', 'Tickets de caisse', ReceiptText],
  ['rewards', 'Récompenses', Gift],
  ['scanner', 'Scanner QR', QrCode],
  ['qr', 'QR du commerce', QrCode],
  ['branding', 'Identité visuelle', Palette],
  ['integrations', 'Intégrations Wallet', Wallet],
  ['settings', 'Paramètres', Settings],
]

const navigationGroups = [
  ['Activité', ['overview', 'scanner', 'customers', 'transactions', 'receipts']],
  ['Fidélité', ['programs', 'rewards']],
  ['Configuration', ['qr', 'branding', 'integrations', 'settings']],
]

const sectionDescriptions = {
  overview: 'Suivez les inscriptions, les visites et les récompenses de votre commerce.',
  programs: 'Définissez comment vos clients gagnent des points ou des tampons.',
  rewards: 'Gérez les avantages et leurs seuils de déblocage.',
  customers: 'Retrouvez les clients inscrits à vos programmes.',
  transactions: 'Consultez les crédits et les récompenses utilisées.',
  receipts: 'Vérifiez les tickets envoyés par les clients et validez les points de fidélité.',
  scanner: 'Scannez une carte client ou saisissez son code de secours.',
  qr: 'Affichez le QR que vos clients scannent pour accéder à la page publique du commerce.',
  branding: 'Personnalisez la page publique et les cartes de chaque commerce.',
  integrations: 'Consultez les intégrations Wallet disponibles pour votre commerce.',
  settings: 'Gérez les informations et les liens publics de vos commerces.',
}

const labels = {
  customers: 'Clients inscrits',
  active: 'Membres actifs',
  distributed: 'Points attribués',
  redeemed: 'Récompenses utilisées',
  new_customers: 'Nouveaux membres',
  returning: 'Clients fidèles',
  merchants: 'Commerçants',
  businesses: 'Commerces actifs',
  cards: 'Cartes émises',
  transactions: 'Transactions',
}

function Metrics({ metrics }) {
  return (
    <div className="metrics">
      {Object.entries(metrics).map(([key, count]) => (
        <StatCard key={key} label={labels[key] ?? key} value={count}/>
      ))}
    </div>
  )
}

function Overview({ base }) {
  const { data, error } = useData(base + '/dashboard')
  if (error) return <ErrorNote error={error}/>
  if (!data) return <Loading/>
  const maximum = Math.max(1, ...data.activity.map(day => day.total))
  const latestActiveDay = data.activity.findLast(day => day.total > 0)?.day

  return (
    <>
      <Metrics metrics={data.metrics}/>
      <div className="overview-grid">
        <section className="panel">
          <h2>Activité récente</h2>
          <p className="muted">Transactions des 7 derniers jours</p>
          {latestActiveDay ? <div className="bars">
            {data.activity.map(day => (
              <div key={day.day}>
                <div>
                  <span
                    title={day.total + ' transactions'}
                    aria-hidden="true"
                    data-latest={day.day === latestActiveDay}
                    style={{ height: (100 * day.total) / maximum + '%' }}
                  />
                </div>
                <small aria-label={day.day + ' · ' + day.total + ' transactions'}>{day.day.slice(8)}/{day.day.slice(5, 7)}</small>
              </div>
            ))}
          </div> : <Empty>Aucune transaction sur cette période.</Empty>}
        </section>
        <section className="panel">
          <h2>Dernières transactions</h2>
          <Transactions items={data.recent}/>
        </section>
      </div>
    </>
  )
}

function Listing({ base, section }) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('newest')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const path = base + '/' + section + '?' + new URLSearchParams({ q, sort, filter, page })
  const { data, error } = useData(path, 150)
  const reset = setter => value => { setter(value); setPage(1) }

  return (
    <section className="panel">
      <ListControls
        q={q}
        setQ={reset(setQ)}
        sort={sort}
        setSort={reset(setSort)}
        filter={filter}
        setFilter={section === 'transactions' ? reset(setFilter) : undefined}
      />
      <ErrorNote error={error}/>
      {!data && !error && <Loading/>}
      {data && (
        <>
          {section === 'transactions' ? (
            <Transactions items={data.items}/>
          ) : data.items.length ? (
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Liste des clients">
              <table>
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>E-mail</th>
                    <th>Cartes</th>
                    <th>Date d’inscription</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map(item => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 600 }}>{item.name}</td>
                      <td>{item.email}</td>
                      <td><span className="tag">{item.cards} carte(s)</span></td>
                      <td>{date(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Aucun client trouvé.</Empty>
          )}
          <Pagination page={page} setPage={setPage} next={data.next}/>
        </>
      )}
    </section>
  )
}

function useAction(toast, reload) {
  const [busy, setBusy] = useState(false)
  return [
    busy,
    async (event, action, message, reset = false) => {
      event.preventDefault()
      const form = event.currentTarget
      setBusy(true)
      try {
        await action(Object.fromEntries(new FormData(form)))
        if (reset) form.reset()
        toast(message)
        reload?.()
      } catch (err) {
        toast(err.message, true)
      } finally {
        setBusy(false)
      }
    },
  ]
}

function PointsFields({ program }) {
  return <>
    <Field label="Points gagnés par tranche" name="pointsPerSpend" type="number" min="1" max="10000"
      step="1" defaultValue={program?.points_per_spend ?? 1} required/>
    <Field label="Montant de la tranche en DH" name="rate" type="number" min=".01" max="10000"
      step=".01" defaultValue={program ? program.spend_minor / 100 : 10} required/>
  </>
}

function Programs({ base, businessId, rewardsOnly, toast, reload }) {
  const { data: programs, error } = useData(base + '/programs')
  const [kind, setKind] = useState('stamps')
  const [busy, submit] = useAction(toast, reload)

  return (
    <>
      <ErrorNote error={error}/>
      {!programs && !error && <Loading/>}
      {!rewardsOnly && businessId && (
        <section className="panel">
          <h2>Créer un nouveau programme</h2>
          <form
            className="form form-grid"
            onSubmit={event =>
              submit(
                event,
                fields =>
                  api(base + '/programs', 'POST', {
                    ...fields,
                    businessId,
                    spendMinor: kind === 'stamps' ? 1 : Math.round(Number(fields.rate) * 100),
                    pointsPerSpend: kind === 'stamps' ? 1 : Number(fields.pointsPerSpend),
                    cost: Number(fields.cost),
                  }),
                'Programme créé avec succès.',
                true
              )
            }
          >
            <Field label="Nom du programme" name="name" minLength={2} required/>
            <Select label="Type de fidélité" name="kind" value={kind} onChange={event => setKind(event.target.value)}>
              <option value="stamps">Tampons de passage</option>
              <option value="points">Points sur dépenses</option>
            </Select>
            {kind === 'points' && <PointsFields/>}
            <Field label="Première récompense" name="reward" minLength={2} required/>
            <Field label="Seuil de déblocage" name="cost" type="number" min="1" required/>
            <Button pill disabled={busy}>Créer le programme</Button>
          </form>
        </section>
      )}
      {programs?.length === 0 && <Empty>Aucun programme de fidélité configuré.</Empty>}
      {programs?.map(item => (
        <section className="panel" key={item.id}>
          <div className="section-title">
            <div>
              <span className="tag">{item.business} · {units(item.kind)}</span>
              <h2>{item.name}</h2>
              {item.kind === 'points' && <p className="muted">{pointsRule(item)}</p>}
            </div>
            <span className={'tag ' + (item.active ? '' : 'neutral')}>
              {item.active ? 'Actif' : 'Désactivé'}
            </span>
          </div>

          {item.rewards.map(reward =>
            rewardsOnly ? (
              <details key={reward.id} style={{ marginBlock: '0.5rem' }}>
                <summary>{reward.name} · {reward.cost} {units(item.kind)}</summary>
                <form
                  className="form form-grid"
                  onSubmit={event =>
                    submit(
                      event,
                      fields =>
                        api(base + '/programs/' + item.id + '/rewards/' + reward.id, 'PATCH', {
                          name: fields.name,
                          cost: Number(fields.cost),
                        }),
                      'Récompense mise à jour.'
                    )
                  }
                >
                  <Field label="Nom de la récompense" name="name" defaultValue={reward.name} minLength={2} required/>
                  <Field label="Seuil requis" name="cost" type="number" min="1" defaultValue={reward.cost} required/>
                  <Button pill disabled={busy}>Modifier la récompense</Button>
                </form>
              </details>
            ) : (
              <div className="reward-row" key={reward.id}>
                <Gift size={18} style={{ color: 'var(--accent)' }}/>
                <strong>{reward.name}</strong>
                <small>{reward.cost} {units(item.kind)}</small>
              </div>
            )
          )}

          {rewardsOnly ? (
            <form
              className="form form-grid"
              onSubmit={event =>
                submit(
                  event,
                  fields =>
                    api(base + '/programs/' + item.id + '/rewards', 'POST', {
                      name: fields.name,
                      cost: Number(fields.cost),
                    }),
                  'Récompense ajoutée.',
                  true
                )
              }
            >
              <Field label="Nom de la récompense" name="name" minLength={2} required/>
              <Field label="Seuil" name="cost" type="number" min="1" required/>
              <Button pill disabled={busy}>Ajouter la récompense</Button>
            </form>
          ) : (
            <details style={{ marginBlockStart: '1rem' }}>
              <summary>Modifier les paramètres du programme</summary>
              <form
                className="form form-grid"
                onSubmit={event =>
                  submit(
                    event,
                    fields =>
                      api(base + '/programs/' + item.id, 'PATCH', {
                        name: fields.name,
                        active: fields.active === 'true',
                        spendMinor: item.kind === 'stamps' ? 1 : Math.round(Number(fields.rate) * 100),
                        pointsPerSpend: item.kind === 'stamps' ? 1 : Number(fields.pointsPerSpend),
                      }),
                    'Programme mis à jour.'
                  )
                }
              >
                <Field label="Nom du programme" name="name" defaultValue={item.name} minLength={2} required/>
                <Select label="Statut" name="active" defaultValue={String(item.active)}>
                  <option value="true">Actif</option>
                  <option value="false">Désactivé</option>
                </Select>
                {item.kind === 'points' && <PointsFields program={item}/>}
                <Button pill disabled={busy}>Enregistrer les modifications</Button>
              </form>
            </details>
          )}
        </section>
      ))}
    </>
  )
}

function BusinessForm({ item, action, busy }) {
  return (
    <form className="form form-grid" onSubmit={action}>
      <Field label="Nom du commerce" name="name" defaultValue={item?.name} minLength={2} required/>
      <Select label="Catégorie" name="category" defaultValue={item?.category}>
        {categories.map(value => <option key={value}>{value}</option>)}
      </Select>
      <Field label="URL HTTPS du logo" name="logo" type="url" defaultValue={item?.logo ?? ''}/>
      <Field label="Couleur principale de la carte" name="color" type="color" defaultValue={item?.color ?? '#087755'}/>
      <label className="field span-2">
        Description publique
        <textarea name="description" maxLength={500} defaultValue={item?.description} placeholder="Présentation courte de votre établissement..."/>
      </label>
      <Button pill disabled={busy}>{item ? 'Enregistrer les modifications' : 'Ajouter le commerce'}</Button>
    </form>
  )
}

function Branding({ base, toast, reload, settings }) {
  const { data, error } = useData(base + '/businesses')
  const [busy, submit] = useAction(toast, reload)
  const payload = fields => ({ ...fields, logo: fields.logo || null })

  return (
    <>
      <ErrorNote error={error}/>
      {!data && !error && <Loading/>}
      {data?.map(item => (
        <section className="panel" key={item.id}>
          <div className="section-title">
            <div>
              <span className="tag">{item.active ? 'Actif' : 'Suspendu'}</span>
              <h2>{item.name}</h2>
            </div>
            <div className="actions">
              <a className="button secondary pill sm" href={'/b/' + item.slug} target="_blank" rel="noreferrer">
                Page publique <External/>
              </a>
              <a className="button secondary pill sm" href={'/api' + base + '/businesses/' + item.id + '/qr'} download>
                <QrCode size={16}/> Télécharger QR
              </a>
            </div>
          </div>
          {settings ? (
            <Field label="Lien d’accès public" readOnly value={location.origin + '/b/' + item.slug}/>
          ) : (
            <BusinessForm
              item={item}
              busy={busy}
              action={event =>
                submit(
                  event,
                  fields => api(base + '/businesses/' + item.id, 'PATCH', payload(fields)),
                  'Identité visuelle mise à jour.'
                )
              }
            />
          )}
        </section>
      ))}
      {settings && (
        <section className="panel">
          <h2>Ajouter un nouveau commerce</h2>
          <BusinessForm
            busy={busy}
            action={event =>
              submit(
                event,
                fields => api(base + '/businesses', 'POST', payload(fields)),
                'Commerce ajouté avec succès.',
                true
              )
            }
          />
        </section>
      )}
    </>
  )
}

function BusinessQR({ base }) {
  const { data, error } = useData(base + '/businesses')
  if (error) return <ErrorNote error={error}/>
  if (!data) return <Loading/>
  if (!data.length) return <Empty>Ajoutez un commerce dans Paramètres pour obtenir son QR.</Empty>
  return data.map(business => <BusinessQRCard key={business.id} business={business} base={base}/>)
}

function BusinessQRCard({ business, base }) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const download = '/api' + base + '/businesses/' + business.id + '/qr'
  const preview = download + '?view=inline'

  return (
    <section className="panel business-qr">
      <div className="business-qr-preview">
        {failed ? (
          <div className="stack">
            <ErrorNote error="Impossible de charger le QR du commerce."/>
            <Button type="button" variant="secondary" onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>Réessayer</Button>
          </div>
        ) : (
          <img src={preview + '&retry=' + attempt} width="512" height="512"
            alt={'QR de la page publique de ' + business.name} onError={() => setFailed(true)}/>
        )}
      </div>
      <div className="stack business-qr-details">
        <div>
          <h2>{business.name}</h2>
          {business.active ? (
            <p className="muted">Affichez ce QR au comptoir pour que vos clients puissent le scanner.</p>
          ) : (
            <ErrorNote error="Ce commerce est suspendu. Sa page est indisponible pour les clients."/>
          )}
        </div>
        <Field label="Lien de la page publique" type="url" readOnly value={business.public_url}/>
        <div className="actions">
          <a className="button primary" href={download} download><Download size={16} aria-hidden="true"/> Télécharger le QR</a>
          <a className="button secondary" href={preview} target="_blank" rel="noreferrer">Voir le QR <External/></a>
          <a className="button secondary" href={business.public_url} target="_blank" rel="noreferrer">Ouvrir la page publique <External/></a>
        </div>
      </div>
    </section>
  )
}

function Integrations() {
  const { data, error } = useData('/wallet/status')
  const modes = { live: 'Configuré & Actif', mock: 'Mode développement', disabled: 'Non configuré' }
  return (
    <section className="panel">
      <h2>Statut des cartes dématérialisées</h2>
      <p className="muted">État des connecteurs Apple Wallet et Google Wallet</p>
      <ErrorNote error={error}/>
      {!data && !error && <Loading/>}
      {data && (
        <div style={{ display: 'grid', gap: '0.75rem', marginBlockStart: '1rem' }}>
          {Object.entries(data).map(([id, mode]) => (
            <div className="reward-row" key={id}>
              <Wallet size={20} style={{ color: 'var(--primary)' }}/>
              <strong>{id === 'apple' ? 'Apple Wallet (.pkpass)' : 'Google Wallet Pass'}</strong>
              <span className={'tag ' + (mode === 'live' ? '' : 'neutral')}>{modes[mode]}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function Scanner({ base, toast }) {
  const [code, setCode] = useState('')
  const [match, setMatch] = useState(null)
  const [error, setError] = useState('')
  const [camera, setCamera] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState(null)
  const [amount, setAmount] = useState('')
  const busyRef = useRef(false)
  const lookupRef = useRef(null)
  const normalize = raw => raw.trim().replace(/^fidelosh:/, '')

  lookupRef.current = async raw => {
    const identifier = normalize(raw)
    setError('')
    setMatch(null)
    setConfirmation(null)
    setAmount('')
    setCode(identifier)
    if (!/^[\w-]{43}$/.test(identifier)) return setError('Ce QR code ne correspond pas à une carte Fidelosh valide.')
    try {
      const result = await api(base + '/scanner/' + identifier)
      setMatch(result)
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    if (!camera) return
    let current = true
    let reader
    let running = false
    let consumed = false
    const config = { fps: 10, qrbox: { width: 220, height: 220 } }
    async function start() {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode')
        if (!current) return
        reader = new Html5Qrcode('camera-preview', { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false })
        await reader.start(
          { facingMode: 'environment' },
          config,
          raw => {
            if (!current || consumed) return
            consumed = true
            setCamera(false)
            void lookupRef.current(raw)
          },
          () => {}
        )
        running = true
        if (!current) void reader.stop().catch(() => {})
      } catch {
        if (current) {
          setError('Caméra indisponible. Vérifiez les autorisations du navigateur ou saisissez le code manuellement.')
          setCamera(false)
        }
      }
    }
    void start()
    return () => {
      current = false
      if (running) void reader.stop().catch(() => {})
    }
  }, [camera])

  async function confirm() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const result = await api(base + '/scanner/' + match.card.code + '/transactions', 'POST', confirmation.body, confirmation.key)
      setMatch(prev => ({ ...prev, card: { ...prev.card, balance: result.balance } }))
      setConfirmation(null)
      setAmount('')
      toast('Transaction enregistrée avec succès.')
    } catch (err) {
      setError(err.message)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function review(body, label) {
    setError('')
    setConfirmation({ body, label, key: crypto.randomUUID() })
  }

  const stamp = match?.card.kind === 'stamps'

  return (
    <div className="scanner-layout">
      <section className="panel">
        <h2>Scanner de carte fidélité</h2>
        <Button pill onClick={() => setCamera(!camera)} disabled={busy}>
          {camera ? 'Désactiver la caméra' : 'Activer la caméra'} <Camera size={17}/>
        </Button>
        <div id="camera-preview" hidden={!camera}/>
        <form className="form scanner-form" onSubmit={event => { event.preventDefault(); void lookupRef.current(code) }}>
          <Field label="Code de la carte (manuel)" value={code} onChange={event => setCode(event.target.value)} disabled={busy} placeholder="Ex: fidelosh:abcd..." required/>
          <Button variant="secondary" pill disabled={busy}>Rechercher la carte</Button>
        </form>
        <ErrorNote error={error}/>
      </section>

      {match && (
        <section className="panel">
          <div className="section-title">
            <div>
              <small>{match.card.business}</small>
              <h2>{match.card.customer}</h2>
            </div>
            <span className="tag">{match.card.balance} {units(match.card.kind)}</span>
          </div>

          <form
            className="form"
            onSubmit={event => {
              event.preventDefault()
              review(
                { kind: 'earn', amount: stamp ? Number(amount) : Math.round(Number(amount) * 100) },
                stamp ? 'Ajouter ' + amount + ' tampon(s)' : 'Créditer un achat de ' + amount + ' MAD'
              )
            }}
          >
            <Field
              label={stamp ? 'Nombre de tampons à créditer' : 'Montant de l’achat en MAD'}
              type="number"
              value={amount}
              onChange={event => setAmount(event.target.value)}
              min={stamp ? '1' : '.01'}
              max={stamp ? 100 : 100000}
              step={stamp ? '1' : '.01'}
              required
              disabled={Boolean(confirmation)}
            />
            <Button pill disabled={Boolean(confirmation)}>Vérifier l’opération</Button>
          </form>

          <h3 style={{ marginBlockStart: '1.25rem' }}>Récompenses débloquables</h3>
          {match.rewards.map(reward => (
            <div className="reward-row" key={reward.id}>
              <div>
                <strong>{reward.name}</strong>
                <small>{reward.cost} {units(match.card.kind)}</small>
              </div>
              <Button
                variant="secondary"
                pill
                size="sm"
                disabled={Boolean(confirmation) || match.card.balance < reward.cost}
                onClick={() => review({ kind: 'redeem', rewardId: reward.id }, 'Valider « ' + reward.name + ' »')}
              >
                Utiliser en caisse
              </Button>
            </div>
          ))}

          {confirmation && (
            <div className="confirm">
              <strong>{confirmation.label}</strong>
              <div className="actions">
                <Button pill disabled={busy} onClick={confirm}>
                  {busy ? 'En cours…' : 'Confirmer la transaction'}
                </Button>
                <Button variant="secondary" pill disabled={busy} onClick={() => setConfirmation(null)}>
                  Annuler
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export function Dashboard({ tenants, section, toast }) {
  const tab = links.find(([key]) => key === section) ?? links[0]
  const [tenantId, setTenantId] = useState(
    () => tenants.find(item => item.id === sessionStorage.getItem('fidelosh.tenant'))?.id ?? tenants[0]?.id
  )
  const [version, setVersion] = useState(0)
  const reload = () => setVersion(value => value + 1)
  const base = '/tenants/' + tenantId
  const area = tab[0]
  const { data: businesses, error: businessesError } = useData(
    tenantId && area === 'programs' ? base + '/businesses' : null
  )
  const [selectedBusinessId, setSelectedBusinessId] = useState('')
  const businessId = businesses?.find(business => business.id === selectedBusinessId)?.id
    ?? businesses?.find(business => business.active)?.id
    ?? businesses?.[0]?.id

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <Brand/>
        <div className="workspace">
          <Building2 size={19} style={{ color: 'var(--primary)' }}/>
          <div>
            <small>Commerce actif</small>
            <select
              aria-label="Commerce actif"
              value={tenantId ?? ''}
              onChange={event => {
                sessionStorage.setItem('fidelosh.tenant', event.target.value)
                setTenantId(event.target.value)
              }}
            >
              {tenants.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
          <ChevronDown size={14}/>
        </div>
        {businesses?.length > 1 && (
          <Select label="Commerce du tableau de bord" value={businessId}
            onChange={event => setSelectedBusinessId(event.target.value)}>
            {businesses.map(business => <option key={business.id} value={business.id}>{business.name}</option>)}
          </Select>
        )}
        <nav className="workspace-nav" aria-label="Espace commerce">
          {navigationGroups.map(([label, keys]) => (
            <div className="workspace-nav-group" key={label}>
              <p>{label}</p>
              {keys.map(key => {
                const [, title, Icon] = links.find(item => item[0] === key)
                return <a key={key} href={'/dashboard/' + key} aria-current={key === area ? 'page' : undefined}>
                  <Icon size={18} aria-hidden="true"/><span>{title}</span>
                </a>
              })}
            </div>
          ))}
        </nav>
        <div className="workspace-mobile">
          <Select label="Navigation du commerce" value={area}
            onChange={event => window.location.assign('/dashboard/' + event.target.value)}>
            {navigationGroups.map(([label, keys]) => <optgroup key={label} label={label}>
              {keys.map(key => <option key={key} value={key}>{links.find(item => item[0] === key)[1]}</option>)}
            </optgroup>)}
          </Select>
        </div>
      </aside>

      <main className="dashboard-content">
        <PageHeader title={tab[1]} description={sectionDescriptions[area]}
          actions={tenantId && area === 'overview' && <div className="actions">
            <a className="button secondary" href="/dashboard/qr">QR du commerce</a>
            <a className="button primary" href="/dashboard/scanner"><QrCode size={18}/> Scanner une carte</a>
          </div>}/>

        {!tenantId ? (
          <Empty>Aucun espace commerce associé à ce compte utilisateur.</Empty>
        ) : (
          <div className="stack" key={area + ':' + tenantId + ':' + version}>
            {area === 'overview' && <Overview base={base}/>}
            {area === 'qr' && <BusinessQR base={base}/>}
            {area === 'receipts' && <MerchantReceipts key={businessId} base={base} business={businessId} toast={toast}/>}
            {['customers', 'transactions'].includes(area) && <Listing base={base} section={area}/>}
            {['programs', 'rewards'].includes(area) && (
              <>
                <ErrorNote error={businessesError}/>
                <Programs base={base} businessId={businessId} rewardsOnly={area === 'rewards'} toast={toast} reload={reload}/>
              </>
            )}
            {['branding', 'settings'].includes(area) && (
              <Branding base={base} settings={area === 'settings'} toast={toast} reload={reload}/>
            )}
            {area === 'scanner' && <Scanner base={base} toast={toast}/>}
            {area === 'integrations' && <Integrations/>}
          </div>
        )}
      </main>
    </div>
  )
}

export function Admin({ toast }) {
  const [version, setVersion] = useState(0)
  const [area, setArea] = useState('businesses')
  const { data, error } = useData('/admin?v=' + version)
  const [busy, submit] = useAction(toast, () => setVersion(value => value + 1))
  const [confirmation, setConfirmation] = useState(null)
  const [confirmError, setConfirmError] = useState('')
  const [confirmBusy, setConfirmBusy] = useState(false)

  function update(event, path, body) {
    void submit(event, () => api('/admin/' + path, 'PATCH', body), 'Modification enregistrée.')
  }

  function changeStatus(event, item, kind) {
    event.preventDefault()
    const path = kind + '/' + item.id
    if (!item.active) {
      update(event, path, { active: true })
      return
    }
    setConfirmError('')
    setConfirmation({ path, item, business: kind === 'businesses' })
  }

  async function confirmStatus(event) {
    event.preventDefault()
    setConfirmBusy(true)
    setConfirmError('')
    try {
      await api('/admin/' + confirmation.path, 'PATCH', { active: false })
      setConfirmation(null)
      setVersion(value => value + 1)
      toast('Modification enregistrée.')
    } catch (err) {
      setConfirmError(err.message)
    } finally {
      setConfirmBusy(false)
    }
  }

  const adminTabs = [
    { id: 'businesses', label: 'Commerces' },
    { id: 'users', label: 'Utilisateurs' },
    { id: 'plans', label: 'Abonnements' },
    { id: 'logs', label: 'Journal d’audit' },
  ]

  return (
    <main className="page admin-page stack">
      <Heading title="Administration Fidelosh">Gérez les commerces, les comptes et les abonnements.</Heading>
      <ErrorNote error={error}/>
      {!data && !error && <Loading/>}
      {data && (
        <>
          <Metrics metrics={data.metrics}/>
          <nav className="tabs admin-tabs" aria-label="Sections d’administration">
            {adminTabs.map(tab => (
              <Button
                key={tab.id}
                variant="quiet"
                aria-pressed={area === tab.id}
                onClick={() => setArea(tab.id)}
              >
                {tab.label}
              </Button>
            ))}
          </nav>

          <section className="panel">
            {area === 'businesses' && (
              <>
                <h2>Gestion des commerces</h2>
                {data.businesses.length === 0 && <Empty>Aucun commerce enregistré.</Empty>}
                {data.businesses.map(item => (
                  <div className="admin-row" key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      <small>{item.email}</small>
                      <small className={item.active ? 'positive' : 'muted'}>
                        ● {item.active ? 'Actif' : 'Suspendu'}
                      </small>
                    </div>
                    <form
                      className="actions"
                      onSubmit={event =>
                        update(event, 'businesses/' + item.id, {
                          plan: new FormData(event.currentTarget).get('plan'),
                        })
                      }
                    >
                      <select name="plan" aria-label={'Abonnement ' + item.name} defaultValue={item.plan}>
                        {data.plans.map(plan => (
                          <option value={plan.code} key={plan.code}>{plan.name}</option>
                        ))}
                      </select>
                      <Button variant="secondary" pill size="sm" disabled={busy}>Attribuer</Button>
                    </form>
                    <form onSubmit={event => changeStatus(event, item, 'businesses')}>
                      <Button variant={item.active ? 'danger' : 'secondary'} pill size="sm" disabled={busy}>
                        {item.active ? 'Suspendre' : 'Activer'}
                      </Button>
                    </form>
                  </div>
                ))}
              </>
            )}

            {area === 'users' && (
              <>
                <h2>Comptes utilisateurs</h2>
                {data.users.map(item => (
                  <div className="admin-row" key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      <small>{item.email}</small>
                    </div>
                    <span className="tag">{item.role}</span>
                    <form onSubmit={event => changeStatus(event, item, 'users')}>
                      <Button variant="secondary" pill size="sm" disabled={busy}>
                        {item.active ? 'Désactiver' : 'Activer'}
                      </Button>
                    </form>
                  </div>
                ))}
              </>
            )}

            {area === 'plans' && (
              <>
                <h2>Plans & Forfaits d’abonnement</h2>
                {data.plans.map(item => (
                  <div className="reward-row" key={item.code}>
                    <strong>{item.name}</strong>
                    <span className="tag">{item.code}</span>
                  </div>
                ))}
                <form
                  className="form form-grid"
                  style={{ marginBlockStart: '1.25rem' }}
                  onSubmit={event =>
                    submit(
                      event,
                      fields => api('/admin/plans/' + fields.code, 'PUT', { name: fields.name }),
                      'Plan enregistré avec succès.',
                      true
                    )
                  }
                >
                  <Field label="Code identifiant du plan" name="code" pattern="[a-z][a-z0-9-]{1,39}" placeholder="ex: pro-mensuel" required/>
                  <Field label="Nom public du plan" name="name" minLength={2} placeholder="ex: Formule Pro" required/>
                  <Button pill disabled={busy}>Enregistrer le plan</Button>
                </form>
              </>
            )}

            {area === 'logs' && (
              <>
                <h2>Journal d’audit système</h2>
                {data.logs.length === 0 && <Empty>Aucun événement dans le journal d’audit.</Empty>}
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Journal d’audit">
                  <table>
                    <thead>
                      <tr>
                        <th>Action</th>
                        <th>Compte initiateur</th>
                        <th>Commerce cible</th>
                        <th>Date & Heure</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.logs.map(item => (
                        <tr key={item.id}>
                          <td style={{ fontWeight: 600 }}>{item.action}</td>
                          <td><code>{item.actor_id?.slice(0, 8) ?? 'Système'}</code></td>
                          <td><code>{item.tenant_id?.slice(0, 8) ?? 'Plateforme'}</code></td>
                          <td>{date(item.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}
      {confirmation && <ConfirmDialog
        title={confirmation.business ? 'Suspendre le commerce' : 'Désactiver le compte'}
        description={confirmation.business
          ? confirmation.item.name + ' ne pourra plus accueillir de nouveaux clients ni enregistrer de transactions.'
          : confirmation.item.name + ' ne pourra plus se connecter.'}
        error={confirmError} busy={confirmBusy}
        onCancel={() => setConfirmation(null)} onConfirm={confirmStatus}/>}
    </main>
  )
}
