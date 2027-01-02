// Keep hints in the panel's own surface. Native X11 tooltips can stack below a pinned window.
export function installOverlayHints() {
  const tip = document.createElement('div');
  tip.setAttribute('role', 'tooltip');
  tip.style.cssText = [
    'position:fixed', 'z-index:2147483647', 'pointer-events:none', 'box-sizing:border-box',
    'max-width:min(300px, calc(100vw - 16px))', 'max-height:calc(100vh - 16px)',
    'overflow:hidden', 'overflow-wrap:anywhere', 'white-space:pre-line', 'padding:7px 10px',
    'background:#171322', 'color:#fff6e3', 'border:1px solid #ad9059', 'border-radius:7px',
    'font:500 12px/1.4 system-ui', 'box-shadow:0 3px 12px #0009'
  ].join(';');
  tip.hidden = true;
  document.body.append(tip);
  let owner: Element | null = null;
  let timer = 0;
  let label = '';
  function hide() {
    clearTimeout(timer);
    tip.hidden = true;
    if (owner && !owner.hasAttribute('title')) owner.setAttribute('title', label);
    owner = null;
  }
  document.addEventListener('pointerover', event => {
    if (!(event.target instanceof Element)) return;
    if (owner?.contains(event.target)) return;
    hide();
    const target = event.target.closest('[title]');
    const text = target?.getAttribute('title');
    if (!target || !text) return;
    owner = target;
    label = text;
    target.removeAttribute('title');
    timer = window.setTimeout(() => {
      if (!target.isConnected || target !== owner) return hide();
      tip.textContent = text;
      tip.style.left = '8px';
      tip.style.top = '8px';
      tip.hidden = false;
      const rect = target.getBoundingClientRect();
      const width = tip.offsetWidth, height = tip.offsetHeight;
      const below = rect.bottom + 6;
      const y = below + height < innerHeight - 8 ? below : rect.top - height - 6;
      tip.style.left = Math.max(8, Math.min(innerWidth - width - 8, event.clientX - width / 2)) + 'px';
      tip.style.top = Math.max(8, y) + 'px';
    }, 320);
  }, true);
  document.addEventListener('pointerout', event => {
    if (owner && (!(event.relatedTarget instanceof Node) || !owner.contains(event.relatedTarget))) hide();
  }, true);
  for (const type of ['pointerdown', 'scroll', 'keydown', 'pointercancel']) document.addEventListener(type, hide, true);
  window.addEventListener('blur', hide);
  window.addEventListener('resize', hide);
  new MutationObserver(() => {
    if (owner && (!owner.isConnected || owner.hasAttribute('title'))) hide();
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['title'] });
}
