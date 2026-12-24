import { campText } from '../camping/text.js';
import { campBeaches } from '../camping/beaches.js';

// Where the boat lies off each beach fit for a camp. The pine anchorage is already on the chart, as a sailing scene.
const campAnchorages=campBeaches.slice(1).map(({name,landingWater:{x,z}})=>({
  id:'camp-'+name, kind:'sounding', symbol:'camp', x, z, R:8, radius:15,
  // Read words at display time, like the lighthouse marks.
  get name() { return campText('anchorage-'+name); },
  get description() { return campText('mark-'+name); }
}));
const campAnchorage=name=>campAnchorages.find(({id})=>id==='camp-'+name);

export { campAnchorage, campAnchorages };
