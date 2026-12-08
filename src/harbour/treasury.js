import { Ledger } from '../storage/ledger.js';
import { PortOffice } from './port-office.js';

// A trading period closes on delivery of a freight or restaurant contract.
const Treasury = {
  creditTiers:[
    {turn:0,rank:'初航船主',limit:80,rate:10},
    {turn:4,rank:'往来熟客',limit:140,rate:8},
    {turn:12,rank:'商会船主',limit:220,rate:6}
  ],
  shares:[
    {id:'coaster',name:'沿岸小份',capital:100,periods:4,percent:4,cap:16,early:90},
    {id:'fleet',name:'船队整份',capital:240,periods:6,percent:5,cap:42,early:216}
  ],
  fresh(turn=0) {
    return {turn,debt:0,loanId:0,loan:null,income:0,expense:0,entries:[],share:null,noClaimStreak:0,claimPenalty:0};
  },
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
    if (!Number.isSafeInteger(amount)) throw Error('银币得是整数。');
    if (amount===0) return;
    const balance=draft.coins+amount, book=draft.finance;
    if (balance<0 || !Number.isSafeInteger(balance)) throw Error('银币不够，或数目不对。');
    draft.coins=balance;
    if (operating) {
      if (amount>0) book.income+=amount;
      else book.expense-=amount;
    }
    book.entries.unshift({turn:book.turn,label,amount,balance});
    if (book.entries.length>32) book.entries.pop();
  },
  payDebt(draft,amount,label) {
    const book=draft.finance;
    this.post(draft,-amount,label,false);
    book.debt-=amount;
    if (!book.debt) { book.loanId=0; book.loan=null; }
  },
  settle(draft,gross,label) {
    if (!Number.isSafeInteger(gross) || gross<=0) throw Error('这笔货款对不上。');
    const book=draft.finance, withheld=Math.min(book.debt,Math.ceil(gross/4));
    const share=book.share;
    if (share && book.turn-share.start<share.periods) share.turnover+=gross;
    book.turn++;
    book.noClaimStreak=(book.noClaimStreak || 0)+1;
    const activeId=draft.fleet?.active, fit=activeId && draft.shipyard?.[activeId];
    if (fit?.policy && Number.isSafeInteger(fit.policy.remaining) && fit.policy.remaining>0) {
      fit.policy.remaining--;
      if (fit.policy.remaining<=0) fit.policy=null;
    }
    this.post(draft,gross,label);
    if (withheld) this.payDebt(draft,withheld,'交单扣还船贷');
    return {gross,withheld,net:gross-withheld};
  },
  issueSalvageLoan(draft,principal,shipId,shipName) {
    const book=draft.finance;
    if (book.debt) throw Error('先还清现有船贷，再申请打捞急救贷。');
    if (!Number.isSafeInteger(principal) || principal<=0) throw Error('打捞贷款数目不对。');
    const {fee,total}=this.quote(draft,principal);
    this.post(draft,principal,'打捞急救贷 · '+shipName+'（票费 '+fee+'）',false);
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
      PortOffice.requirePort(portId);
      if (draft.finance.share) throw Error('已有合伙份额，结清后再认购。');
      const share=this.shares.find(s=>s.id===id);
      if (!share) throw Error('没有这档份额。');
      this.post(draft,-share.capital,'认购'+share.name,false);
      draft.finance.share={...share,start:draft.finance.turn,turnover:0,ticket:draft.revision+1};
      return '已出资 '+share.capital+' 银币，完成 '+share.periods+' 笔交单后可收回本金和分红。';
    });
  },
  redeem(portId,ticket,expectedPayout,expectedDividend) {
    return Ledger.change(draft=>{
      PortOffice.requirePort(portId);
      const pos=this.position(draft);
      if (!pos || pos.ticket!==ticket || pos.payout!==expectedPayout || (!pos.mature && pos.dividend!==expectedDividend))
        throw Error('合伙账目刚变过，重看一次结算。');
      this.post(draft,pos.payout,pos.mature?'合伙到期 · 含分红 '+pos.dividend:'提前退伙 · 折损 '+(pos.capital-pos.payout),false);
      draft.finance.share=null;
      return (pos.mature?'合伙到期，收回':'已提前退伙，收回')+pos.payout+' 银币。';
    });
  },
  borrow(portId,principal) {
    return Ledger.change(draft=>{
      PortOffice.requirePort(portId);
      const book=draft.finance, terms=this.terms(draft);
      if (book.debt) throw Error('先还清这笔船贷，再开新借据。');
      if (principal!==40 && principal!==terms.limit) throw Error('能借的数刚变了，重看借据。');
      const {fee,total}=this.quote(draft,principal);
      this.post(draft,principal,'借入船贷 · 票费 '+fee+' 计入欠款',false);
      book.debt=total; book.loanId=draft.revision+1; book.loan={principal,fee,total};
      return '已收到 '+principal+' 银币，含票费共需归还 '+total+' 银币。';
    });
  },
  repay(portId,amount,loanId=Ledger.state.finance.loanId,debt=Ledger.state.finance.debt) {
    return Ledger.change(draft=>{
      PortOffice.requirePort(portId);
      const book=draft.finance;
      if (!book.debt || book.loanId!==loanId || book.debt!==debt) throw Error('欠账刚变过，重看这张借据。');
      if (!Number.isSafeInteger(amount) || amount<=0 || amount>book.debt) throw Error('还的钱比欠账还多。');
      this.payDebt(draft,amount,'主动归还船贷');
      return book.debt ? '已还 '+amount+' 银币，尚欠 '+book.debt+' 银币。' : '船贷已结清。';
    });
  }
};

// The balance, inventory and contracts commit together. IndexedDB serializes
// read/write transactions on this store across voyages opened in separate tabs.

export { Treasury };
