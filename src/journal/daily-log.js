import { noteSight } from './sea-sights.js';

// The ship's clock wraps at local midnight. Weather time advances through a rest
// (even dawn to dawn), but stands still when a cutscene turns the clock.
export function crossedMidnight(previous,time,hour) {
  return previous && time>previous.time && previous.hour+(time-previous.time)/60-hour>12;
}

function blank(place,weather) {
  return {route:[place],weather:[weather],sailed:false,distance:0,courses:[],fish:[],salvage:[],people:[],facts:[],note:''};
}

function travel(page,metres,{course,port}) {
  if (metres<=0) return;
  page.distance+=metres;
  if (!port) page.sailed=true;
  if (!page.courses.includes(course)) page.courses.push(course);
}

// Fold samples inside the same transaction as the voyage. A restored checkpoint
// may predate the last write. Never rewind its clock or count that leg twice.
export function recordDay(book,sample) {
  const {time,hour,voyage,meter,place,weather,held,known,event,sight}=sample;
  const last=book.watch;
  if (last && (time<last.time || (last.voyage===voyage && meter<last.meter))) return;
  let page=last ? last.page : blank(place,weather);
  if (last) {
    const metres=voyage===last.voyage && !held ? meter-last.meter : 0;
    if (crossedMidnight(last,time,hour)) {
      const fraction=(24-last.hour)/(24-last.hour+hour);
      travel(page,metres*fraction,sample);
      book.days.push(page);
      page=blank(page.route.at(-1),weather);
      travel(page,metres*(1-fraction),sample);
    } else travel(page,metres,sample);
    for (const id of known) if (!last.known.includes(id)) page.facts.push(id);
  } else book.days=[];
  if (page.route.at(-1)!==place) page.route.push(place);
  if (!page.weather.includes(weather)) page.weather.push(weather);
  if (event && !page[event.field].includes(event.id)) page[event.field].push(event.id);
  noteSight(book,page,sight);
  book.watch={time,hour,voyage,meter,known,page};
}
