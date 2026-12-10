// Rights classification. This is a screening tool, not legal advice: it decides whether a title is
// *eligible to be considered*, and whether it needs a human to approve it before it is published.
import { config } from './config.js'

const NOW = new Date().getFullYear()

/**
 * @param {string} licenseUrl       license URL / short name as published by the source
 * @param {{ provider, verifiedBySource?: boolean, year?: number, pdEvidence?: string[] }} ctx
 *   pdEvidence: the public-domain rationale recorded by a reviewing source (e.g. the Commons category
 *   "PD US expired" added by {{PD-US-expired}}). Only a source that reviews licences can supply it.
 */
export function classifyLicense(licenseUrl, ctx = {}) {
  const raw = String(licenseUrl || '').trim()
  const u = raw.toLowerCase()
  const out = {
    licenseUrl: raw || null,
    type: 'Unknown',
    eligible: false,
    attributionRequired: false,
    nonCommercial: false,
    noDerivatives: false,
    territories: 'UNKNOWN',
    verification: 'declared',
    reasons: [],
    territoryNote: null,
  }

  if (!u) {
    out.reasons.push('No license statement on the item — rights are unclear, so it cannot be imported.')
    return out
  }

  const cc = u.match(/creativecommons\.org\/licenses\/(by(?:-nc)?(?:-sa|-nd)?)\/(\d\.\d)/) || u.match(/^cc[ -](by(?:-nc)?(?:-sa|-nd)?)[ -]?(\d\.\d)?/)
  if (u.includes('publicdomain/zero') || u === 'cc0' || u.startsWith('cc0')) {
    Object.assign(out, { type: 'CC0 1.0 (public domain dedication)', eligible: true, territories: 'WORLDWIDE' })
  } else if (cc) {
    const kind = cc[1].toUpperCase()
    Object.assign(out, {
      type: `CC ${kind}${cc[2] ? ' ' + cc[2] : ''}`,
      eligible: true,
      attributionRequired: true,
      nonCommercial: kind.includes('NC'),
      noDerivatives: kind.includes('ND'),
      territories: 'WORLDWIDE',
    })
    if (out.nonCommercial) out.reasons.push('Non-commercial license: fine for a personal, unmonetised platform only.')
  } else if (u.includes('publicdomain/mark') || u.includes('licenses/publicdomain') || u === 'public domain' || u.startsWith('pd') || u.includes('public domain')) {
    Object.assign(out, { type: 'Public domain (declared)', eligible: true, territories: 'US' })
    out.reasons.push('Public-domain status is a statement by the uploader/source and is usually based on US law (age, or copyright not renewed). It must be reviewed for your territory.')
  } else {
    out.reasons.push(`Unrecognised license “${raw}” — treat as rights unclear.`)
    return out
  }

  if (ctx.verifiedBySource && out.type !== 'Public domain (declared)') out.verification = 'license-verified'
  else out.verification = 'declared'

  // Public domain with a reviewed rationale. Wikimedia Commons only keeps files that are public domain in
  // the US *and* the country of origin, and the template names the legal basis. We still require the
  // configured territory's own term to have run out before treating it as cleared.
  const pd = out.type === 'Public domain (declared)'
  const evidence = (ctx.pdEvidence || []).filter(Boolean)
  if (pd && ctx.verifiedBySource && evidence.length) {
    out.type = `Public domain (${evidence[0]})`
    out.pdEvidence = evidence
    out.reasons = [`Source-reviewed public-domain rationale: ${evidence.join(', ')}.`]
    const t = config.territory
    const termOk = t === 'US' || (ctx.year && ctx.year <= NOW - (t === 'AE' ? 51 : 96))
    if (termOk) {
      out.verification = 'license-verified'
      out.territories = t === 'US' ? 'US' : `US,${t}`
    } else {
      out.reasons.push(ctx.year ? `Released ${ctx.year}: the term in ${t} may not have expired yet — needs review.` : `Release year unknown — the term in ${t} can't be screened.`)
    }
  }

  // Territory screening for the configured streaming territory.
  const t = config.territory
  if (out.verification === 'license-verified' && out.pdEvidence) {
    out.territoryNote = t === 'AE'
      ? `UAE (Federal Decree-Law 38/2021): audiovisual works are protected for 50 years from first publication. Released ${ctx.year}, so that term has ended; Wikimedia Commons reviewed the US/origin public-domain basis (${out.pdEvidence[0]}).`
      : t === 'US' ? `US public domain: ${out.pdEvidence[0]} (reviewed on Wikimedia Commons).`
      : `Released ${ctx.year} (over 95 years ago) and public domain in the US (${out.pdEvidence[0]}); confirm for ${t} if in doubt.`
  } else if (out.territories === 'WORLDWIDE') {
    out.territoryNote = `Licence grants worldwide rights, including ${t}.`
  } else if (t === 'US') {
    out.territoryNote = ctx.year && ctx.year < NOW - 95
      ? `Published ${ctx.year}: in the US public domain by age.`
      : 'US public domain claimed (e.g. no notice or copyright not renewed) — confirm with a renewal search.'
  } else if (t === 'AE') {
    if (!ctx.year) out.territoryNote = 'UAE: year unknown, cannot screen the term of protection. Verify before approving.'
    else if (ctx.year <= NOW - 51) out.territoryNote = `UAE (Federal Decree-Law 38/2021): audiovisual works are generally protected for 50 years from first publication; published ${ctx.year}, so protection has likely expired. Confirm before approving.`
    else out.territoryNote = `UAE: published ${ctx.year} (under 50 years ago) — likely still protected in the UAE even if public domain in the US. Do not approve without a licence.`
  } else {
    out.territoryNote = `Public-domain status in ${t} has not been verified — terms differ by country. Review before approving.`
  }
  return out
}

/** Titles that look like trailers, teasers or clips must never be presented as full movies. */
export function looksLikeExtract(title = '', durationSec = 0, minMinutes = 8) {
  if (/\b(trailer|teaser|excerpt|extract|clip|preview|promo|sneak peek|making of|behind the scenes|scene from|highlights|reel|fragment|outtakes?|(?:part|reel|chapter) \d+ of \d+)\b/i.test(title)) return true
  return durationSec > 0 && durationSec < minMinutes * 60
}

/** Feature-length threshold used by AMPAS, AFI and the BFI. */
export const FEATURE_MINUTES = 40

/** What a video is, from its title and length: 'feature' | 'short' | 'extract'. */
export function workKind(title, durationSec) {
  if (looksLikeExtract(title, 0)) return 'extract'
  if (!durationSec) return 'unknown'
  return durationSec >= FEATURE_MINUTES * 60 ? 'feature' : 'short'
}
