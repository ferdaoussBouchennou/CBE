import React, { useRef, useState } from 'react';
import Icon from '../Icon';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = /\.(pdf|png|jpe?g|gif|webp|bmp|doc|docx|xls|xlsx|ppt|pptx)$/i;
const ACCEPT = '.pdf,image/*,.doc,.docx,.xls,.xlsx,.ppt,.pptx';

export default function FileDropzone({ file, onChange, disabled = false, id, label = 'Glissez un fichier ou parcourez', className = '' }) {
  const input = useRef(null);
  const [error, setError] = useState('');
  const choose = (next) => {
    setError('');
    if (!next) return;
    if (next.size > MAX_BYTES) { onChange?.(null); return setError('Le fichier dépasse la taille maximale de 10 Mo.'); }
    if (!ALLOWED.test(next.name || '')) { onChange?.(null); return setError('Type non autorisé. Utilisez un PDF, une image ou un fichier Office.'); }
    onChange?.(next);
  };
  const size = file ? file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} Ko` : `${(file.size / (1024 * 1024)).toFixed(1)} Mo` : '';
  return <div className={`ui-file-dropzone-wrap ${className}`}>
    {!file ? <button type="button" className="ui-file-dropzone" disabled={disabled} onClick={() => input.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!disabled) choose(e.dataTransfer.files?.[0]); }}>
      <Icon name="upload" size={18}/><span>{label}</span>
      <input ref={input} id={id} className="ui-file-input-hidden" type="file" accept={ACCEPT} disabled={disabled} onClick={e=>e.stopPropagation()} onChange={e => { choose(e.target.files?.[0]); e.target.value = ''; }}/>
    </button> : <div className="ui-file-chip ui-file-dropzone-chip">
      <Icon name="file" size={15}/><span className="ui-file-chip-name" title={file.name}>{file.name}</span><span className="ui-file-chip-size">{size}</span>
      <button type="button" className="ui-icon-button ui-file-remove" aria-label="Retirer le fichier" title="Retirer le fichier" disabled={disabled} onClick={() => { onChange?.(null); setError(''); }}><span aria-hidden="true">×</span></button>
    </div>}
    {error && <span role="alert" className="ui-field-error ui-file-dropzone-error">{error}</span>}
  </div>;
}
