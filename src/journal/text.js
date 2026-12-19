import { t } from '../i18n/language.js';
import zhJournal from '../i18n/journal.zh.js';
import zhNavigation from '../i18n/navigation.zh.js';
import zhPorts from '../i18n/port-office.zh.js';
import zhSettings from '../i18n/settings.zh.js';

export const journalText=(key,values)=>t('journal',key,values);

const loggedWeather=new Map([
  ...['Thunderstorm','Storm','Downpour','HeavyRain','ModerateRain','LightRain','StrongWind','Calm','LightBreeze','Overcast','Clear']
    .map(word=>['settings','freeWeather'+word,zhSettings]),
  ...['Snow','Fog','Cloud','Night'].map(word=>['navigation','chartForecast'+word,zhNavigation])
].map(([section,key,words])=>[words[key],[section,key]]));

function weatherText(saved) {
  const word=loggedWeather.get(saved);
  return word ? t(...word) : saved;
}

export function voyageWaterText(saved) {
  return saved===zhNavigation.chartUnchartedWater ? t('navigation','chartUnchartedWater') : saved;
}

// These records predate label keys. Translate only known automatic phrases at
// display time, and leave stored titles, unknown labels and IDs as they are.
export function voyageEventText({id,label}) {
  if (id.startsWith('photo:')) {
    const recorded=/^(?:拍下|记下)(.+)$/u.exec(label);
    if (recorded) return journalText('recordedPhoto',{title:recorded[1]});
  } else if (id==='departure') {
    const start=/^启航 · (.+)$/u.exec(label);
    if (start) return journalText('voyageDeparture',{weather:weatherText(start[1])});
  } else if (/^weather:\d+$/.test(id)) {
    const weather=/^海况转为(.+)$/u.exec(label);
    if (weather) return journalText('voyageWeather',{weather:weatherText(weather[1])});
  } else if (/^port:[^:]+:\d+$/.test(id)) {
    const entered=/^驶入(.+)水域$/u.exec(label);
    if (entered) {
      const port=id.split(':')[1], saved=entered[1];
      const name=Object.hasOwn(zhPorts,port) && zhPorts[port]===saved ? t('port-office',port) : saved;
      return journalText('voyageArrived',{port:name});
    }
  } else if (/^leg:[1-9]\d*$/.test(id)) {
    const distance=/^航过 (\d+) (米|m)$|^航过 (\d+\.\d{2}) (海里|nm)$/.exec(label);
    if (distance) return journalText('sailedDistance',{
      distance:distance[1]
        ? journalText('meters',{number:distance[1]})
        : journalText('nauticalMiles',{number:distance[3]})
    });
  } else {
    const circuit=id==='world-circuit:poles' ? 'circuitPoles' : id==='world-circuit:longitude' ? 'circuitLongitude' : null;
    if (circuit && label===zhJournal[circuit]) return journalText(circuit);
  }
  return label;
}
