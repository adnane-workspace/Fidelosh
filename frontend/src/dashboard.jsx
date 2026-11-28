import { useEffect, useRef, useState } from 'react'
import { Activity, Building2, Camera, ChevronDown, CircleHelp, Coins, Gift, LayoutDashboard, List, Palette, QrCode, Settings, Ticket, Users, Wallet } from 'lucide-react'
import { api, categories, date, number, units } from './api.js'
import { Brand, Button, Empty, ErrorNote, External, Field, Heading, ListControls, Loading, Pagination, Select, Transactions, useData } from './components.jsx'

const links = [
  ['overview', 'Vue d’ensemble', LayoutDashboard], ['programs', 'Programmes', Ticket],
  ['customers', 'Clients', Users], ['transactions', 'Transactions', List], ['rewards', 'Récompenses', Gift],
  ['scanner', 'Scanner QR', QrCode], ['staff', 'Équipe', Users], ['branding', 'Identité visuelle', Palette],
  ['integrations', 'Intégrations Wallet', Wallet], ['settings', 'Paramètres', Settings],
]
const labels = {
  customers: ['Clients', Users], active: ['Membres actifs', Activity], distributed: ['Points distribués', Coins],
  redeemed: ['Récompenses utilisées', Gift], new_customers: ['Nouveaux clients', Users], returning: ['Clients revenus', Activity],
  merchants: ['Marchands', Users], businesses: ['Commerces actifs', Building2], cards: ['Cartes', Ticket], transactions: ['Transactions', List],
}

function Metrics({ metrics }) {
  return <div className="metrics">{Object.entries(metrics).map(([key, count]) => {
    const [label, Icon] = labels[key]
    return <article className="metric" key={key}><span><Icon size={18}/></span><small>{label}</small><strong>{number.format(count)}</strong></article>
  })}</div>
}

function Overview({ base }) {
  const { data, error } = useData(base + '/dashboard')
  if (error) return <ErrorNote error={error}/>
  if (!data) return <Loading/>
  const maximum = Math.max(1, ...data.activity.map(day => day.total))
  return <><Metrics metrics={data.metrics}/><div className="overview-grid">
    <section className="panel"><h2>Activité des clients</h2><p className="muted">Transactions des 7 derniers jours</p>
      <div className="bars">{data.activity.map(day => <div key={day.day}><div><span aria-label={day.total + ' transactions'} title={day.total + ' transactions'} style={{ height: Math.max(3, 100 * day.total / maximum) + '%' }}/></div><small>{day.day.slice(8)}/{day.day.slice(5,7)}</small></div>)}</div>
    </section>
    <section className="panel"><h2>Dernières transactions</h2><Transactions items={data.recent}/></section>
  </div></>
}

function Listing({ base, section }) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('newest')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const path = base + '/' + section + '?' + new URLSearchParams({ q, sort, filter, page })
  const { data, error } = useData(path, 150)
  const reset = setter => value => { setter(value); setPage(1) }
  return <section className="panel">
    <ListControls q={q} setQ={reset(setQ)} sort={sort} setSort={reset(setSort)} filter={filter} setFilter={section === 'transactions' ? reset(setFilter) : undefined}/>
    <ErrorNote error={error}/>
    {!data && !error && <Loading/>}
    {data && <>{section === 'transactions' ? <Transactions items={data.items}/> : data.items.length
      ? <div className="table-wrap"><table><thead><tr><th>Client</th><th>E-mail</th><th>Cartes</th><th>Inscription</th></tr></thead><tbody>{data.items.map(item => <tr key={item.id}><td>{item.name}</td><td>{item.email}</td><td>{item.cards}</td><td>{date(item.created_at)}</td></tr>)}</tbody></table></div>
      : <Empty>Aucun client trouvé.</Empty>}
      <Pagination page={page} setPage={setPage} next={data.next}/></>}
  </section>
}

function useAction(toast, reload) {
  const [busy, setBusy] = useState(false)
  return [busy, async (event, action, message, reset = false) => {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    try {
      await action(Object.fromEntries(new FormData(form)))
      if (reset) form.reset()
      toast(message)
      reload?.()
    } catch (error) {
      toast(error.message, true)
    } finally {
      setBusy(false)
    }
  }]
}

