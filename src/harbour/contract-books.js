import { provisionsRecord } from '../storage/provisions-record.js';
import { Globe } from '../world/geography.js';
import { placePoint } from '../world/layout.js';
import { t } from '../i18n/language.js';
import surveyOriginal from '../i18n/weather-survey.zh.js';

// Each commission's ledger section: its blank form and what a stored one must hold.
// The commission spreads its book into the object it registers in contracts.js.
export const fogVoyageBook={
  section:'fogVoyage',
  fresh() { return {active:null,last:null,returns:0,fishingNotes:{}}; }
};
export const mailRelayBook={
  section:'mailRelay',
  fresh() { return {done:{},active:null}; }
};
export const offshoreMailBook={
  section:'offshoreMail',
  fresh() { return {active:null,log:{},last:null}; }
};
const squallPassage=placePoint('squall-passage');
export const weatherSurveyBook={
  section:'weatherSurvey',
  id:'squall-observation-v1', portId:'cape', pay:260,
  sites:[
    {id:'channel-station',dx:2700,dz:-850},
    {id:'south-station',dx:3100,dz:-4400}
  ].map(({id,dx,dz})=>({id,x:squallPassage.x+dx,z:squallPassage.z+dz,
    get name(){return t('weather-survey',id);},get description(){return t('weather-survey',id+'-note');},
    kind:'sounding', journalMark:true, R:240, radius:240})),
  fresh() { return {version:1,active:null,receipt:null}; },
  site(id) {return this.sites.find(site=>site.id===id);},
  inZone(site,x,z) {return Math.hypot(Globe.dx(site.x-x),site.z-z)<=site.radius;},
  validate(book) {
    const {active,receipt}=book;
    const numberIn=(value,min,max)=>Number.isFinite(value) && value>=min && value<=max;
    const idOK=id=>typeof id==='string' && /^squall-observation-v1\/[\da-f]{32}$/.test(id);
    const readingOK=(record,id)=>{
      const site=this.site(record?.site);
      return site && record.id===id+'/reading' && Number.isFinite(record.x) && Number.isFinite(record.z) &&
        this.inZone(site,record.x,record.z) && numberIn(record.hour,0,24) && numberIn(record.time,0,Infinity) &&
        numberIn(record.wind,0,Infinity) && (record.from===null || numberIn(record.from,0,360)) &&
        numberIn(record.waves,0,Infinity) && numberIn(record.rain,0,1) && numberIn(record.fog,0,1);
    };
    if (book.version!==1 || active && receipt ||
        active!==null && (!idOK(active?.id) || typeof active.owner!=='string' || !active.owner ||
          (active.phase==='survey' ? active.reading!==null : active.phase!=='return' || !readingOK(active.reading,active.id))) ||
        receipt!==null && (!idOK(receipt?.id) || receipt.port!==this.portId || ![150,this.pay].includes(receipt.gross) || // 150: pay before the rebalance
          !Number.isSafeInteger(receipt.net) || !numberIn(receipt.net,0,receipt.gross) || !readingOK(receipt.reading,receipt.id)))
      throw Error(surveyOriginal.invalidRecord);
  }
};

export const contractBooks=[fogVoyageBook,mailRelayBook,offshoreMailBook,weatherSurveyBook,provisionsRecord];
