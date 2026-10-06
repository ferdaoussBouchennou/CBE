// src/components/Logo.jsx
import logoImg from '../assets/logo.png';

export default function Logo({ inverted = false, height = 48, className = '' }) {
  return (
    <div
      className={`logo-crop ${inverted ? 'logo-inverted' : ''} ${className}`}
      style={{ display: 'inline-flex', alignItems: 'center' }}
    >
      <img
        src={logoImg}
        alt="CBE"
        style={{
          height: `${height}px`,
          width: 'auto',
          maxHeight: `${height}px`,
          objectFit: 'contain',
          filter: inverted ? 'brightness(0) invert(1)' : 'none',
          display: 'block',
        }}
      />
    </div>
  );
}
