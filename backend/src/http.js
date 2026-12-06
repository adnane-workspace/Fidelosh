import { z } from 'zod'

export function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}
export const required = (row, message = 'Élément introuvable.') => row ?? fail(404, message)

export function role(...allowed) {
  return (req, _res, next) => {
    if (!req.user) fail(401, 'Connectez-vous pour continuer.')
    if (!allowed.includes(req.user.role)) fail(403, 'Accès refusé.')
    next()
  }
}

export function handleError(error, _req, res, next) {
    if (res.headersSent) return next(error)
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'Vérifiez les champs saisis.', fields: error.issues.map(i => i.path.join('.')) })
    if ((error.cause?.code ?? error.code) === '23505') return res.status(409).json({ error: 'Cet élément existe déjà.' })
    if (error.status && (error.status < 500 || error.status === 503)) return res.status(error.status).json({ error: error.status === 400 ? 'Requête invalide.' : error.message })
    console.error('Erreur API interne', { name: error.name, code: error.cause?.code ?? error.code })
    res.status(500).json({ error: 'Une erreur est survenue.' })
}
