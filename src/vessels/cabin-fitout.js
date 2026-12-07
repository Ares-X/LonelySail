/* ---------- 丹霞's stern shelter ---------- */
function fitJunkShelter(hull) {
  const wood=[.23,.12,.063], end=[.125,.067,.040], brass=[.40,.24,.082];
  const cloth=[.24,.29,.235], paper=[.69,.57,.35], ceramic=[.29,.42,.38];
  const box=(a,b,color,material=0)=>hull.box(...a,...b,color,material);
  // Folded blanket and headrest on the existing stern bench leave a clear aisle.
  box([.22,1.09,-3.90],[.88,1.16,-3.59],cloth);
  box([.69,1.16,-3.87],[.87,1.235,-3.62],scale3(cloth,1.2));
  for(let x=.29;x<.68;x+=.048)
    box([x,1.157,-3.895],[x+.009,1.164,-3.594],scale3(cloth,.77));

  // Small low table to port, with a tea set and a bound notebook.
  box([-.99,1.18,-3.03],[-.36,1.24,-2.47],wood,15);
  for(const x of [-.91,-.47]) for(const z of [-2.95,-2.54])
    box([x-.023,.80,z-.023],[x+.023,1.18,z+.023],end,15);
  box([-.64,1.244,-3.00],[-.405,1.264,-2.73],end);
  box([-.624,1.265,-2.99],[-.425,1.280,-2.742],paper);
  box([-.625,1.280,-2.994],[-.609,1.286,-2.74],wood);
  for(let z=-2.964;z< -2.77;z+=.022)
    box([-.59,1.280,z],[-.447,1.281,z+.0025],scale3(paper,.58));
  const turn=(x,z,y0,y1,r0,r1,col,material=0)=>
    hull.cyl([x,y0,z],[x,y1,z],r0,r1,14,col,material,true);
  turn(-.80,-2.90,1.243,1.276,.041,.069,ceramic);
  turn(-.80,-2.90,1.276,1.324,.069,.075,ceramic);
  turn(-.80,-2.90,1.321,1.325,.062,.061,scale3(ceramic,.34));
  const [x,y,z]=junkShelter.wick;
  turn(x,z,1.242,y-.093,.095,.109,brass,pearlFinish.bronze);
  turn(x,z,y-.093,y-.03,.109,.046,end);
  turn(x,z,y-.031,y+.073,.026,.010,[.92,.57,.17],vesselMaterial.cabinWick);
  for(const side of [-1,1]) for(const depth of [-1,1]){
    const base=[x+side*.073,y-.076,z+depth*.073];
    const crown=[x+side*.057,y+.11,z+depth*.057];
    hull.cyl(base,crown,.008,.008,6,brass,0);
  }
  turn(x,z,y+.108,y+.127,.092,.054,end);
}
