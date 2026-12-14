"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, RefreshCw, FileText, Download, Printer, Eye, CalendarDays, GraduationCap, FolderOpen, AlertCircle, X, CheckCircle2 } from 'lucide-react';

const inputStyle = {
  width: '100%', minWidth: 0, border: '1px solid #dce6e8', borderRadius: 11,
  padding: '11px 12px', color: '#213a45', background: '#fff', fontSize: 12,
  outlineColor: '#0f6e56', boxSizing: 'border-box',
};

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function ApplicationDocumentsPanel() {
  const [filters, setFilters] = useState({ search: '', course: '', from: '', to: '' });
  const [records, setRecords] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    return params.toString();
  }, [filters]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/admin/application-documents?${query}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load application documents.');
      setRecords(data.applications || []);
      setCourses(data.courses || []);
    } catch (err) {
      setError(err.message || 'Could not load application documents.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => { refresh(); }, [refresh]);

  const available = records.filter(row => row.application_pdf_status === 'available' && row.application_pdf_path).length;
  const unavailable = records.length - available;

  return (
    <section style={{ color: '#203b49' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
        <div>
          <div style={{ color: '#0f6e56', fontSize: 10, fontWeight: 900, letterSpacing: '.16em', textTransform: 'uppercase', marginBottom: 8 }}>Admissions workspace</div>
          <h2 style={{ fontFamily: 'var(--serif)', margin: 0, fontSize: 29, color: '#183444' }}>Application Documents</h2>
          <p style={{ color: '#71818a', margin: '7px 0 0', fontSize: 13, maxWidth: 620, lineHeight: 1.6 }}>Every student's submitted application form, organised in one secure place. Preview, download or print without searching the admissions inbox.</p>
        </div>
        <button type="button" onClick={refresh} disabled={loading} style={{ border: '1px solid #dce6e8', background: '#fff', color: '#244653', borderRadius: 11, padding: '11px 15px', display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 750, fontSize: 12, cursor: 'pointer' }}><RefreshCw size={14} />{loading ? 'Refreshing…' : 'Refresh library'}</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 20 }}>
        <div style={{ padding: 18, border: '1px solid #e5edef', borderRadius: 16, background: 'linear-gradient(135deg,#f5faf8,#fff)' }}>
          <div style={{ color: '#75878d', fontSize: 11, fontWeight: 750, marginBottom: 10 }}>Matching applications</div>
          <div style={{ fontSize: 27, fontWeight: 850, letterSpacing: '-.04em' }}>{loading ? '—' : records.length}</div>
          <div style={{ color: '#8b999e', fontSize: 10, marginTop: 4 }}>Based on current filters</div>
        </div>
        <div style={{ padding: 18, border: '1px solid #e5edef', borderRadius: 16, background: '#fff' }}>
          <div style={{ color: '#75878d', fontSize: 11, fontWeight: 750, marginBottom: 10 }}>Documents ready</div>
          <div style={{ fontSize: 27, fontWeight: 850, color: '#0f7658', letterSpacing: '-.04em' }}>{loading ? '—' : available}</div>
          <div style={{ color: '#8b999e', fontSize: 10, marginTop: 4 }}>Secure PDFs available to staff</div>
        </div>
        <div style={{ padding: 18, border: '1px solid #e5edef', borderRadius: 16, background: '#fff' }}>
          <div style={{ color: '#75878d', fontSize: 11, fontWeight: 750, marginBottom: 10 }}>Needs attention</div>
          <div style={{ fontSize: 27, fontWeight: 850, color: unavailable ? '#a66a25' : '#203b49', letterSpacing: '-.04em' }}>{loading ? '—' : unavailable}</div>
          <div style={{ color: '#8b999e', fontSize: 10, marginTop: 4 }}>Older or not-yet-stored submissions</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,1.5fr) repeat(3,minmax(145px,1fr))', gap: 10, padding: 14, border: '1px solid #e6edef', borderRadius: 15, background: '#fbfcfc', marginBottom: 16 }}>
        <div style={{ position: 'relative' }}><Search size={15} style={{ position: 'absolute', left: 12, top: 13, color: '#83949a' }} /><input aria-label="Search applications" value={filters.search} onChange={e => setFilters(f => ({ ...f, search: e.target.value }))} placeholder="Search applicant, phone, email…" style={{ ...inputStyle, paddingLeft: 36 }} /></div>
        <select aria-label="Filter by course" value={filters.course} onChange={e => setFilters(f => ({ ...f, course: e.target.value }))} style={inputStyle}><option value="">All courses</option>{courses.map(course => <option key={course} value={course}>{course}</option>)}</select>
        <input aria-label="From date" type="date" value={filters.from} onChange={e => setFilters(f => ({ ...f, from: e.target.value }))} style={inputStyle} />
        <input aria-label="To date" type="date" value={filters.to} min={filters.from || undefined} onChange={e => setFilters(f => ({ ...f, to: e.target.value }))} style={inputStyle} />
      </div>

      {error ? <div role="alert" style={{ padding: 17, border: '1px solid #f0d5ce', borderRadius: 13, background: '#fff8f6', color: '#9b3d2f', display: 'flex', gap: 10, alignItems: 'center', fontSize: 13 }}><AlertCircle size={17} />{error}</div> : null}

      <div style={{ border: '1px solid #e5edef', borderRadius: 16, overflow: 'hidden', background: '#fff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '15px 17px', borderBottom: '1px solid #edf1f2' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><FolderOpen size={17} color="#0f6e56" /><strong style={{ fontSize: 13 }}>Submitted applications</strong></div>
          <span style={{ color: '#829197', fontSize: 11 }}>{records.length} records</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 790, borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead><tr style={{ background: '#f7f9f9' }}>{['Applicant','Course','Submitted','Document','Actions'].map(label => <th key={label} style={{ padding: '12px 15px', color: '#7b8a90', fontSize: 10, fontWeight: 850, letterSpacing: '.08em', textTransform: 'uppercase' }}>{label}</th>)}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5} style={{ padding: 36, textAlign: 'center', color: '#829197', fontSize: 12 }}>Loading secure application library…</td></tr> :
                records.map(row => {
                  const ready = row.application_pdf_status === 'available' && row.application_pdf_path;
                  const previewUrl = `/api/admin/application-documents/${row.id}?mode=preview`;
                  const downloadUrl = `/api/admin/application-documents/${row.id}?mode=download`;
                  return <tr key={row.id} style={{ borderTop: '1px solid #edf1f2' }}>
                    <td style={{ padding: '14px 15px' }}>
                      <div style={{ color: '#203b49', fontSize: 12, fontWeight: 800 }}>{row.applicant_name}</div>
                      <div style={{ color: '#89979c', fontSize: 10, marginTop: 4 }}>{row.email} · {row.phone}</div>
                    </td>
                    <td style={{ padding: '14px 15px', color: '#176b55', fontSize: 11, fontWeight: 750 }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><GraduationCap size={14} />{row.course}</span></td>
                    <td style={{ padding: '14px 15px', color: '#71818a', fontSize: 11, whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={13} />{formatDate(row.created_at)}</span></td>
                    <td style={{ padding: '14px 15px' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 99, padding: '6px 9px', background: ready ? '#eaf6f0' : '#fff5e8', color: ready ? '#176b55' : '#98621f', fontSize: 10, fontWeight: 800 }}>{ready ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}{ready ? 'PDF ready' : 'Not available'}</span></td>
                    <td style={{ padding: '12px 15px' }}>
                      {ready ? <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <button type="button" onClick={() => setPreview({ name: row.applicant_name, url: previewUrl, downloadUrl })} title="Preview application" style={{ border: '1px solid #dce7e8', background: '#fff', borderRadius: 9, padding: '8px 9px', color: '#244653', cursor: 'pointer' }}><Eye size={15} /></button>
                        <a href={downloadUrl} title="Download application" style={{ border: '1px solid #dce7e8', background: '#fff', borderRadius: 9, padding: '8px 9px', color: '#244653', display: 'inline-flex' }}><Download size={15} /></a>
                        <a href={previewUrl} target="_blank" rel="noreferrer" title="Open PDF to print" style={{ border: '1px solid #dce7e8', background: '#fff', borderRadius: 9, padding: '8px 9px', color: '#244653', display: 'inline-flex' }}><Printer size={15} /></a>
                      </div> : <span style={{ color: '#98a4a8', fontSize: 10 }}>No stored PDF for this submission</span>}
                    </td>
                  </tr>;
                })}
              {!loading && !error && records.length === 0 ? <tr><td colSpan={5} style={{ padding: 42, textAlign: 'center' }}><FileText size={28} color="#9aabad" style={{ margin: '0 auto 10px' }} /><div style={{ color: '#344e58', fontSize: 13, fontWeight: 800 }}>No applications match these filters</div><div style={{ color: '#87969b', fontSize: 11, marginTop: 5 }}>Try a different course, date range or search term.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      {preview ? <div role="dialog" aria-modal="true" aria-label="Application PDF preview" style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(10,25,31,.68)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18 }}>
        <div style={{ width: 'min(1100px,100%)', height: 'min(88vh,900px)', background: '#fff', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,.25)' }}>
          <div style={{ padding: '13px 17px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid #e8eef0' }}>
            <div><div style={{ fontSize: 13, fontWeight: 850, color: '#203b49' }}>{preview.name}</div><div style={{ color: '#849298', fontSize: 10, marginTop: 3 }}>Student-submitted application form</div></div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <a href={preview.downloadUrl} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#0f6e56', color: '#fff', textDecoration: 'none', borderRadius: 9, padding: '9px 12px', fontSize: 11, fontWeight: 800 }}><Download size={13} />Download</a>
              <button type="button" onClick={() => setPreview(null)} aria-label="Close preview" style={{ border: '1px solid #dce6e8', background: '#fff', borderRadius: 9, padding: 8, cursor: 'pointer', color: '#405761' }}><X size={16} /></button>
            </div>
          </div>
          <iframe title={`Application form for ${preview.name}`} src={preview.url} style={{ width: '100%', flex: 1, border: 0, background: '#eef2f3' }} />
        </div>
      </div> : null}
    </section>
  );
}
