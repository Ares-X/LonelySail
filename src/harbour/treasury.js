import { requireHarbour } from './port.js';
import { Ledger } from '../storage/ledger.js';
import { ShipHistory } from '../vessels/ship-history.js';
import { contractWord as word, originalContractWord as original } from '../i18n/harbour-contracts.js';

const bank=(key,values)=>word('bank.'+key,values);
const entry=(key,values)=>word('entry.'+key,values,'zh');


// A restaurant receipt pays the meal without advancing freight credit or insurance.
const Treasury = {
  creditTiers:[
    {turn:0,limit:80,rate:10},
    {turn:4,limit:140,rate:8},
    {turn:12,limit:220,rate:6}
  ],
  shares:[
    {id:'coaster',name:original('bank.sharecoaster'),capital:100,periods:4,percent:4,cap:16,early:90},
    {id:'fleet',name:original('bank.sharefleet'),capital:240,periods:6,percent:5,cap:42,early:216}
  ],
  terms(draft) {
    const next=this.creditTiers.findIndex(tier=>tier.turn>draft.finance.turn);
    const tier=next<0 ? this.creditTiers[this.creditTiers.length-1] : this.creditTiers[next-1];
    const nextTier=this.creditTiers[next] || null;
    return {...tier,nextTier};
  },
  quote(draft,principal) {
    const fee=Math.ceil(principal*this.terms(draft).rate/100);
    return {principal,fee,total:principal+fee};
  },
  post(draft,amount,label,operating=true) {
    if (!Number.isSafeInteger(amount)) throw Error(bank('integer'));
    if (amount===0) return;
    const balance=draft.coins+amount, book=draft.finance;
    if (balance<0 || !Number.isSafeInteger(balance)) throw Error(bank('balanceError'));
    draft.coins=balance;
    if (operating) {
      if (amount>0) book.income+=amount;
      else book.expense-=amount;
    }
    book.entries.unshift({turn:book.turn,label,amount,balance});
    if (book.entries.length>32) book.entries.pop();
  },
  // Goods given to the sea move no silver, but the book says where they went.
  writeOff(draft,label) {
    const {turn,entries}=draft.finance;
    entries.unshift({turn,label,amount:0,balance:draft.coins});
    if (entries.length>32) entries.pop();
  },
  payDebt(draft,amount,label) {
    const book=draft.finance;
    this.post(draft,-amount,label,false);
    book.debt-=amount;
    if (!book.debt) { book.loanId=0; book.loan=null; }
  },
  settle(draft,gross,label,{advancesContract=true,delivered=false}={}) {
    if (!Number.isSafeInteger(gross) || gross<=0) throw Error(bank('paymentError'));
    const book=draft.finance, withheld=Math.min(book.debt,Math.ceil(gross/4));
    const share=book.share;
    if (share && book.turn-share.start<share.periods) share.turnover+=gross;
    if (advancesContract) {
      book.turn++;
      book.noClaimStreak=(book.noClaimStreak || 0)+1;
      if (delivered) ShipHistory.of(draft,draft.fleet.active).deliveries++;
      const activeId=draft.fleet?.active, fit=activeId && draft.shipyard?.[activeId];
      if (fit?.policy && Number.isSafeInteger(fit.policy.remaining) && fit.policy.remaining>0) {
        fit.policy.remaining--;
        if (fit.policy.remaining<=0) fit.policy=null;
      }
    }
    this.post(draft,gross,label);
    if (withheld) this.payDebt(draft,withheld,entry('loanWithhold'));
    return {gross,withheld,net:gross-withheld};
  },
  issueSalvageLoan(draft,principal,shipId,shipName) {
    const book=draft.finance;
    if (book.debt) throw Error(bank('existingSalvage'));
    if (!Number.isSafeInteger(principal) || principal<=0) throw Error(bank('badSalvage'));
    const {fee,total}=this.quote(draft,principal);
    this.post(draft,principal,entry('loanSalvage',{ship:shipName,fee}),false);
    book.debt=total; book.loanId=draft.revision+1; book.loan={principal,fee,total,kind:'salvage',ship:shipId};
    return {principal,fee,total};
  },
  position(account) {
    const book=account.finance, share=book.share;
    if (!share) return null;
    const elapsed=Math.min(book.turn-share.start,share.periods), mature=elapsed===share.periods;
    const dividend=Math.min(share.cap,Math.floor(share.turnover*share.percent/100));
    return {...share,elapsed,mature,dividend,payout:mature ? share.capital+dividend : share.early};
  },
  subscribe(portId,id) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      if (draft.finance.share) throw Error(bank('existingShare'));
      const share=this.shares.find(s=>s.id===id);
      if (!share) throw Error(bank('missingShare'));
      this.post(draft,-share.capital,entry('shareSubscribe',{name:share.name}),false);
      draft.finance.share={...share,start:draft.finance.turn,turnover:0,ticket:draft.revision+1};
      return bank('subscribed',share);
    });
  },
  redeem(portId,ticket,expectedPayout,expectedDividend) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      const pos=this.position(draft);
      if (!pos || pos.ticket!==ticket || pos.payout!==expectedPayout || (!pos.mature && pos.dividend!==expectedDividend))
        throw Error(bank('changedShare'));
      this.post(draft,pos.payout,entry(pos.mature?'shareMature':'shareExit',{dividend:pos.dividend,loss:pos.capital-pos.payout}),false);
      draft.finance.share=null;
      return bank(pos.mature?'collected':'withdrawn',pos);
    });
  },
  borrow(portId,principal) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      const book=draft.finance, terms=this.terms(draft);
      if (book.debt) throw Error(bank('existingLoan'));
      if (principal!==40 && principal!==terms.limit) throw Error(bank('changedCredit'));
      const {fee,total}=this.quote(draft,principal);
      this.post(draft,principal,entry('loanBorrow',{fee}),false);
      book.debt=total; book.loanId=draft.revision+1; book.loan={principal,fee,total};
      return bank('borrowed',{principal,total});
    });
  },
  repay(portId,amount,loanId=Ledger.state.finance.loanId,debt=Ledger.state.finance.debt) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      const book=draft.finance;
      if (!book.debt || book.loanId!==loanId || book.debt!==debt) throw Error(bank('changedDebt'));
      if (!Number.isSafeInteger(amount) || amount<=0 || amount>book.debt) throw Error(bank('overpay'));
      this.payDebt(draft,amount,entry('loanRepay'));
      return bank(book.debt?'repaid':'cleared',{amount,debt:book.debt});
    });
  }
};

// The balance, inventory and contracts commit together. IndexedDB serializes
// read/write transactions on this store across voyages opened in separate tabs.

export { Treasury };
