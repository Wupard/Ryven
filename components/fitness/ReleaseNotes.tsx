import React from 'react';
import Markdown from 'react-markdown';
import './releaseNotes.css';

export function ReleaseNotes({ notes, version }: { notes: string; version?: string }) {
  // The dialog and history card already show the version above the notes.
  const body = notes.replace(/^#\s+Ryven Android \d+\.\d+\.\d+\s*/i, '');
  const [summary, details] = body.split(/^## Ayrıntılar\s*$/m, 2);
  return <div className="release-notes">
    <Markdown allowedElements={['p','h1','h2','h3','h4','ul','ol','li','strong','em','br','code']} unwrapDisallowed>
      {summary}
    </Markdown>
    {details && version && <a href={`https://github.com/Wupard/Ryven/releases/tag/android-v${encodeURIComponent(version)}`}
      target="_blank" rel="noopener noreferrer">Tüm değişiklikleri görüntüle</a>}
  </div>;
}
