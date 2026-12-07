'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

const normalized = v => v.map(x => x / Math.hypot(...v));
function close(actual, expected) {
  actual.forEach((x,k) => assert.ok(Math.abs(x-expected[k]) < 1e-10, actual+' vs '+expected));
}

async function run() {
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage();
    const file = path.resolve(process.argv[2] || qaGamePath());
    await page.goto(pathToFileURL(file).href+'?test');
    await page.waitForFunction(() => !!window.sailQA?.rendererReady);
    async function grid(points, flip=false) {
      const {p,n,c,m} = await page.evaluate(({points,flip}) => {
        const mesh = new sailQA.MeshBuilder();
        mesh.grid(points,points.map((row,i) => row.map((_,j) => [i,j,.5])),17,flip);
        return {p:mesh.p,n:mesh.n,c:mesh.c,m:mesh.m};
      }, {points,flip});
      // Verify the emitted topology, per-corner attributes and unit normals in draw order.
      const normals = points.map(row => new Array(row.length));
      let idx = 0;
      for (let i=0;i<points.length-1;i++) for (let j=0;j<points[i].length-1;j++) {
        const a=[i,j], b=[i+1,j], cIndex=[i+1,j+1], d=[i,j+1];
        for (const [r,s] of flip ? [a,cIndex,b,a,d,cIndex] : [a,b,cIndex,a,cIndex,d]) {
          assert.deepEqual(p.slice(3*idx,3*idx+3),points[r][s]);
          assert.deepEqual(c.slice(3*idx,3*idx+3),[r,s,.5]);
          assert.equal(m[idx],17);
          const normal=n.slice(3*idx,3*idx+3);
          close([Math.hypot(...normal)],[1]);
          if (normals[r][s]) close(normal,normals[r][s]);
          normals[r][s]=normal;
          idx++;
        }
      }
      assert.equal(idx,m.length);
      return normals;
    }
    const flat=[[[0,0,0],[0,0,1]],[[1,0,0],[1,0,1]]];
    const twisted=[flat[0],[flat[1][0],[1,1,1]]];
    for (const flip of [false,true]) {
      const sign=flip ? -1 : 1;
      const expected=v=>normalized(v).map(x=>x*sign);
      (await grid(flat,flip)).flat().forEach(v=>close(v,expected([0,-1,0])));
      const normals=await grid(twisted,flip);
      close(normals[0][0],expected([1,-2,1])); close(normals[1][1],normals[0][0]);
      close(normals[1][0],expected([0,-1,1])); close(normals[0][1],expected([1,-1,0]));
      // The second cell is triple width: the common corner must weight each triangle by its area.
      const adjacent=await grid([...twisted,[[4,0,0],[4,0,1]]],flip);
      close(adjacent[1][0],expected([-1,-7,4]));
      const collapsed=await grid([flat[0],[[0,0,0],[1,1,1]]],flip);
      close(collapsed[0][0],expected([1,-1,0]));
      close(collapsed[1][1],expected([1,-1,0]));
      await grid([flat[0],flat[0]],flip);
    }
    // Both duplicated edges of a torus carry independent UVs but one lighting normal.
    const torus=Array.from({length:9},(_,i)=>Array.from({length:7},(_,j)=>{
      const a=i*Math.PI/4, b=j*Math.PI/3, r=2+.4*Math.cos(b);
      return [r*Math.cos(a),.4*Math.sin(b),r*Math.sin(a)];
    }));
    const normals=await grid(torus);
    normals[0].forEach((v,j)=>close(v,normals.at(-1)[j]));
    normals.forEach(row=>close(row[0],row.at(-1)));
    console.log('Verified grid geometry, both face normals, area weights, winding, degeneracy and closed seams.');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
