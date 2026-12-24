import { HARBOURS } from '../world/geography.js';
import { keepersTowers } from '../world/keepers-tower.js';

// The tower whose posts hold the boat now, if it can take a captain in.
export const refugeAt=moorings=>moorings && keepersTowers.find(({posts,refuge})=>posts===moorings && refuge)?.tower.sea;

// Where the boat lies there, and how she heads. Off the posts she lies clear of them with her bow to the open water.
export function berthAt(id) {
  const posts=keepersTowers.find(({tower})=>tower.sea===id)?.posts;
  if (!posts) return HARBOURS.find(port=>port.id===id) || HARBOURS[0];
  const [ox,oz]=posts.seaward;
  return {x:posts.x+9*ox,z:posts.z+9*oz,heading:Math.atan2(ox,oz)};
}
