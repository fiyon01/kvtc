import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isAdminRequest } from '@/lib/adminAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getFallbackPassword() {
  try {
    const db = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'db.json'), 'utf8'));
    return db.security?.password || '';
  } catch {
    return '';
  }
}

export async function GET(req, { params }) {
  if (!isAdminRequest(req, getFallbackPassword())) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id || '')) {
    return NextResponse.json({ error: 'Invalid application ID.' }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || url.startsWith('your_')) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

  try {
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: application, error } = await supabase
      .from('admission_applications')
      .select('application_pdf_path, application_pdf_name')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    if (!application?.application_pdf_path) {
      return NextResponse.json({ error: 'The submitted application PDF is not available for this record.' }, { status: 404 });
    }

    const mode = new URL(req.url).searchParams.get('mode') === 'download';
    const filename = (application.application_pdf_name || 'KVTC-Application.pdf').replace(/[\\r\\n"]/g, '_');
    const { data, error: signedError } = await supabase.storage
      .from('kvtc-application-documents')
      .createSignedUrl(application.application_pdf_path, 60, mode ? { download: filename } : { download: false });

    if (signedError || !data?.signedUrl) throw signedError || new Error('Could not create a secure document link.');
    return NextResponse.redirect(data.signedUrl, {
      status: 302,
      headers: { 'Cache-Control': 'private, no-store, max-age=0' },
    });
  } catch (error) {
    console.error('[Admin Application Document] Access failed:', error.message);
    return NextResponse.json({ error: 'Could not open this application document.' }, { status: 503 });
  }
}
