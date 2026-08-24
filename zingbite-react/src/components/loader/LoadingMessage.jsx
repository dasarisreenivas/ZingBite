export default function LoadingMessage({ message }) {
  return (
    <p className="zb-loader-text">
      {message || 'Loading your experience...'}
    </p>
  );
}
