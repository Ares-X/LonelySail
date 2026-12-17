'use strict';

// Diagnostic only: reconcile the automatic sailor's two existing projections
// of a confirmed glass delivery. This neither observes other transactions nor
// treats arrival, a click, or the wallet as a receipt.
function portPaymentEvidence(run) {
  if (run?.personality !== 'trader' || run.started !== true) return null;
  const windows = Array.isArray(run.traderPortWindows) ? run.traderPortWindows : [];
  const frames = [...(Array.isArray(run.samples) ? run.samples : []), run.terminal];
  const unique = (index, key, row) => index.set(key, index.has(key) ? null : row);
  const accepted = new Map(), paid = new Map(), byCargo = new Map();
  for (const frame of frames) {
    if (!Array.isArray(frame?.events)) continue;
    for (const event of frame.events) {
      if (event?.kind === 'cargo-accepted') unique(accepted, event.id, event);
      if (event?.kind === 'delivery-completed') unique(paid, event.id, event);
    }
  }
  for (const row of windows) if (row) unique(byCargo, row.id, row);

  const receipts = [];
  for (const row of byCargo.values()) {
    if (!row?.paid || typeof row.id !== 'string' || !row.id.trim() ||
        typeof row.origin !== 'string' || !row.origin ||
        typeof row.destination !== 'string' || !row.destination || row.origin === row.destination) continue;
    const from = accepted.get(row.id), to = paid.get(row.id);
    const sameRoute = event => event?.origin === row.origin && event.destination === row.destination;
    if (!sameRoute(from) || !sameRoute(to) ||
        to.reason !== 'new-freight-counter-and-ledger-receipt' ||
        !Number.isFinite(from.atSeconds) || from.atSeconds < 0 ||
        !Number.isFinite(to.atSeconds) || to.atSeconds <= from.atSeconds ||
        from.atSeconds !== row.acceptedAtSeconds || to.atSeconds !== row.paid.atSeconds ||
        !Number.isSafeInteger(to.amount) || to.amount <= 0 || to.amount !== row.paid.amount) continue;
    receipts.push({
      id: row.id,
      accepted: { port: row.origin, atGameSeconds: from.atSeconds },
      settled: { port: row.destination, atGameSeconds: to.atSeconds, grossSilver: to.amount }
    });
  }
  return receipts.length ? receipts : null;
}

module.exports = { portPaymentEvidence };
