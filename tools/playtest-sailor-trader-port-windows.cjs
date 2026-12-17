'use strict';

// A normal collector burst asks for at most 5 game seconds and can overshoot
// by one 1.2-second advanceFrame. Larger gaps (or missing snapshots) cannot
// witness a crossing. Neither this bound nor the tracker drives the game.
const maxBetweenReadsS = 5 + 1.2 + 1e-6;
const aboard = s => s?.underway === true && s.sailedState === 'aboard' && s.paused === false && s.halted === false;
const readHarbour = s => s?.harbour === null || typeof s?.harbour === 'string' && s.harbour.length > 0;
const time = t => Number.isFinite(t) && t >= 0;
const mark = (t, s) => ({ t, harbour:s.harbour, pilot:s.pilot ?? null });
const bracket = (a, b) => ({ afterSeconds:a.t, bySeconds:b.t, pilot:b.pilot });
const flag = value => typeof value === 'boolean' ? value : null;

function createTraderPortWindows() {
  let current = null, previous = null, lastAt = null;

  // Only the original same-port/transaction receipt may start a leg.
  function accept(at, state, receipt) {
    const cargo = receipt?.cargo;
    if (current || receipt?.state !== 'confirmed' || !time(at) || !aboard(state) ||
        cargo?.kind !== 'glass' || !cargo.id || !cargo.origin || !cargo.destination ||
        cargo.origin === cargo.destination || state.cargo?.id !== cargo.id ||
        state.harbour !== cargo.origin) return false;
    current = { id:cargo.id, origin:cargo.origin, destination:cargo.destination, acceptedAtSeconds:at,
      firstObservedOriginExit:null, firstObservedUnderwayExit:null,
      firstObservedDestinationEntry:null, lastObservedDestinationEntry:null, observedDestinationEntries:0,
      observedDestinationExits:0, observationGaps:0, paid:null };
    previous = mark(at,state);
    lastAt = at;
    return true;
  }

  // These are the first/last witnessed brackets, never sub-sample instants.
  function observe(at, state) {
    if (!current) return;
    // Null harbour is an observed outside reading; undefined isn't a reading.
    if (!time(at) || at < lastAt || !readHarbour(state) ||
        state.cargo?.id !== current.id) {
      if (previous) current.observationGaps++;
      previous = null;
      return;
    }
    const now = mark(at,state);
    if (previous) {
      const elapsed = at - previous.t;
      if (elapsed > maxBetweenReadsS || (elapsed === 0 && previous.harbour !== now.harbour)) {
        current.observationGaps++;
      } else {
        if (previous.harbour === current.origin && now.harbour !== current.origin) {
          const exit = { ...bracket(previous,now), anchor:flag(state.anchor), grounded:flag(state.grounding),
            activeAboard:aboard(state) };
          current.firstObservedOriginExit ??= exit;
          if (exit.activeAboard && exit.anchor === false && exit.grounded === false) current.firstObservedUnderwayExit ??= exit;
        }
        if (previous.harbour !== current.destination && now.harbour === current.destination) {
          current.lastObservedDestinationEntry = bracket(previous,now);
          current.firstObservedDestinationEntry ??= current.lastObservedDestinationEntry;
          current.observedDestinationEntries++;
        } else if (previous.harbour === current.destination && now.harbour !== current.destination) {
          current.observedDestinationExits++;
        }
      }
    }
    previous = now;
    lastAt = at;
  }

  // Hand the compact row to the caller and forget this leg. At a run horizon
  // this can return paid:null; observations of a harbour are never payment.
  function finish() {
    const row = current;
    current = previous = lastAt = null;
    return row;
  }

  function cancel(id) {
    if (current?.id !== id) return false;
    finish();
    return true;
  }

  function pay(at, state, receipt) {
    if (!current || receipt?.state !== 'confirmed' || !time(at) || at < lastAt || !aboard(state) ||
        state.harbour !== current.destination || state.cargo !== null ||
        receipt.cargo?.id !== current.id || receipt.cargo.origin !== current.origin ||
        receipt.cargo.destination !== current.destination ||
        !Number.isSafeInteger(receipt.gross) || receipt.gross <= 0) return null;
    current.paid = { atSeconds:at, amount:receipt.gross };
    return finish();
  }

  return { accept, observe, pay, cancel, finish };
}

module.exports = { createTraderPortWindows };
