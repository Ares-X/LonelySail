// Local observations only: keep the text separate from the conduct of the encounter.
export const seaEncounterText = {
  'bow-dolphins':{name:'海豚伴航',clue:'舷边传来一阵拍水声。',near:'海豚在船头逐浪，等它跃出水面再拍。'},
  'passing-shower':{name:'海上阵雨',clue:'前面有一阵雨，正随风移过来。',near:'想穿过雨幕，先收些帆。'},
  'drift-wreck':{name:'漂流的残船',clue:'水里露出半截桅杆，上面歇着两只鸟。',near:'绕到船尾看看，船名还在。'},
  'drift-crate':{name:'漂来的木箱',clue:'水上有只木箱，绳圈露在外面。',near:'让箱子从舷边过，放慢船速伸钩。'},
  'passing-packet':{name:'迎面邮船',clue:'前头有艘邮船。',near:'靠近到六十米内，可以打个招呼。'},
  'passing-whale':{name:'远洋过鲸', clue:'听见一阵低沉的鲸鸣。', near:'留意水面，等鲸背浮出来。'},
  'flying-fish-pass':{name:'飞鱼越浪', clue:'船前的水面闪过几道银光。', near:'飞鱼贴着浪尖掠过。'},
  'feeding-terns':{name:'燕鸥逐鱼', clue:'前头有几只燕鸥绕着同一片水面。', near:'燕鸥在往水里扎。下面有鱼群。'},
  'unmoored-lantern':{name:'无主漂灯', clue:'浪里漂着一只小灯架。', near:'靠近些，能看清那只顺浪漂来的灯。'}
};

const chineseVariants = {
  'bow-dolphins':[
    {clue:'舷边的浪里，有东西跟了上来。',near:'海豚跃过船头浪时，才拍得到。'},
    {clue:'水下有几道影子，和船走得一样快。',near:'船头的浪里，能等下一次出水。'}
  ],
  'passing-shower':[
    {clue:'前面一段海面发灰，是一片横移的雨。',near:'要往雨里走，可以先收一点帆。'},
    {clue:'远处一片雨脚，正跟着风移动。',near:'先把帆收小些，再决定要不要穿过去。'}
  ],
  'drift-wreck':[
    {clue:'前面歪着半截桅杆，船身已经进了水。',near:'从旁边绕过去，看看船尾。'},
    {clue:'浪间露出一段船帮，旁边立着根斜桅。',near:'想拆木板，先放慢，把船靠稳些。'}
  ],
  'drift-crate':[
    {clue:'浪里漂着一只木箱，拖着个绳圈。',near:'箱子贴着舷边过时，减了速才能伸钩。'},
    {clue:'浪托起一角木盖，底下是只箱子。',near:'舷边够得到绳圈，才好下钩。'}
  ],
  'passing-packet':[
    {clue:'前头有艘邮船驶来。',near:'进到六十米内，就能招呼那条船。'},
    {clue:'迎面那条是艘邮船。',near:'想问这段水路，隔得近些才喊得着。'}
  ],
  'passing-whale':[
    {clue:'这一带有鲸经过。',near:'鲸背露出水面时才看得清。'},
    {clue:'这片水里有只鲸，不必追。',near:'镜头放低些，兴许能等到它再浮起来。'}
  ],
  'flying-fish-pass':[
    {clue:'水面掠过一点银光。',near:'飞鱼若再跳一次，浪尖上才拍得到。'},
    {clue:'浪背亮了一下，转眼就没了。',near:'镜头留在这片浪上。飞鱼出水才拍得到。'}
  ],
  'feeding-terns':[
    {clue:'几只燕鸥在前头来回折返，没离开那片水。',near:'看它们扎下去的地方，鱼群就在下面。'},
    {clue:'那几只燕鸥绕回来，又压低了翅膀。',near:'它们都往一处扎。想看清，慢慢靠过去。'}
  ],
  'unmoored-lantern':[
    {clue:'浪里露出一只小灯架。',near:'靠近了，才看得清那副灯架。'},
    {clue:'水上漂着盏灯，浪落时露一下。',near:'想记下它，得让那盏灯落在镜头里。'}
  ]
};

export function seaEncounterClue({id,phase,textVariant=0}) {
  const lines=textVariant ? chineseVariants[id][textVariant-1] : seaEncounterText[id];
  return lines[phase==='near'?'near':'clue'];
}
