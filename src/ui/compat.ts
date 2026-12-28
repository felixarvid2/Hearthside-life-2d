// Small, feature-detected fallbacks for the methods used by the bundled game on
// older mobile WebViews. Never replace a method supplied by the browser.
function fallback(target: object, key: string, value: Function) {
  if (!(key in target)) Object.defineProperty(target, key, { value, writable: true, configurable: true });
}

for (const prototype of [Element.prototype, DocumentFragment.prototype]) {
  fallback(
    prototype,
    'replaceChildren',
    function (this: Element | DocumentFragment, ...children: (Node | string)[]) {
      const fragment = document.createDocumentFragment();
      fragment.append(...children);
      this.textContent = '';
      this.appendChild(fragment);
    },
  );
}
for (const prototype of [Array.prototype, String.prototype]) {
  fallback(prototype, 'at', function (this: ArrayLike<unknown>, index: number) {
    const n = Math.trunc(index) || 0;
    return this[n < 0 ? this.length + n : n];
  });
}
fallback(Array.prototype, 'findLastIndex', function <
  T,
>(this: T[], test: (item: T, index: number, items: T[]) => unknown, owner?: unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (test.call(owner, this[i]!, i, this)) return i;
  return -1;
});
fallback(String.prototype, 'replaceAll', function (this: string, key: string, replacement: string) {
  // Only literal, non-empty tokens occur in dialogue templates and garment IDs.
  return String(this).split(key).join(replacement);
});
fallback(Blob.prototype, 'text', function (this: Blob) {
  return new Response(this).text();
});
