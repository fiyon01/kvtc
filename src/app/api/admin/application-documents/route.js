import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isAdminRequest } from '@/lib/adminAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getAdminFallbackPassword() {
  try {
    const db = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'db.json'), 'utf8'));
    return db.security?.password || '';
  } catch {
    return '';
  }
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || url.startsWith('your_')) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function GET(req) {
  if (!isAdminRequest(req, getAdminFallbackPassword())) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const course = searchParams.get('course') || '';
    const from = searchParams.get('from') || '';
    const to = searchParams.get('to') || '';
    const search = (searchParams.get('search') || '').trim();

    let query = supabase
      .from('admission_applications')
      .select('id, applicant_name, email, phone, course, payment_reference, created_at, application_pdf_path, application_pdf_name, application_pdf_uploaded_at')
      .not('application_pdf_path', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1000);

    if (course) query = query.eq('course', course);
    if (from) query = query.gte('created_at', new Date(from + 'T00:00:00.000Z').toISOString());
    if (to) query = query.lt('created_at', new Date(new Date(to + 'T00:00:00.000Z').getTime() + 86400000).toISOString());

    const { data, error } = await query;
    if (error) throw error;

    const needle = search.toLocaleLowerCase();
    const applications = (data || []).filter(row => !needle || [
      row.applicant_name, row.email, row.phone, row.course, row.payment_reference,
    ].join(' ').toLocaleLowerCase().includes(needle));

    const courses = [...new Set((data || []).map(row => row.course).filter(Boolean))].sort((a, b) => a.localeCompare(b));

    return NextResponse.json({
      source: 'supabase',
      total: applications.length,
      courses,
      applications,
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    console.error('[Admin Application Documents] Query failed:', error.message);
    return NextResponse.json({ error: 'Could not load submitted application documents.' }, { status: 503 });
  }
}
