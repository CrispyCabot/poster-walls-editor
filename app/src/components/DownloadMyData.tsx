import { useState } from 'react';
import { ApiError } from '../api/client.js';
import { fetchAccountExport } from '../api/fetchAccountExport.js';
import { useAuth } from '../auth/AuthProvider.js';
import { saveBlob } from '../download/saveBlob.js';

const FAILED = "Your data couldn't be downloaded right now. Try again in a few minutes.";

export function DownloadMyData() {
  const { accessToken } = useAuth();
  const [state, setState] = useState<'idle' | 'downloading' | 'failed'>('idle');
  const [message, setMessage] = useState(FAILED);

  async function download() {
    if (accessToken === null) return;
    setState('downloading');
    try {
      const { blob, filename } = await fetchAccountExport(accessToken);
      await saveBlob(blob, filename);
      setState('idle');
    } catch (err) {
      setMessage(err instanceof ApiError && err.code !== 'request_failed' ? err.message : FAILED);
      setState('failed');
    }
  }

  return (
    <section className="card" aria-labelledby="download-data-title">
      <h3 id="download-data-title">Download my data</h3>
      <p className="muted">
        A JSON file with your account, plan and every project you own, with its walls, posters and
        arrangements. Uploaded images are listed as links.
      </p>
      <p>
        <button type="button" disabled={state === 'downloading'} onClick={() => void download()}>
          {state === 'downloading' ? 'Preparing…' : 'Download my data'}
        </button>
      </p>
      {state === 'failed' && <p className="muted">{message}</p>}
    </section>
  );
}
