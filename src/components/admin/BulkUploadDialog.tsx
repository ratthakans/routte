import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Upload, Download, Loader2, CheckCircle2, AlertCircle, Server } from 'lucide-react';
import { toast } from 'sonner';

const TEMPLATE_COLS = [
  'name', 'type', 'category', 'explore_category', 'city', 'district', 'province',
  'address', 'lat', 'lng', 'phone', 'website', 'google_maps_url', 'price_range', 'description',
  'mood', 'opening_hours', 'dwell_minutes', 'crowd_level', 'tags', 'highlights',
  'best_time', 'suggested_for', 'photo_url',
  // Experience Object — the First 300 are written here, then imported.
  'story', 'host_name', 'host_role', 'since_year', 'moods',
];

const SAMPLE_ROW = [
  'Wat Pho', 'public', 'Temple', 'places', 'Bangkok', 'Phra Nakhon', 'Bangkok',
  '2 Sanam Chai Rd', '13.7465', '100.4927', '+6622268628', 'https://watpho.com',
  // Quoted — the URL has a comma in it, and unquoted it split into two
  // columns, so the template never imported back cleanly.
  '"https://maps.google.com/?q=13.7465,100.4927"',
  '$', 'Reclining Buddha temple', 'Serene', '08:00 – 18:30', '60', 'Busy',
  'unesco|heritage', 'reclining buddha|massage school', 'morning|sunset',
  'culture|photographer', '',
  // Quoted: a story is prose and will contain commas.
  '"Monks still teach traditional Thai massage in the east courtyard; the reclining Buddha is quietest in the first hour."',
  '', '', '', 'spiritual|quiet',
].join(',');

const downloadTemplate = () => {
  const csv = '\ufeff' + TEMPLATE_COLS.join(',') + '\n' + SAMPLE_ROW + '\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'routte-pois-template.csv';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
};

interface ImportJob {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  total: number;
  processed: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: { row: number; msg: string }[];
}

export const BulkUploadDialog = ({ open, onOpenChange, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void;
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [job, setJob] = useState<ImportJob | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<number | null>(null);

  // Reset when closed
  useEffect(() => {
    if (!open) {
      setFile(null);
      setJob(null);
      setSubmitting(false);
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    }
  }, [open]);

  // Poll active job every 1.5s until terminal
  useEffect(() => {
    if (!job || job.status === 'completed' || job.status === 'failed') return;
    pollRef.current = window.setInterval(async () => {
      const { data } = await supabase
        .from('poi_imports')
        .select('id, status, total, processed, inserted, updated, skipped, errors')
        .eq('id', job.id)
        .maybeSingle();
      if (data) setJob(data as any);
      if (data?.status === 'completed' || data?.status === 'failed') {
        if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
        if (data.status === 'completed') {
          toast.success(`Imported ${data.inserted} POIs`);
          onDone();
        } else {
          toast.error('Import failed — see error list');
        }
      }
    }, 1500);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [job?.id, job?.status, onDone]);

  const submit = async () => {
    if (!file) return;
    setSubmitting(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const adminId = sess.session?.user.id;
      if (!adminId) throw new Error('Not signed in');

      // 1. Create the import row so we get an importId
      const storagePath = `${adminId}/${Date.now()}-${file.name}`;
      const { data: imp, error: impErr } = await supabase
        .from('poi_imports')
        .insert({
          admin_id: adminId,
          filename: file.name,
          storage_path: storagePath,
          status: 'queued',
        })
        .select('id, status, total, processed, inserted, updated, skipped, errors')
        .single();
      if (impErr || !imp) throw impErr || new Error('Could not create import job');

      // 2. Upload the CSV to private storage
      const { error: upErr } = await supabase.storage
        .from('poi-imports')
        .upload(storagePath, file, { contentType: 'text/csv', upsert: false });
      if (upErr) throw upErr;

      // 3. Kick off server processing
      const { error: fnErr } = await supabase.functions.invoke('poi-import', {
        body: { importId: imp.id, storagePath },
      });
      if (fnErr) throw fnErr;

      setJob(imp as any);
      toast.success('Upload received — processing on server');
    } catch (e: any) {
      toast.error(e.message || 'Upload failed');
    } finally {
      setSubmitting(false);
    }
  };

  const progress = job && job.total > 0 ? Math.round((job.processed / job.total) * 100) : 0;
  const terminal = job?.status === 'completed' || job?.status === 'failed';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Server className="w-4 h-4 text-accent" /> Bulk upload POIs
          </DialogTitle>
          <DialogDescription>
            Upload a CSV — processing runs on the server, so you can close this dialog and come back.
            Missing coordinates are geocoded automatically. Rows with the same Google place_id are
            updated instead of duplicated.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!job && (
            <>
              <div className="flex gap-2 flex-wrap">
                <Button variant="outline" size="sm" onClick={downloadTemplate} className="gap-2">
                  <Download className="w-3.5 h-3.5" /> Download template
                </Button>
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} className="gap-2">
                  <Upload className="w-3.5 h-3.5" /> Choose CSV
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                {file && (
                  <span className="text-xs text-muted-foreground self-center">
                    {file.name} · {(file.size / 1024).toFixed(1)} KB
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Tip: fill <code className="text-foreground">story</code>, <code className="text-foreground">host_name</code> and
                <code className="text-foreground">best_time</code> to make a place route-ready on import. Blank story cells never
                erase an existing story. Paid tiers no longer exist — a <code className="text-foreground">subscription_tier</code> column is ignored.
              </p>
            </>
          )}

          {job && (
            <div className="space-y-3">
              <div className="flex gap-2 flex-wrap text-xs">
                <Badge variant={job.status === 'completed' ? 'default' : job.status === 'failed' ? 'destructive' : 'secondary'} className="gap-1 capitalize">
                  {!terminal && <Loader2 className="w-3 h-3 animate-spin" />}
                  {job.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                  {job.status === 'failed' && <AlertCircle className="w-3 h-3" />}
                  {job.status}
                </Badge>
                <Badge variant="outline">{job.processed} / {job.total} rows</Badge>
                <Badge variant="default" className="gap-1"><CheckCircle2 className="w-3 h-3" /> {job.inserted} inserted</Badge>
                {job.skipped > 0 && (
                  <Badge variant="destructive" className="gap-1">
                    <AlertCircle className="w-3 h-3" /> {job.skipped} skipped
                  </Badge>
                )}
              </div>

              <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full bg-gradient-accent transition-all"
                  style={{ width: `${terminal ? 100 : progress}%` }}
                />
              </div>

              {job.errors && job.errors.length > 0 && (
                <div className="border hairline rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-secondary/50 sticky top-0">
                      <tr>
                        <th className="text-left p-2 w-16">Row</th>
                        <th className="text-left p-2">Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {job.errors.slice(0, 200).map((e, i) => (
                        <tr key={i} className="border-t hairline">
                          <td className="p-2 font-mono-data text-muted-foreground">{e.row || '—'}</td>
                          <td className="p-2 text-destructive">{e.msg}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          {!job && (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={!file || submitting} className="gap-2">
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Start import
              </Button>
            </>
          )}
          {job && terminal && (
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          )}
          {job && !terminal && (
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close (job keeps running)
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
