import { useTheme } from '../../context/ThemeContext';
import ZingBiteLogo from './ZingBiteLogo';
import NeonStrands from './NeonStrands';
import LoadingMessage from './LoadingMessage';
import LoadingDots from './LoadingDots';
import '../../styles/loader.css';

export default function ZingBiteLoader({ title, message }) {
  const theme = useTheme();
  const darkMode = theme?.darkMode ?? true;

  return (
    <div className="zb-loader" role="status" aria-label="ZingBite loading">
      <div className="zb-loader-content">
        <ZingBiteLogo />
        <NeonStrands darkMode={darkMode} />
        {title && <h2 className="zb-inline-loader-title">{title}</h2>}
        <LoadingMessage message={message} />
        <LoadingDots darkMode={darkMode} />
      </div>
    </div>
  );
}
