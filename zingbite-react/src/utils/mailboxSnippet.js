export function mailboxSnippet(body) {
  if (!body) return '';
  // Inert template contents cannot execute scripts or fetch message images.
  const template = document.createElement('template');
  template.innerHTML = String(body);
  const fragment = template.content;
  fragment.querySelectorAll('head, title, style, script, noscript, svg, [hidden]').forEach(node => node.remove());
  fragment.querySelectorAll('br, p, div, td, li, h1, h2, h3').forEach(node => node.after(' '));
  const text = fragment.textContent.replace(/\s+/g, ' ').trim();
  return text.length > 92 ? text.slice(0, 92) + '...' : text;
}
