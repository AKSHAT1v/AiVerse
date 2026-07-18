import Nav from '@/components/ui/Nav'
import Link from 'next/link'
import { getConcepts } from '@/lib/db'
import { computeMaturity, BAND_COLOR, type MaturityConfidence } from '@/lib/maturity'

export const revalidate = 60

const CONFIDENCE_META: Record<MaturityConfidence, { label: string; color: string }> = {
  'evidence-backed': { label: 'Evidence-backed', color: 'var(--success)' },
  partial: { label: 'Partial evidence', color: 'var(--warning)' },
  heuristic: { label: 'Estimated', color: 'var(--text-2)' },
}

export default async function MaturityPage() {
  let concepts: Awaited<ReturnType<typeof getConcepts>> = []
  try {
    concepts = await getConcepts({ approved: true })
  } catch (err) {
    console.error('Failed to load Maturity Index data:', err)
  }

  const ranked = concepts
    .map((c) => ({ concept: c, maturity: computeMaturity(c) }))
    .sort((a, b) => b.maturity.score - a.maturity.score)

  return (
    <>
      <Nav />
      <main style={{ paddingTop: '56px', minHeight: '100vh', background: 'var(--bg)' }}>
        <div style={{ maxWidth: '860px', margin: '0 auto', padding: '56px 24px 80px' }}>

          {/* Header */}
          <div style={{ marginBottom: '20px', textAlign: 'center' }}>
            <div style={{
              display: 'inline-block', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase',
              letterSpacing: '0.08em', color: 'var(--accent)', background: 'var(--accent-dim)',
              padding: '5px 12px', borderRadius: '20px', marginBottom: '16px',
              fontFamily: 'var(--font-mono)', border: '1px solid var(--accent-border)',
            }}>
              Evidence-based
            </div>
            <h1 className="gradient-text" style={{ fontSize: 'clamp(32px, 5vw, 44px)', fontWeight: 800, marginBottom: '12px', letterSpacing: '-0.02em', fontFamily: 'var(--font-heading)' }}>
              AI Maturity Index
            </h1>
            <p style={{ color: 'var(--text-2)', fontSize: '16.5px', maxWidth: '600px', margin: '0 auto', lineHeight: 1.6 }}>
              Enterprise readiness scored from the evidence on file — sources and their authority,
              real-world industry deployments, and lifecycle stage — not editorial opinion. Every
              number traces back to an input.
            </p>
          </div>

          {/* Methodology legend */}
          <div style={{
            display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px 20px',
            marginBottom: '44px', fontSize: '12.5px', color: 'var(--text-2)', fontFamily: 'var(--font-mono)',
          }}>
            {(['evidence-backed', 'partial', 'heuristic'] as MaturityConfidence[]).map((c) => (
              <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: CONFIDENCE_META[c].color }} />
                {CONFIDENCE_META[c].label}
              </span>
            ))}
          </div>

          {ranked.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px', background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>📊</div>
              <p style={{ color: 'var(--text-2)', fontWeight: 500 }}>No concepts to score yet. Add concepts and their sources to build the index.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {ranked.map(({ concept, maturity }, i) => {
                const conf = CONFIDENCE_META[maturity.confidence]
                return (
                  <div key={concept.id} className="maturity-card">
                    {/* Top row: rank + name + score */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px', flexWrap: 'wrap' }}>
                      <span style={{
                        fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 700, color: 'var(--text-2)',
                        minWidth: '24px', textAlign: 'right',
                      }}>{String(i + 1).padStart(2, '0')}</span>

                      <div style={{ flex: 1, minWidth: '180px' }}>
                        <Link href={`/concepts/${concept.slug}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '16.5px', fontWeight: 700, color: 'var(--text)', fontFamily: 'var(--font-heading)' }}>
                            {concept.name}
                          </span>
                          {concept.abbreviation && (
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-2)' }}>
                              {concept.abbreviation}
                            </span>
                          )}
                        </Link>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                          <span className={`pill pill-${concept.status}`} style={{ fontFamily: 'var(--font-mono)' }}>
                            {concept.status}
                          </span>
                          <span title={`Confidence: ${conf.label}`} style={{
                            display: 'inline-flex', alignItems: 'center', gap: '5px',
                            fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-2)',
                          }}>
                            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: conf.color }} />
                            {conf.label}
                          </span>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px', justifyContent: 'flex-end' }}>
                          <span style={{ fontSize: '30px', fontWeight: 800, color: BAND_COLOR[maturity.band], fontFamily: 'var(--font-heading)', lineHeight: 1 }}>
                            {maturity.score}
                          </span>
                          <span style={{ fontSize: '13px', color: 'var(--text-2)', fontFamily: 'var(--font-mono)' }}>/100</span>
                        </div>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: BAND_COLOR[maturity.band], textTransform: 'uppercase', letterSpacing: '0.05em', fontFamily: 'var(--font-mono)' }}>
                          {maturity.band}
                        </span>
                      </div>
                    </div>

                    {/* Factor bars — hover each for its evidence basis */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px 20px', marginBottom: '14px' }}>
                      {maturity.factors.map((f) => (
                        <div key={f.key} title={`${f.label}: ${f.basis}`}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>
                            <span style={{ color: 'var(--text-2)' }}>{f.label}</span>
                            <span style={{ color: 'var(--text)', fontWeight: 600 }}>{f.score}</span>
                          </div>
                          <div style={{ height: '5px', background: 'var(--bg-3)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${f.score}%`, background: BAND_COLOR[maturity.band], borderRadius: '3px' }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Evidence trail */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 8px', alignItems: 'center' }}>
                      {[
                        maturity.evidence.sources ? `${maturity.evidence.sources} source${maturity.evidence.sources > 1 ? 's' : ''}` : null,
                        maturity.evidence.papers ? `${maturity.evidence.papers} paper${maturity.evidence.papers > 1 ? 's' : ''}` : null,
                        maturity.evidence.industries.length ? `${maturity.evidence.industries.length} industr${maturity.evidence.industries.length > 1 ? 'ies' : 'y'}` : null,
                      ].filter(Boolean).map((chip, ci) => (
                        <span key={ci} style={{
                          fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-2)',
                          background: 'var(--bg-3)', border: '1px solid var(--border)',
                          padding: '2px 8px', borderRadius: '20px',
                        }}>{chip}</span>
                      ))}
                      {maturity.confidence === 'heuristic' && (
                        <span style={{ fontSize: '11.5px', color: 'var(--text-2)', fontStyle: 'italic' }}>
                          Estimated from lifecycle — add sources to ground this score.
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </main>

      <style>{`
        .maturity-card {
          background: var(--bg-2);
          border: 1px solid var(--border);
          border-radius: var(--radius);
          padding: 22px 24px;
          transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1),
                      border-color 0.25s cubic-bezier(0.16, 1, 0.3, 1),
                      box-shadow 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .maturity-card:hover {
          transform: translateY(-2px);
          border-color: var(--accent-border);
          box-shadow: 0 12px 30px rgba(0,0,0,0.15);
        }
        @media (max-width: 600px) {
          .maturity-card { padding: 16px !important; }
        }
      `}</style>
    </>
  )
}
