import React, { useEffect, useRef } from 'react';
import './ui.css';
export { default as FileDropzone } from './FileDropzone';

export function Button({ variant='primary', size='md', loading=false, children, disabled, className='', ...props }) {
  return <button {...props} disabled={disabled || loading} className={`ui-button ui-button--${variant} ${size==='md'?'':`ui-button--${size}`} ${className}`}>
    {loading && <span aria-hidden="true">◌</span>}{children}
  </button>;
}
export function IconButton({ label, children, className='', ...props }) {
  return <button {...props} type={props.type || 'button'} aria-label={label} title={label} className={`ui-icon-button ${className}`}>{children}</button>;
}
export function Badge({ children, className='' }) { return <span className={`ui-badge ${className}`}>{children}</span>; }
export function Card({ children, className='', ...props }) { return <section {...props} className={`ui-card ${className}`}>{children}</section>; }
export function FormField({ label, htmlFor, help, error, children, className='' }) { return <div className={`ui-field ${className}`}>
  {label && <label htmlFor={htmlFor}>{label}</label>}{children}{help && <span className="ui-field-help">{help}</span>}{error && <span className="ui-field-error" role="alert">{error}</span>}
</div>; }
export function Select(props) { return <select {...props} className={`ui-select ${props.className||''}`} />; }
export function Toolbar({ children, className='' }) { return <div className={`ui-toolbar ${className}`}>{children}</div>; }
export function EmptyState({ title, children, action }) { return <div className="ui-empty"><h3>{title}</h3>{children&&<p>{children}</p>}{action}</div>; }
export function Skeleton({ count=1, card=false }) { return <>{Array.from({length:count},(_,i)=><span key={i} className={`ui-skeleton ${card?'ui-skeleton--card':''}`} />)}</>; }
export function Toast({ message, onClose, type='success' }) { useEffect(()=>{if(!message)return undefined;const timer=setTimeout(onClose,4200);return()=>clearTimeout(timer)},[message,onClose]);return message?<div role="status" aria-live="polite" className={`ui-toast ui-toast--${type}`}>{message}<button type="button" className="ui-toast-close" aria-label="Fermer la notification" onClick={onClose}>×</button></div>:null; }
export function Modal({ open, title, children, footer, onClose, className='' }) {
  const dialog=useRef(null), previouslyFocused=useRef(null);
  const onCloseRef=useRef(onClose);
  onCloseRef.current=onClose;
  useEffect(()=>{
    if(!open)return undefined; previouslyFocused.current=document.activeElement; dialog.current?.focus();
    const key=(event)=>{if(event.key==='Escape')onCloseRef.current?.();if(event.key==='Tab'){const items=dialog.current?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[href]');if(!items?.length)return;const first=items[0],last=items[items.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}}};
    document.addEventListener('keydown',key); return()=>{document.removeEventListener('keydown',key);previouslyFocused.current?.focus?.()};
  },[open]);
  if(!open)return null;return <div className="ui-modal-overlay" onMouseDown={(e)=>{if(e.target===e.currentTarget)onClose?.()}}><section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`ui-modal ${className}`}><header className="ui-modal-head"><h2>{title}</h2></header><div className="ui-modal-body">{children}</div>{footer&&<footer className="ui-modal-foot">{footer}</footer>}</section></div>;
}
