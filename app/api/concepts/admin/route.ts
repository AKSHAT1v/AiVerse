import { NextRequest, NextResponse } from 'next/server'
import { getConcepts } from '@/lib/db'
import { createClient } from '@/lib/supabase/server'

// Admin-only: this endpoint can return unapproved concepts. Must match proxy.ts.
const ADMIN_EMAIL = 'kartikverma0804@gmail.com'

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.email !== ADMIN_EMAIL) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const pending = searchParams.get('pending') === 'true'

    const concepts = await getConcepts({
      approved: pending ? false : undefined,
      search: searchParams.get('q') || undefined,
      status: searchParams.get('status') || undefined,
    })

    return NextResponse.json({ concepts })
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
