import { useTheme } from '../../context/ThemeContext';
import ZingBiteLogo from './ZingBiteLogo';
import NeonStrands from './NeonStrands';
import LoadingDots from './LoadingDots';
import '../../styles/loader.css';

/**
 * Inline ZingBite branded loader for page sections and dashboard screens.
 * Features the signature ZingBite flame logo, the 3 glowing neon strands,
 * contextual title/message, and the pulsing loading dots.
 *
 * @param {string}  [title]       – Bold heading text (e.g. "Loading admin command center")
 * @param {string}  [message]     – Subtitle text (e.g. "Preparing live operations data.")
 * @param {number}  [logoSize]    – Logo SVG size in pixels (optional)
 * @param {string}  [minHeight]   – CSS min-height for the container (default: '320px')
 */
export default function ZingBiteInlineLoader({
  title,
  message,
  logoSize,
  minHeight = '320px',
}) {
  const theme = useTheme();
  const darkMode = theme?.darkMode ?? true;

  return (
    <div className="zb-inline-loader" style={{ minHeight }} role="status" aria-label="ZingBite loading">
      <div className="zb-loader-content">
        <ZingBiteLogo size={logoSize} />
        <NeonStrands darkMode={darkMode} />
        {title && <h2 className="zb-inline-loader-title">{title}</h2>}
        {message && <p className="zb-inline-loader-message">{message}</p>}
        {!title && !message && (
          <p className="zb-loader-text">Loading your experience...</p>
        )}
        <LoadingDots darkMode={darkMode} />
      </div>
    </div>
  );
}
