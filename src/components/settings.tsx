'use client';
import { useState } from 'react';
import {
  Server,
  Database,
  Cloud,
  Shield,
  Play,
  Square,
  RefreshCw,
  Download,
  Save,
  MapPin,
  Info,
} from 'lucide-react';
import { Badge, Countdown, ErrorLine, FormField, useNow } from './common';
import { api, stream, type SettingsView } from './types';
export function SettingsPage({
  settings,
  onRefresh,
}: {
  settings: SettingsView;
  onRefresh: () => void;
}) {
  const [name, setName] = useState(settings.ownerName),
    [pub, setPub] = useState(settings.publicRead),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [logs, setLogs] = useState<string[]>([]),
    [saved, setSaved] = useState(false);
  const now = useNow();
  const warm = Boolean(
    settings.sandboxId && settings.expiresAt && +new Date(settings.expiresAt) > now,
  );
  const action = async (a: 'build' | 'warm' | 'stop') => {
    if (
      a === 'build' &&
      !confirm('Create a new compiler snapshot? This uses Sandbox compute and snapshot storage.')
    )
      return;
    setBusy(true);
    setError('');
    setLogs([]);
    try {
      await stream('/api/admin/sandbox', { action: a }, (e) => {
        if (e.message) setLogs((l) => [...l, e.message!]);
      });
      onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Settings</h1>
          <p>Manage the judging environment, access and contest backups.</p>
        </div>
        <Badge tone="info">
          <MapPin size={14} /> Singapore · sin1
        </Badge>
      </div>
      <ErrorLine error={error} />
      <div className="settings-grid">
        <section className="panel form-body">
          <div className="section-title">
            <Server size={20} />
            <h2>Vercel Sandbox monitor</h2>
          </div>
          <div className="monitor-state">
            <span className={'status-dot ' + (warm ? 'warm' : '')} />
            <div>
              <h3>
                {!settings.snapshotId
                  ? 'Not configured'
                  : warm
                    ? 'Warm'
                    : settings.sandboxId
                      ? 'Expired'
                      : 'Sleeping'}
              </h3>
              <p>
                {warm
                  ? 'Ready to judge submissions'
                  : settings.snapshotId
                    ? 'Snapshot ready. Sandbox starts on demand.'
                    : 'Build a compiler snapshot before judging.'}
              </p>
            </div>
          </div>
          <dl className="kv">
            <dt>Snapshot ID</dt>
            <dd className="mono">{settings.snapshotId || 'Not built'}</dd>
            <dt>Sandbox name</dt>
            <dd className="mono">{settings.sandboxId || 'No active lease'}</dd>
            <dt>Lease remaining</dt>
            <dd>{settings.expiresAt && warm ? <Countdown end={settings.expiresAt} /> : '—'}</dd>
            <dt>Compute allocation</dt>
            <dd>1 vCPU · 2 GB RAM</dd>
            <dt>Region</dt>
            <dd>sin1</dd>
          </dl>
          <div className="actions wrap">
            <button
              className="primary"
              disabled={busy || settings.busy}
              onClick={() => void action('build')}
            >
              <RefreshCw size={16} />
              {settings.snapshotId ? 'Rebuild judge snapshot' : 'Build judge snapshot'}
            </button>
            <button
              className="secondary"
              disabled={busy || settings.busy || !settings.snapshotId}
              onClick={() => void action('warm')}
            >
              <Play size={16} /> Warm up sandbox
            </button>
            <button
              className="danger-btn"
              disabled={busy || settings.busy || !settings.sandboxId}
              onClick={() => void action('stop')}
            >
              <Square size={16} /> Stop sandbox now
            </button>
          </div>
          {(busy || logs.length > 0) && (
            <pre className="monitor-log">{logs.join('\n') || 'Connecting…'}</pre>
          )}
          <div className="notice">
            <Info size={17} />
            <div>
              <strong>Hobby usage reminders</strong>
              <p>
                45-minute maximum continuous session; 40-minute application lease. 5,000 sandbox
                creations/month, 5 active CPU hours and 420 GB-hours provisioned memory included at
                the time of writing. Stop the VM when idle. Check your Vercel usage dashboard for
                current limits.
              </p>
            </div>
          </div>
        </section>
        <div className="manager-right">
          <section className="panel form-body">
            <div className="section-title">
              <Shield size={19} />
              <h2>Owner and visibility</h2>
            </div>
            <FormField label="Display name">
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
              />
            </FormField>
            <label className="check-line">
              <input
                type="checkbox"
                checked={pub}
                onChange={(e) => {
                  setPub(e.target.checked);
                  setSaved(false);
                }}
              />
              <div>
                <strong>Allow public read-only viewing</strong>
                <p>
                  Visitors can view problems and scoreboard, but cannot judge, upload, edit or
                  inspect private submissions.
                </p>
              </div>
            </label>
            <button
              className="secondary"
              onClick={async () => {
                setError('');
                try {
                  await api('/api/admin/settings', { ownerName: name, publicRead: pub });
                  setSaved(true);
                  onRefresh();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              <Save size={16} />
              {saved ? 'Saved' : 'Save settings'}
            </button>
          </section>
          <section className="panel form-body">
            <div className="section-title">
              <Database size={19} />
              <h2>Contest backup</h2>
            </div>
            <p className="muted">
              Export contests, problem metadata, inline tests, submission source and judging
              history. Blob paths are included; separate Blob downloads are required for a full
              binary backup.
            </p>
            <a className="secondary" href="/api/admin/export" download>
              <Download size={16} /> Export JSON backup
            </a>
          </section>
          <section className="panel form-body">
            <div className="section-title">
              <Cloud size={18} />
              <h2>Deployment</h2>
            </div>
            <dl className="kv">
              <dt>Compute</dt>
              <dd>Vercel Functions + Sandbox</dd>
              <dt>Database</dt>
              <dd>PostgreSQL</dd>
              <dt>Storage</dt>
              <dd>Private Vercel Blob</dd>
              <dt>Isolation</dt>
              <dd>Network denied · serialized lease</dd>
            </dl>
            <a
              href="https://vercel.com/dashboard"
              target="_blank"
              rel="noreferrer"
              className="secondary"
            >
              Open Vercel dashboard
            </a>
          </section>
        </div>
      </div>
    </>
  );
}
