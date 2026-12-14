-- Store student-submitted application PDFs privately in Supabase Storage.
-- Run once in the Supabase SQL Editor before deploying the application-document feature.

ALTER TABLE public.admission_applications
  ADD COLUMN IF NOT EXISTS application_pdf_path TEXT,
  ADD COLUMN IF NOT EXISTS application_pdf_name TEXT,
  ADD COLUMN IF NOT EXISTS application_pdf_uploaded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS application_pdf_status TEXT NOT NULL DEFAULT 'pending';

CREATE INDEX IF NOT EXISTS admission_applications_course_created_idx
  ON public.admission_applications (course, created_at DESC);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('kvtc-application-documents', 'kvtc-application-documents', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf'];

-- No public or authenticated storage policies are created.
-- Only the server-side service role can access these files; admin routes enforce the KVTC session.
