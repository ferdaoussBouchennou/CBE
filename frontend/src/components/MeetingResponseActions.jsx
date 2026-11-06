import { useState } from 'react';
import Icon from './Icon';
import './MeetingResponseActions.css';

export default function MeetingResponseActions({ meetingId, response, disabled = false, onRespond }) {
  const [isDeclineOpen, setIsDeclineOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitResponse = async (value, motif = null) => {
    setIsSubmitting(true);
    try {
      const saved = await onRespond(meetingId, value, motif);
      if (saved !== false && value === 'REFUSE') {
        setIsDeclineOpen(false);
        setReason('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeDecline = () => {
    if (isSubmitting) return;
    setIsDeclineOpen(false);
    setReason('');
  };

  return (
    <>
      <div className="meeting-response-actions" aria-label="Répondre à l’invitation">
        {response !== 'ACCEPTE' && (
          <button
            type="button"
            className="meeting-response-btn accept"
            disabled={disabled || isSubmitting}
            onClick={() => submitResponse('ACCEPTE')}
          >
            <Icon name="check" size={14} />
            {response === 'REFUSE' ? 'Changer ma réponse' : 'Accepter'}
          </button>
        )}
        {response !== 'REFUSE' && (
          <button
            type="button"
            className="meeting-response-btn decline"
            disabled={disabled || isSubmitting}
            onClick={() => setIsDeclineOpen(true)}
          >
            Décliner
          </button>
        )}
      </div>

      {isDeclineOpen && (
        <div className="meeting-response-backdrop" onClick={closeDecline}>
          <section
            className="meeting-response-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`decline-title-${meetingId}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="meeting-response-dialog-heading">
              <span className="meeting-response-dialog-icon"><Icon name="alertCircle" size={18} /></span>
              <div>
                <h3 id={`decline-title-${meetingId}`}>Décliner l’invitation</h3>
                <p>Indiquez brièvement la raison pour informer l’organisateur.</p>
              </div>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (reason.trim()) submitResponse('REFUSE', reason.trim());
              }}
            >
              <label htmlFor={`decline-reason-${meetingId}`}>Motif du refus <span aria-hidden="true">*</span></label>
              <textarea
                id={`decline-reason-${meetingId}`}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Ex. Je ne suis pas disponible à cette date."
                rows={4}
                maxLength={500}
                required
                autoFocus
              />
              <div className="meeting-response-dialog-footer">
                <span>{reason.length}/500</span>
                <button type="button" className="meeting-response-cancel" onClick={closeDecline} disabled={isSubmitting}>Retour</button>
                <button type="submit" className="meeting-response-confirm" disabled={disabled || isSubmitting || !reason.trim()}>
                  {isSubmitting ? 'Envoi…' : 'Confirmer le refus'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
