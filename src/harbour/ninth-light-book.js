// Story choices live in the account; completed voyages remain in their own books.
const pineSources=['original','copy','archive'];
const mailSources=['captain','archive'];
const campNotes=['welcome','weather'];

export const ninthLightBook={
  section:'ninthLight',
  fresh() { return {letter:false,pine:null,compared:false,mail:null,note:null,tracking:true}; },
  validate(book) {
    const {letter,pine,compared,mail,note,tracking}=book;
    if (typeof letter!=='boolean' || typeof compared!=='boolean' || typeof tracking!=='boolean' ||
        pine!==null && !pineSources.includes(pine) || mail!==null && !mailSources.includes(mail) ||
        note!==null && !campNotes.includes(note) || compared && (!letter || !pine) ||
        mail!==null && !compared || note!==null && !['original','copy'].includes(pine))
      throw Error('第九盏灯的手记记录无效。');
  }
};

export function coastalWork(account) {
  if (account.freight.completed>0 || account.freight.lensInstalled) return 'freight';
  if (account.offshoreMail.log.mirror || account.offshoreMail.log.squall) return 'mail';
  if (account.salvage.landed>0 || Object.values(account.salvage.returned).some(items=>items.length>0)) return 'salvage';
  if (Object.values(account.fishMarket.hold).some(lot=>lot.count>0)) return 'fish';
  if (account.journal.discoveries.length || account.journal.photos.length ||
      account.ninthLight.pine==='original' || account.ninthLight.pine==='copy') return 'journal';
  return null;
}

export function acceptKeeperLetter(account) {
  const book=account.ninthLight;
  if (book.letter) return false;
  if (!coastalWork(account)) throw Error('先跑一趟船，或带点鱼获、见闻回来。');
  book.letter=true;
  return true;
}

export function recordPineLog(account,source) {
  if (!pineSources.includes(source)) throw Error('这份手记的来处对不上。');
  const book=account.ninthLight;
  if (book.pine===source || book.pine==='original' || book.pine==='copy') return false;
  book.pine=source;
  return true;
}

export function comparePineLog(account) {
  const book=account.ninthLight;
  if (!book.letter || !book.pine) throw Error('把老周的信和松岛手记一起翻开。');
  if (book.compared) return false;
  book.compared=true;
  return true;
}

export function recordMailDates(account,source) {
  if (!mailSources.includes(source)) throw Error('这封信的交接记录对不上。');
  const book=account.ninthLight;
  if (!book.compared) throw Error('先对照松岛手记与灯岬旧账。');
  if (source==='captain' && !account.offshoreMail.log.mirror) throw Error('阿穗和信袋还没到港。');
  if (book.mail===source || book.mail==='captain') return false;
  book.mail=source;
  return true;
}

export function leaveCampNote(account,note) {
  if (!campNotes.includes(note)) throw Error('这张便条还没写好。');
  const book=account.ninthLight;
  if (book.pine!=='original' && book.pine!=='copy') throw Error('先看看木凳下的手记。');
  if (book.note===note) return false;
  book.note=note;
  return true;
}

export function storyChapter(account) {
  const book=account.ninthLight;
  return book.mail ? 4 : book.compared ? 3 : book.letter ? 2 : 1;
}
