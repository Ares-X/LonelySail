export function preferredLanguage(saved, browser) {
  return saved==='en' || saved==='zh' ? saved : /^zh(?:-|$)/i.test(browser) ? 'zh' : 'en';
}
