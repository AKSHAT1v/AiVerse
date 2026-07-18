import type { Concept, Source, Example } from '@/types'

/**
 * Evidence-based maturity scoring.
 *
 * Unlike editorial/hand-authored scores, every number here is DERIVED from the
 * evidence a concept actually carries — its sources (and their authority rank),
 * its real-world industry examples, and its lifecycle status — and every factor
 * exposes a plain-language `basis` tracing back to those inputs.
 *
 * Deterministic: same concept in → same assessment out (no randomness, no LLM).
 * Honest: when evidence is thin, `confidence` degrades to 'heuristic' and the
 * basis says so, rather than faking precision.
 */

export type MaturityBand = 'Experimental' | 'Emerging' | 'Maturing' | 'Enterprise-Ready'
export type MaturityConfidence = 'evidence-backed' | 'partial' | 'heuristic'
export type MaturityFactorKey = 'academic' | 'production' | 'tooling' | 'community'

export interface MaturityFactor {
  key: MaturityFactorKey
  label: string
  score: number // 0–100
  /** Why this number — traces to concrete inputs (sources, examples, status). */
  basis: string
}

export interface MaturityAssessment {
  score: number // 0–100 composite
  band: MaturityBand
  confidence: MaturityConfidence
  factors: MaturityFactor[]
  evidence: {
    sources: number
    papers: number // 'paper' | 'researcher' sources
    tooling: number // 'github' sources
    community: number // 'community' sources
    industries: string[] // distinct industries across examples
  }
  summary: string
}

const clamp = (n: number): number => Math.max(0, Math.min(100, Math.round(n)))

/** authority_rank is 1 (highest authority) … 6 (lowest). Map to a 0–1 weight. */
const authorityWeight = (rank?: number): number => {
  const r = Math.min(6, Math.max(1, rank || 3))
  return (7 - r) / 6 // rank 1 → 1.0, rank 3 → 0.67, rank 6 → 0.17
}

const FACTOR_WEIGHTS: Record<MaturityFactorKey, number> = {
  production: 0.35, // weighted toward enterprise readiness
  tooling: 0.25,
  academic: 0.2,
  community: 0.2,
}

// Lifecycle priors — used as the estimate when hard evidence is thin, and as a
// light anchor blended out as real evidence accumulates.
const STATUS_PRIOR: Record<string, Record<MaturityFactorKey, number>> = {
  emerging: { academic: 80, production: 30, tooling: 45, community: 50 },
  growing: { academic: 72, production: 66, tooling: 76, community: 82 },
  stable: { academic: 66, production: 92, tooling: 88, community: 80 },
  declining: { academic: 45, production: 55, tooling: 50, community: 42 },
  historical: { academic: 42, production: 38, tooling: 38, community: 32 },
}

const avgRank = (sources: Source[]): number =>
  sources.length ? sources.reduce((a, s) => a + (s.authority_rank || 3), 0) / sources.length : 0

/**
 * Blend an evidence-derived score with the lifecycle prior. `strength` (0–1)
 * is how much real evidence exists — at strength 1 the score is fully
 * evidence-driven; at 0 it is the lifecycle estimate.
 */
const blend = (prior: number, evidence: number, strength: number): number =>
  clamp(prior * (1 - strength) + evidence * strength)

