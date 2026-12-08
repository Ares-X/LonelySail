// #322: rules for an isolated practice using the real chart and hull.
export function isRainLighthousePractice(query) {
  return query.get('practice')==='prologue' && query.get('scene')==='rain-lighthouse';
}

export function chooseRainStart(cape, clearLeg) {
  // 480 m is a candidate distance, not a timed objective. Test the real
  // seabed and harbour clearance before selecting a starting position.
  for (const distance of [480,360]) {
    for (const angle of [-Math.PI/4,-Math.PI/2,0,Math.PI/4,Math.PI/2,-3*Math.PI/4,3*Math.PI/4,Math.PI]) {
      const dx=Math.cos(angle), dz=Math.sin(angle);
      const x=cape.x+distance*dx, z=cape.z+distance*dz;
      const approach=Math.min(24,cape.radius*.65);
      const endX=cape.x+approach*dx, endZ=cape.z+approach*dz;
      if (clearLeg(x,z,endX,endZ)) return {x,z,endX,endZ,distance};
    }
  }
  return null;
}

export function rainApproachHeading(x,z,cape) {
  return Math.atan2(cape.x-x,cape.z-z);
}

export function rainCue({range,inPort,speed,area,roll,heading,windSeaAngle,danger,arrived}) {
  if (arrived) return 'arrived';
  if (danger) return 'danger';
  if (inPort && speed<1.1 && area<=.30) return 'arrived';
  // Never encourage more sail within the final approach.
  if (range<=100) return speed>=1.1 || area>.30?'slow':'berth';
  // Wind-sea axis is a proxy, not a prediction of individual breakers.
  if (Math.abs(roll)>.25 && Math.abs(Math.cos(heading-windSeaAngle))<.55) return 'beam';
  if (Math.abs(roll)>.20 && area>.65) return 'reef';
  if (speed<.4 && area<.35) return 'raise';
  return 'light';
}

export const rainWords=Object.freeze({
  arrived:'还好，你看见了灯。已抵达灯岬。可以继续试航，或选择「正式航程」。',
  danger:'先看巨浪预警，收帆迎浪；不必急着靠港。',
  slow:'靠近港湾了。按 S 或降帆控制减速，留意浅水和礁石。',
  berth:'慢慢驶进灯岬港的航标范围，收帆稳住船。',
  beam:'船身横摇明显。转舵，让船头斜迎来浪，避免持续横受风浪。',
  reef:'帆面吃风较多。按 S 或使用降帆控制，看看船身能否稳下来。',
  raise:'船速较慢。适当升帆，调整航向借风，不要硬顶逆风。',
  light:'看远处的灯塔与罗盘金标。A/D 或触屏舵柄掌舵，W/S 或帆装控制升降帆。'
});
