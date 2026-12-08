// Player-facing optional guidance. The account and existing domain modules own
// progress; these suggestions do not create a quest, spend money, or set a course.
export function nextVoyageChoices(account, context) {
  if (context.preview) return [];
  const choices=[];
  const tab=(id,title,detail,destination)=>choices.push({id,title,detail,tab:destination});
  const mark=(id,title,detail,destination)=>choices.push({id,title,detail,mark:destination});
  if (account.freight.cargo) tab('freight-active','继续这趟运单','查看当前货物、交接地点或接续方式。','freight');
  if (account.fogVoyage.active) tab('fog-active','接续沿岸航簿','赭帆船主的航程已留在港务；也可以先收好航簿。','freight');
  if (account.offshoreMail.active || account.mailRelay.active)
    tab('mail-active','查看在途邮班','回到邮栈，继续听铃、接船或交接信袋。','mail');
  if (account.weatherSurvey.active)
    tab('survey-active','查看外海测候','查看已有测候簿、测候区或返港交接。','weather-survey');
  if (account.fishMarket.order)
    tab('meal-active','饭馆的约鱼','掌勺留着这份委托，可查看还缺什么鱼。','market');
  if (choices.length) return choices.slice(0,3);

  const {portId, nearestPortId, grade, condition, affordableShip, knownMarks}=context;
  if (!portId) {
    if (nearestPortId) mark('return','找一处港口','看看最近的现有港口，自己决定是否返航。',nearestPortId);
    tab('journal','翻看航海手记','从已经记录的海上见闻里寻找下一次航行的方向。','journal');
    return choices;
  }
  if (condition<70)
    tab('repair','先看看这艘船','船况不足七成。可以查看实际维修报价，再决定是否远航。','shipyard');
  else if (affordableShip)
    tab('ship','为下一次远航选船','现有银币足以按当前报价购买'+affordableShip.name+'（'+affordableShip.price+' 银币）；也可以继续驾驶老船。','shipyard');
  else if (!account.freight.lensInstalled && portId==='home')
    tab('first-light','给灯岬捎一箱灯','阿岚在灯岬栈桥等引航灯。货物成色足够就能点亮它。','freight');
  else if (!account.freight.lensInstalled && portId==='cape')
    mark('first-light-home','寻找引航灯','引航灯从起航港发出。先看看实际返航路线。','home');
  else if (grade>=2 && !account.freight.voyages.offshore)
    tab('outer-freight','试一次外海运单','在港务比较现有外运单的船级、载重和航标。','freight');
  else if (!account.offshoreMail.log.mirror)
    tab('first-mail','一袋迟到的信','蓝篷邮艇还没有回来，邮栈有一份自愿的寻船委托。','mail');
  else if (grade>=3 && !account.offshoreMail.log.squall)
    tab('wind-mail','去邮栈问问风口换班','先看海况、船级和邮班要求；不必现在接单。','mail');
  else
    tab('seamanship','比较船型与装备','现有船坞会显示领航、渔火、博物的真实购船条件与报价。','shipyard');

  if (Object.values(account.fishMarket.hold).some(lot=>lot.count>0))
    tab('fish-hold','处理这一舱鱼','比较两港鱼价，或留鱼做饭；不必马上出售。','fishhold');
  else
    tab('fishing','问问饭馆需要什么鱼','看看约鱼、鱼市和借灶，也可以空手出海垂钓。','market');

  if (knownMarks.includes('pine-camp'))
    mark('camp','去风剪松岛休息','林边锚地可以收帆减速、抛锚并在合适海况下登岸生火。','pine-camp');
  else if (knownMarks.includes('cloud-mirror') && grade>=2)
    mark('mirror','去云镜海看看','在海图查看外海路线，自己判断风浪和适航条件。','cloud-mirror');
  else
    tab('journal','翻看航海手记','看看见闻、旧航迹和博物记录，选择自己的下一站。','journal');
  return choices.slice(0,3);
}

export function renderNextVoyage(root, choices, select, preview=false, lit=false) {
  const el=(tag, text='', cls='')=>{
    const node=root.ownerDocument.createElement(tag);
    node.textContent=text;
    if (cls) node.className=cls;
    return node;
  };
  const section=el('section','','port-list');
  section.setAttribute('aria-label','下一程');
  section.append(el('h3','下一程'));
  const words=preview?'这里是独立试航，正式航簿不会被这次尝试改变。':
    lit?'灯岬的引航灯已经点亮。下一次航行由你决定。':
      '海上没有必做的清单。挑一件想做的事，或者直接回船上。';
  section.append(el('p',words,'office-offshore'));
  for (const choice of choices) {
    const row=el('div','','port-row'), copy=el('div','','port-copy');
    copy.append(el('strong',choice.title),el('small',choice.detail));
    const button=el('button',choice.mark?'查看海图':'去看看','office-secondary');
    button.type='button'; button.dataset.officeKey='next-'+choice.id;
    button.setAttribute('aria-label',button.textContent+'：'+choice.title);
    button.onclick=()=>select(choice);
    row.append(copy,button); section.append(row);
  }
  const back=el('button','回到船上 · 自己决定','office-secondary');
  back.type='button'; back.dataset.officeKey='next-free';
  back.onclick=()=>select({close:true});
  section.append(back);
  root.append(section);
}
