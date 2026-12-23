import assert from 'node:assert/strict';
import test from 'node:test';
import { strangeCell, strangeTurn, strangeWindow } from '../src/world/strange-turns.js';

const turn={salt:5519,chance:.45};

test('Asking again in the same water and the same stretch of the clock never changes the answer', () => {
  for (let k=0;k<400;k++) {
    const t=k*strangeWindow, x=(k%23)*strangeCell, z=(k%17-8)*strangeCell, first=strangeTurn(turn,t,x,z);
    for (const share of [.01,.3,.77,.99])
      assert.equal(strangeTurn(turn,t+share*strangeWindow,x+share*strangeCell,z+(1-share)*strangeCell),first);
  }
});

test('Encounters keep their share of the stretches and do not fall together', () => {
  const other={salt:8117,chance:.2};
  let met=0, both=0, second=0; const n=6000;
  for (let k=0;k<n;k++) {
    const args=[k*strangeWindow,(k*7%40)*strangeCell,(k*3%30-15)*strangeCell];
    const a=!!strangeTurn(turn,...args), b=!!strangeTurn(other,...args);
    met+=a; second+=b; both+=a&&b;
  }
  assert.ok(Math.abs(met/n-.45)<.03, `share ${met/n}`);
  assert.ok(Math.abs(second/n-.2)<.03, `share ${second/n}`);
  assert.ok(Math.abs(both/n-.09)<.02, `together ${both/n}`);
});