export function computeMaturity(concept: Concept): MaturityAssessment {
  const sources: Source[] = concept.sources ?? []
  const examples: Example[] = concept.examples ?? []
  const prior = STATUS_PRIOR[concept.status] ?? STATUS_PRIOR.growing

  const papers = sources.filter((s) => s.source_type === 'paper' || s.source_type === 'researcher')
  const github = sources.filter((s) => s.source_type === 'github')
  const community = sources.filter((s) => s.source_type === 'community')
  const officialBlogs = sources.filter((s) => s.source_type === 'official_blog')
  const industries = Array.from(
    new Set(examples.map((e) => e.industry?.trim()).filter((v): v is string => !!v))
  )

  // --- Academic: peer-reviewed / researcher sources, weighted by authority ---
  const academicWeight = papers.reduce((a, s) => a + authorityWeight(s.authority_rank), 0)
  const academicStrength = Math.min(1, papers.length / 3)
  const academic = blend(prior.academic, clamp(48 + academicWeight * 26), academicStrength)
  const academicBasis = papers.length
    ? `${papers.length} research source${papers.length > 1 ? 's' : ''} (avg authority rank ${avgRank(papers).toFixed(1)})`
    : `estimated from ${concept.status} lifecycle — no papers on file`

  // --- Production: enterprise deployments (industry examples) + vendor blogs + lifecycle ---
  const productionEvidence = 38 + industries.length * 14 + officialBlogs.reduce((a, s) => a + authorityWeight(s.authority_rank), 0) * 14
  const productionStrength = Math.min(1, (industries.length + officialBlogs.length) / 3)
  const production = blend(prior.production, clamp(productionEvidence), productionStrength)
  const productionBasis = industries.length || officialBlogs.length
    ? [
        industries.length ? `${industries.length} industry example${industries.length > 1 ? 's' : ''} (${industries.slice(0, 3).join(', ')})` : '',
        officialBlogs.length ? `${officialBlogs.length} vendor source${officialBlogs.length > 1 ? 's' : ''}` : '',
      ].filter(Boolean).join(' · ')
    : `estimated from ${concept.status} lifecycle — no deployments on file`

  // --- Tooling: GitHub / SDK sources ---
  const toolingWeight = github.reduce((a, s) => a + authorityWeight(s.authority_rank), 0)
  const toolingStrength = Math.min(1, github.length / 2)
  const tooling = blend(prior.tooling, clamp(46 + toolingWeight * 30), toolingStrength)
  const toolingBasis = github.length
    ? `${github.length} GitHub / tooling source${github.length > 1 ? 's' : ''}`
    : `estimated from ${concept.status} lifecycle — no tooling links on file`

  // --- Community: community sources + whether it has a named popularizer ---
  const communityWeight = community.reduce((a, s) => a + authorityWeight(s.authority_rank), 0)
  const hasPopularizer = !!concept.popularized_by?.trim()
  const communityStrength = Math.min(1, (community.length + (hasPopularizer ? 1 : 0)) / 2)
  const communityEvidence = 44 + communityWeight * 24 + (hasPopularizer ? 10 : 0)
  const communityScore = blend(prior.community, clamp(communityEvidence), communityStrength)
  const communityBasis = community.length || hasPopularizer
    ? [
        community.length ? `${community.length} community source${community.length > 1 ? 's' : ''}` : '',
        hasPopularizer ? `popularized by ${concept.popularized_by}` : '',
      ].filter(Boolean).join(' · ')
    : `estimated from ${concept.status} lifecycle`

  const factors: MaturityFactor[] = [
    { key: 'academic', label: 'Academic', score: academic, basis: academicBasis },
    { key: 'production', label: 'Production', score: production, basis: productionBasis },
    { key: 'tooling', label: 'Tooling', score: tooling, basis: toolingBasis },
    { key: 'community', label: 'Community', score: communityScore, basis: communityBasis },
  ]

  const score = clamp(
    factors.reduce((acc, f) => acc + f.score * FACTOR_WEIGHTS[f.key], 0)
  )

  const band: MaturityBand =
    score >= 80 ? 'Enterprise-Ready' : score >= 60 ? 'Maturing' : score >= 40 ? 'Emerging' : 'Experimental'

  const confidence: MaturityConfidence =
    sources.length >= 3 || (sources.length >= 2 && examples.length >= 1)
      ? 'evidence-backed'
      : sources.length >= 1 || examples.length >= 1
        ? 'partial'
        : 'heuristic'

  const groundedIn =
    confidence === 'heuristic'
      ? `estimated from its ${concept.status} lifecycle stage (no evidence on file yet)`
      : `grounded in ${sources.length} source${sources.length === 1 ? '' : 's'}${industries.length ? ` and ${industries.length} industry example${industries.length === 1 ? '' : 's'}` : ''}`

  const summary = `${concept.name} scores ${score}/100 (${band}) — ${groundedIn}.`

  return {
    score,
    band,
    confidence,
    factors,
    evidence: {
      sources: sources.length,
      papers: papers.length,
      tooling: github.length,
      community: community.length,
      industries,
    },
    summary,
  }
}

export const BAND_COLOR: Record<MaturityBand, string> = {
  'Enterprise-Ready': 'var(--success)',
  Maturing: 'var(--accent)',
  Emerging: 'var(--warning)',
  Experimental: 'var(--text-2)',
}
