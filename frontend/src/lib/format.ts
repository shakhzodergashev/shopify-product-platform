/** "98.00" + "USD" -> "$98.00". Prices stay strings from the API (exact money). */
export function formatMoney(amount: string | null, currency: string | null): string {
  if (amount === null) return '—';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency ?? 'USD' }).format(
      Number(amount), // only for display; we never calculate with it
    );
  } catch {
    return `${amount} ${currency ?? ''}`.trim();
  }
}

export function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Product descriptions are HTML from a third-party store. We never inject that HTML
 * into the page (it could contain scripts). We only show its text.
 */
export function htmlToText(html: string | null): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}