function Programs({ base, rewardsOnly, toast, reload }) {
  const { data: programs, error } = useData(base + '/programs')
  const { data: businesses } = useData(base + '/businesses')
  const [kind, setKind] = useState('stamps')
  const [busy, submit] = useAction(toast, reload)
  return <>
    <ErrorNote error={error}/>
    {!programs && !error && <Loading/>}
    {!rewardsOnly && businesses?.length > 0 && <section className="panel"><h2>Créer un programme</h2>
      <form className="form form-grid" onSubmit={event => submit(event, fields => api(base + '/programs', 'POST', {
        ...fields, spendMinor: kind === 'stamps' ? 1 : Math.round(Number(fields.rate) * 100), cost: Number(fields.cost),
      }), 'Programme créé.', true)}>
        <Field label="Nom du programme" name="name" minLength={2} required/>
        <Select label="Commerce" name="businessId">{businesses.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
        <Select label="Type" name="kind" value={kind} onChange={event => setKind(event.target.value)}><option value="stamps">Tampons</option><option value="points">Points</option></Select>
        {kind === 'points' && <Field label="Montant en MAD pour 1 point" name="rate" type="number" step=".01" min=".01" required/>}
        <Field label="Première récompense" name="reward" minLength={2} required/><Field label="Seuil de récompense" name="cost" type="number" min="1" required/>
        <Button disabled={busy}>Créer le programme</Button>
      </form></section>}
    {programs?.length === 0 && <Empty>Aucun programme de fidélité.</Empty>}
    {programs?.map(item => <section className="panel" key={item.id}>
      <div className="section-title"><div><span className="tag">{item.business} · {units(item.kind)}</span><h2>{item.name}</h2></div><span className="tag">{item.active ? 'Actif' : 'Désactivé'}</span></div>
      {item.rewards.map(reward => rewardsOnly ? <details key={reward.id}>
        <summary>{reward.name} · {reward.cost} {units(item.kind)}</summary>
        <form className="form form-grid" onSubmit={event => submit(event, fields => api(base + '/programs/' + item.id + '/rewards/' + reward.id, 'PATCH', { name: fields.name, cost: Number(fields.cost) }), 'Récompense mise à jour.')}>
          <Field label="Nom de la récompense" name="name" defaultValue={reward.name} minLength={2} required/>
          <Field label="Seuil" name="cost" type="number" min="1" defaultValue={reward.cost} required/>
          <Button disabled={busy}>Modifier la récompense</Button>
        </form></details> : <div className="reward-row" key={reward.id}><Gift size={17}/><strong>{reward.name}</strong><small>{reward.cost} {units(item.kind)}</small></div>)}
      {rewardsOnly ? <form className="form form-grid" onSubmit={event => submit(event, fields => api(base + '/programs/' + item.id + '/rewards', 'POST', { name: fields.name, cost: Number(fields.cost) }), 'Récompense ajoutée.', true)}>
        <Field label="Nom de la récompense" name="name" minLength={2} required/><Field label="Seuil" name="cost" type="number" min="1" required/><Button disabled={busy}>Ajouter la récompense</Button>
      </form> : <details><summary>Modifier le programme</summary><form className="form form-grid" onSubmit={event => submit(event, fields => api(base + '/programs/' + item.id, 'PATCH', {
        name: fields.name, active: fields.active === 'true', spendMinor: item.kind === 'stamps' ? 1 : Math.round(Number(fields.rate) * 100),
      }), 'Programme mis à jour.')}>
        <Field label="Nom du programme" name="name" defaultValue={item.name} minLength={2} required/>
        <Select label="Statut" name="active" defaultValue={String(item.active)}><option value="true">Actif</option><option value="false">Désactivé</option></Select>
        {item.kind === 'points' && <Field label="Montant en MAD pour 1 point" name="rate" type="number" step=".01" min=".01" defaultValue={item.spend_minor / 100} required/>}
        <Button disabled={busy}>Enregistrer le programme</Button>
      </form></details>}
    </section>)}
  </>
}

function BusinessForm({ item, action, busy }) {
  return <form className="form form-grid" onSubmit={action}>
    <Field label="Nom du commerce" name="name" defaultValue={item?.name} minLength={2} required/>
    <Select label="Catégorie" name="category" defaultValue={item?.category}>{categories.map(value => <option key={value}>{value}</option>)}</Select>
    <Field label="URL HTTPS du logo" name="logo" type="url" defaultValue={item?.logo ?? ''}/>
    <Field label="Couleur principale" name="color" type="color" defaultValue={item?.color ?? '#087755'}/>
    <label className="field span-2">Description<textarea name="description" maxLength={500} defaultValue={item?.description}/></label>
    <Button disabled={busy}>{item ? 'Enregistrer' : 'Ajouter le commerce'}</Button>
  </form>
}

function Branding({ base, toast, reload, settings }) {
  const { data, error } = useData(base + '/businesses')
  const [busy, submit] = useAction(toast, reload)
  const payload = fields => ({ ...fields, logo: fields.logo || null })
  return <>
    <ErrorNote error={error}/>{!data && !error && <Loading/>}
    {data?.map(item => <section className="panel" key={item.id}><div className="section-title"><div><span className="tag">{item.active ? 'Actif' : 'Suspendu'}</span><h2>{item.name}</h2></div>
      <div className="actions"><a className="button secondary" href={'/b/' + item.slug} target="_blank" rel="noreferrer">Page publique <External/></a>
        <a className="button secondary" href={'/api' + base + '/businesses/' + item.id + '/qr'} download><QrCode size={17}/> Télécharger le QR</a></div>
      </div>
      {settings ? <Field label="Lien public" readOnly value={location.origin + '/b/' + item.slug}/> :
        <BusinessForm item={item} busy={busy} action={event => submit(event, fields => api(base + '/businesses/' + item.id, 'PATCH', payload(fields)), 'Identité mise à jour.')}/>}
    </section>)}
    {settings && <section className="panel"><h2>Ajouter un commerce</h2><BusinessForm busy={busy} action={event => submit(event, fields => api(base + '/businesses', 'POST', payload(fields)), 'Commerce ajouté.', true)}/></section>}
  </>
}

function Staff({ base, toast }) {
  const [invite, setInvite] = useState('')
  const [version, setVersion] = useState(0)
  const { data, error } = useData(base + '/staff?v=' + version)
  const [busy, submit] = useAction(toast, () => setVersion(value => value + 1))
  return <><section className="panel"><h2>Inviter un membre</h2><p className="muted">Partagez le lien d’invitation. Il expire après trois jours.</p>
    <form className="form form-grid" onSubmit={event => submit(event, async fields => {
      const result = await api(base + '/staff', 'POST', fields)
      setInvite(location.origin + result.path)
    }, 'Lien créé.', true)}>
      <Field label="Adresse e-mail" name="email" type="email" required/><Button disabled={busy}>Créer le lien d’invitation</Button>
    </form>
    {invite && <Field label="Lien d’invitation" readOnly value={invite} onFocus={event => event.currentTarget.select()}/>}
  </section><section className="panel"><h2>Membres de l’équipe</h2><ErrorNote error={error}/>
    {!data && !error && <Loading/>}{data?.length === 0 && <Empty>Aucun membre invité.</Empty>}
    {data?.map(member => <form className="reward-row" key={member.id} onSubmit={event => submit(event, () => api(base + '/staff/' + member.id, 'DELETE'), 'Accès retiré.')}>
      <Users size={18}/><div><strong>{member.name ?? member.email}</strong><small>{member.user_id ? member.email : 'Invitation en attente'}</small></div><Button variant="secondary" disabled={busy}>Retirer</Button>
    </form>)}</section></>
}

function Integrations() {
  const { data, error } = useData('/wallet/status')
  const modes = { live: 'Configuré', mock: 'Mode développement', disabled: 'Inactif' }
  return <section className="panel"><ErrorNote error={error}/>{!data && !error && <Loading/>}
    {data && Object.entries(data).map(([id, mode]) => <div className="reward-row" key={id}><Wallet size={20}/><strong>{id === 'apple' ? 'Apple Wallet' : 'Google Wallet'}</strong><span className="tag">{modes[mode]}</span></div>)}</section>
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
    if (!/^[\w-]{43}$/.test(identifier)) return setError('Ce QR code ne correspond pas à une carte Fidelosh.')
    try {
      const result = await api(base + '/scanner/' + identifier)
      setMatch(result)
    } catch (error) {
      setError(error.message)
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
        await reader.start({ facingMode: 'environment' }, config, raw => {
          if (!current || consumed) return
          consumed = true
          setCamera(false)
          void lookupRef.current(raw)
        }, () => {})
        running = true
        if (!current) void reader.stop().catch(() => {})
      } catch {
        if (current) {
          setError('Caméra indisponible. Vérifiez les autorisations ou saisissez le code.')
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
      toast('Transaction enregistrée.')
    } catch (error) {
      setError(error.message)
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
  return <div className="scanner-layout">
    <section className="panel"><h2>Identifier une carte</h2>
      <Button onClick={() => setCamera(!camera)} disabled={busy}>{camera ? 'Fermer la caméra' : 'Activer la caméra'} <Camera size={17}/></Button>
      <div id="camera-preview" hidden={!camera}/>
      <form className="form scanner-form" onSubmit={event => { event.preventDefault(); void lookupRef.current(code) }}>
        <Field label="Code de la carte" value={code} onChange={event => setCode(event.target.value)} disabled={busy} required/>
        <Button variant="secondary" disabled={busy}>Rechercher</Button>
      </form>
      <ErrorNote error={error}/>
    </section>
    {match && <section className="panel"><div className="section-title"><div><small>{match.card.business}</small><h2>{match.card.customer}</h2></div>
      <span className="tag">{match.card.balance} {units(match.card.kind)}</span></div>
      <form className="form" onSubmit={event => { event.preventDefault(); review({ kind: 'earn', amount: stamp ? Number(amount) : Math.round(Number(amount) * 100) }, stamp ? 'Ajouter ' + amount + ' tampon(s)' : 'Créditer un achat de ' + amount + ' MAD') }}>
        <Field label={stamp ? 'Nombre de tampons' : 'Montant de l’achat en MAD'} type="number" value={amount} onChange={event => setAmount(event.target.value)} min={stamp ? '1' : '.01'} max={stamp ? 100 : 100000} step={stamp ? '1' : '.01'} required disabled={Boolean(confirmation)}/>
        <Button disabled={Boolean(confirmation)}>Vérifier le crédit</Button>
      </form>
      <h3>Récompenses</h3>
      {match.rewards.map(reward => <div className="reward-row" key={reward.id}><div><strong>{reward.name}</strong><small>{reward.cost} {units(match.card.kind)}</small></div>
        <Button variant="secondary" disabled={Boolean(confirmation) || match.card.balance < reward.cost} onClick={() => review({ kind: 'redeem', rewardId: reward.id }, 'Valider « ' + reward.name + ' »')}>Utiliser</Button></div>)}
      {confirmation && <div className="confirm"><strong>{confirmation.label}</strong><div className="actions"><Button disabled={busy} onClick={confirm}>{busy ? 'En cours…' : 'Confirmer'}</Button><Button variant="secondary" disabled={busy} onClick={() => setConfirmation(null)}>Annuler</Button></div></div>}
    </section>}
  </div>
}

export function Dashboard({ tenants, user, section, toast }) {
  const visible = user.role === 'staff' ? links.filter(([key]) => key === 'scanner') : links
  const tab = visible.find(([key]) => key === section) ?? visible[0]
  const [tenantId, setTenantId] = useState(() => tenants.find(item => item.id === sessionStorage.getItem('fidelosh.tenant'))?.id ?? tenants[0]?.id)
  const [version, setVersion] = useState(0)
  const reload = () => setVersion(value => value + 1)
  const base = '/tenants/' + tenantId
  const area = tab[0]
  return <div className="dashboard">
    <aside className="sidebar"><Brand/><div className="workspace"><Building2 size={19}/><div><small>Espace commerce</small>
      <select aria-label="Commerce actif" value={tenantId ?? ''} onChange={event => { sessionStorage.setItem('fidelosh.tenant', event.target.value); setTenantId(event.target.value) }}>
        {tenants.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></div><ChevronDown size={13}/></div>
      <nav aria-label="Espace commerce">{visible.map(([key, label, Icon]) => <a key={key} href={'/dashboard/' + key} aria-current={key === area ? 'page' : undefined}><Icon size={18}/>{label}</a>)}</nav>
      <div className="sidebar-foot"><CircleHelp size={17}/> Espace fidélité</div>
    </aside>
    <main className="dashboard-content"><Heading title={tab[1]}>{area === 'overview' ? 'Suivez la performance de vos programmes de fidélité.' : undefined}</Heading>
      {!tenantId ? <Empty>Aucun espace commerce associé à ce compte.</Empty> : <div className="stack" key={area + ':' + tenantId + ':' + version}>
        {area === 'overview' && <Overview base={base}/>}
        {['customers','transactions'].includes(area) && <Listing base={base} section={area}/>}
        {['programs','rewards'].includes(area) && <Programs base={base} rewardsOnly={area === 'rewards'} toast={toast} reload={reload}/>}
        {['branding','settings'].includes(area) && <Branding base={base} settings={area === 'settings'} toast={toast} reload={reload}/>}
        {area === 'staff' && <Staff base={base} toast={toast}/>}
        {area === 'scanner' && <Scanner base={base} toast={toast}/>}
        {area === 'integrations' && <Integrations/>}
      </div>}
    </main>
  </div>
}

export function Admin({ toast }) {
  const [version, setVersion] = useState(0)
  const [area, setArea] = useState('businesses')
  const { data, error } = useData('/admin?v=' + version)
  const [busy, submit] = useAction(toast, () => setVersion(value => value + 1))
  function update(event, path, body) {
    void submit(event, () => api('/admin/' + path, 'PATCH', body), 'Modification enregistrée.')
  }
  return <main className="page stack"><Heading title="Administration Fidelosh"/><ErrorNote error={error}/>
    {!data && !error && <Loading/>}
    {data && <><Metrics metrics={data.metrics}/>
      <nav className="tabs" aria-label="Sections d’administration">
        {Object.entries({ businesses: 'Commerces', users: 'Utilisateurs', plans: 'Abonnements', logs: 'Journal d’audit' }).map(([id,label]) => <Button key={id} variant={area === id ? 'primary' : 'secondary'} onClick={() => setArea(id)}>{label}</Button>)}
      </nav>
      <section className="panel">
        {area === 'businesses' && <><h2>Commerces</h2>{data.businesses.length === 0 && <Empty>Aucun commerce.</Empty>}
          {data.businesses.map(item => <div className="admin-row" key={item.id}>
            <div><strong>{item.name}</strong><small>{item.email}</small><small>{item.active ? 'Actif' : 'Suspendu'}</small></div>
            <form className="actions" onSubmit={event => update(event, 'businesses/' + item.id, { plan: new FormData(event.currentTarget).get('plan') })}>
              <select name="plan" aria-label={'Abonnement ' + item.name} defaultValue={item.plan}>{data.plans.map(plan => <option value={plan.code} key={plan.code}>{plan.name}</option>)}</select><Button variant="secondary" disabled={busy}>Attribuer</Button>
            </form>
            <form onSubmit={event => update(event, 'businesses/' + item.id, { active: !item.active })}><Button variant="secondary" disabled={busy}>{item.active ? 'Suspendre' : 'Activer'}</Button></form>
          </div>)}</>}
        {area === 'users' && <><h2>Utilisateurs</h2>{data.users.map(item => <div className="admin-row" key={item.id}><div><strong>{item.name}</strong><small>{item.email}</small></div><span className="tag">{item.role}</span>
          <form onSubmit={event => update(event, 'users/' + item.id, { active: !item.active })}><Button variant="secondary" disabled={busy}>{item.active ? 'Désactiver' : 'Activer'}</Button></form></div>)}</>}
        {area === 'plans' && <><h2>Plans d’abonnement</h2>{data.plans.map(item => <div className="reward-row" key={item.code}><strong>{item.name}</strong><small>{item.code}</small></div>)}
          <form className="form form-grid" onSubmit={event => submit(event, fields => api('/admin/plans/' + fields.code, 'PUT', { name: fields.name }), 'Plan enregistré.', true)}>
            <Field label="Code du plan" name="code" pattern="[a-z][a-z0-9-]{1,39}" required/><Field label="Nom du plan" name="name" minLength={2} required/><Button disabled={busy}>Enregistrer le plan</Button>
          </form></>}
        {area === 'logs' && <><h2>Audit</h2>{data.logs.length === 0 && <Empty>Aucun événement d’audit.</Empty>}
          <div className="table-wrap"><table><thead><tr><th>Action</th><th>Compte</th><th>Commerce</th><th>Date</th></tr></thead><tbody>{data.logs.map(item => <tr key={item.id}><td>{item.action}</td><td>{item.actor_id?.slice(0,8) ?? 'Système'}</td><td>{item.tenant_id?.slice(0,8) ?? 'Plateforme'}</td><td>{date(item.created_at)}</td></tr>)}</tbody></table></div></>}
      </section>
    </>}
  </main>
}
