import React from 'react';
import Markdown from 'react-markdown';
import './releaseNotes.css';

export function ReleaseNotes({ notes }: { notes: string }) {
  // The dialog and history card already show the version above the notes.
  const body = notes.replace(/^#\s+Ryven Android \d+\.\d+\.\d+\s*/i, '');
  return <div className="release-notes">
    <Markdown allowedElements={['p','h1','h2','h3','h4','ul','ol','li','strong','em','br','code']} unwrapDisallowed>
      {body}
    </Markdown>
  </div>;
}
