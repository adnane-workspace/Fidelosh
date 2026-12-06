import { useEffect, useState } from 'react'
import { Camera } from 'lucide-react'
import { api, date, number, readResponse } from './api.js'
import { Button, Empty, ErrorNote, Field, Loading, Pagination } from './components.jsx'
import { useData } from './use-data.js'

const statuses = { pending: 'En attente', approved: 'Validé', rejected: 'Refusé' }
const amountLabel = minor => number.format(minor / 100) + ' DH'

function ReceiptStatus({ receipt }) {
  return <>
    <span className="tag">{statuses[receipt.status]}</span>
    {receipt.status === 'approved' && (
      <p>{amountLabel(receipt.approved_amount)} · {receipt.points} {receipt.points === 1 ? 'point crédité' : 'points crédités'}</p>
    )}
    {receipt.status === 'rejected' && <p>{'Motif du refus\u202f: ' + receipt.reason}</p>}
  </>
}

export function CustomerReceipts({ card, canSubmit }) {
  const path = '/customer/cards/' + card + '/receipts'
  const { data, error } = useData(path, 0, 4000)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [sent, setSent] = useState(null)

  useEffect(() => {
    if (location.hash === '#tickets') document.getElementById('tickets')?.scrollIntoView()
  }, [])

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const file = new FormData(form).get('ticket')
    setFailure('')
    setSent(null)
    if (!file?.size || !['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setFailure('Choisissez une photo JPEG ou PNG de 5 Mo maximum.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api' + path, { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
      setSent(await readResponse(response))
      form.reset()
    } catch (err) {
      setFailure(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel" id="tickets" aria-labelledby="receipt-title">
      <h2 id="receipt-title">Tickets de caisse</h2>
      {canSubmit && (
        <form className="form receipt-form" onSubmit={submit}>
          <p>Photographiez le ticket entier, avec le montant total lisible. Le commerce vérifiera la photo avant de créditer vos points.</p>
          <Field label="Photo du ticket" name="ticket" type="file" accept="image/jpeg,image/png" required disabled={busy}/>
          <ErrorNote error={failure}/>
          <Button type="submit" loading={busy}><Camera size={18} aria-hidden="true"/>{busy ? 'Lecture de la photo…' : 'Envoyer le ticket'}</Button>
        </form>
      )}
      {sent && (
        <p className="receipt-feedback" role="status">
          {sent.status === 'pending' ? 'Ticket en attente de validation. ' : 'Ce ticket a déjà été traité. '}
          {sent.detected_amount == null ? 'Le commerce peut vérifier le montant sur la photo.' : 'Montant détecté : ' + amountLabel(sent.detected_amount) + '.'}
        </p>
      )}
      <ErrorNote error={error}/>
      {!data && !error && <Loading/>}
      {data?.length === 0 && <Empty>Aucun ticket envoyé pour cette carte.</Empty>}
      {data?.map(receipt => (
        <div className="receipt-history" key={receipt.id}>
          <strong>{date(receipt.created_at)}</strong>
          <ReceiptStatus receipt={receipt}/>
        </div>
      ))}
    </section>
  )
}

function ReviewReceipt({ path, receipt, toast, onReview }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rejecting, setRejecting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const input = rejecting
      ? { action: 'reject', reason: fields.get('reason').trim() }
      : { action: 'approve', amount: Math.round(Number(fields.get('amount')) * 100) }
    setBusy(true)
    setError('')
    try {
      const result = await api(path + '/review', 'POST', input)
      toast(result.status === 'approved' ? 'Ticket validé · ' + result.points + ' points crédités.' : 'Ticket refusé.')
      onReview()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="panel receipt-review">
      <div>
        <h2>{receipt.customer}</h2>
        <p className="muted">{receipt.business} · {date(receipt.created_at)}</p>
        <ReceiptStatus receipt={receipt}/>
        <details className="receipt-photo">
          <summary>Voir la photo du ticket</summary>
          <a href={'/api' + path + '/photo'} target="_blank" rel="noreferrer" aria-label="Ouvrir la photo du ticket en grand">
            <img src={'/api' + path + '/photo'} loading="lazy" alt="Photo du ticket de caisse"/>
          </a>
        </details>
      </div>
      {receipt.status === 'pending' && (
        <form className="form" onSubmit={submit}>
          <p>{receipt.detected_amount == null ? 'Vérifiez la photo et saisissez le total du ticket.' : 'Total détecté : ' + amountLabel(receipt.detected_amount) + '. Vérifiez-le sur la photo.'}</p>
          {rejecting ? (
            <Field key="reason" label="Motif du refus" name="reason" minLength={3} maxLength={300} required/>
          ) : (
            <Field key="amount" label="Montant validé en DH" name="amount" type="number" inputMode="decimal"
              min=".01" max="100000" step=".01" defaultValue={receipt.detected_amount == null ? '' : receipt.detected_amount / 100} required/>
          )}
          <ErrorNote error={error}/>
          <div className="actions">
            <Button type="submit" variant={rejecting ? 'danger' : 'primary'} loading={busy}>{rejecting ? 'Confirmer le refus' : 'Valider le ticket'}</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => { setRejecting(!rejecting); setError('') }}>
              {rejecting ? 'Annuler' : 'Refuser'}
            </Button>
          </div>
        </form>
      )}
    </article>
  )
}

export function MerchantReceipts({ base, business, toast }) {
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const path = base + '/receipts'
  const query = new URLSearchParams({ page, v: version, ...(business ? { business } : {}) })
  const { data, error } = useData(path + '?' + query, 0, 10000)
  if (error) return <ErrorNote error={error}/>
  if (!data) return <Loading/>
  return <>
    {data.items.length === 0 && <Empty>Aucun ticket reçu sur cette page.</Empty>}
    {data.items.map(receipt => (
      <ReviewReceipt key={receipt.id} path={path + '/' + receipt.id} receipt={receipt} toast={toast} onReview={() => setVersion(version + 1)}/>
    ))}
    {(page > 1 || data.hasNext) && <Pagination page={page} setPage={setPage} next={data.hasNext}/>}
  </>
}
