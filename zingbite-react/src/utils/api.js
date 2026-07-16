export const getWebSocketHost = () => {
  if (import.meta.env.VITE_BACKEND_URL) {
    return import.meta.env.VITE_BACKEND_URL.replace(/^https?:\/\//, '');
  }
  return window.location.port === '5173' ? 'localhost:8090' : window.location.host;
};
