// Light the Fuse: this toy's own interface text in five languages (toy-specific, not a shared file).
// The text every toy shares (names for the More menu, Share, About) lives in i18n.ts. Until the toy is
// live its name stays here (i18n.ts: a toy not yet live keeps its name in its own strings.ts).

const en = {
  name_boom: 'Light the Fuse',
  desc_boom:
    'A string of red firecrackers hangs in a courtyard where firecrackers are banned. Strike a match fast, carry the flame slowly, touch the fuse, and the whole string goes off on its own while red paper covers the ground. A tiny physics toy, no sign-up.',
  hint_boom: 'Strike fast along the side of the box · carry the flame slowly',
  boom_count: '{n} bangs',
  // the notice on the wall and the two strips pasted under it later
  boom_notice: 'NO FIREWORKS\nIN THIS\nCOMPOUND',
  boom_notice_by: 'The Management',
  boom_strip1: 'Digital ones too. — The Management',
  boom_strip2: 'Fine. Happy New Year. — The Management',
  boom_alarm: 'Every scooter in the row is awake.',
  boom_dud_bang: 'A dud. Never pick those up.',
  boom_dud_real: 'A real dud.',
  boom_fast: 'Why run? You blew it out.',
  boom_burnt: 'Hot.',
  boom_finger: 'A finger will not light it. The matches are on the ground.',
  boom_next: 'Hang another string',
  boom_tag: 'Someone left you a string of firecrackers. Strike a match.',
}

const zhCN: typeof en = {
  name_boom: '放一挂',
  desc_boom:
    '禁放的小区院子里挂着一挂红鞭炮。火柴要划得快，火要端得稳，凑到引信上，整挂自己噼里啪啦响完，红纸铺满一地。打开即玩的物理小玩具。',
  hint_boom: '在火柴盒侧面快划一下 · 火要端得慢',
  boom_count: '已放 {n} 响',
  boom_notice: '本小区\n禁止燃放\n烟花爆竹',
  boom_notice_by: '物业',
  boom_strip1: '电子的也不行。——物业',
  boom_strip2: '算了。新年好。——物业',
  boom_alarm: '整排电动车都醒了。',
  boom_dud_bang: '哑炮。别捡。',
  boom_dud_real: '真哑。',
  boom_fast: '跑什么。火都灭了。',
  boom_burnt: '烫。',
  boom_finger: '手指点不着。火柴在地上。',
  boom_next: '再挂一串',
  boom_tag: '有人给你留了一挂鞭炮。划根火柴。',
}

const es: typeof en = {
  name_boom: 'Enciende la Mecha',
  desc_boom:
    'Una ristra de petardos rojos cuelga en un patio donde están prohibidos. Raspa la cerilla rápido, lleva la llama despacio, toca la mecha y la ristra entera estalla sola mientras el suelo se cubre de papel rojo. Un pequeño juguete de física, sin registro.',
  hint_boom: 'Raspa rápido en el lateral de la caja · lleva la llama despacio',
  boom_count: '{n} petardos',
  boom_notice: 'PROHIBIDO\nTIRAR\nPETARDOS',
  boom_notice_by: 'La Administración',
  boom_strip1: 'Los digitales también. — La Administración',
  boom_strip2: 'Vale. Feliz Año Nuevo. — La Administración',
  boom_alarm: 'Todas las motos de la fila se han despertado.',
  boom_dud_bang: 'Uno fallido. Nunca los recojas.',
  boom_dud_real: 'Fallido de verdad.',
  boom_fast: '¿Por qué corres? La has apagado.',
  boom_burnt: 'Quema.',
  boom_finger: 'Con el dedo no se enciende. Las cerillas están en el suelo.',
  boom_next: 'Colgar otra ristra',
  boom_tag: 'Alguien te ha dejado una ristra de petardos. Raspa una cerilla.',
}

const fr: typeof en = {
  name_boom: 'Allume la Mèche',
  desc_boom:
    'Une guirlande de pétards rouges pend dans une cour où ils sont interdits. Frotte l’allumette vite, porte la flamme lentement, touche la mèche, et toute la guirlande éclate toute seule pendant que le sol se couvre de papier rouge. Un petit jouet physique, sans inscription.',
  hint_boom: 'Frotte vite sur le côté de la boîte · porte la flamme doucement',
  boom_count: '{n} pétards',
  boom_notice: 'PÉTARDS\nINTERDITS\nDANS LA RÉSIDENCE',
  boom_notice_by: 'Le Syndic',
  boom_strip1: 'Les numériques aussi. — Le Syndic',
  boom_strip2: 'Bon. Bonne année. — Le Syndic',
  boom_alarm: 'Tous les scooters de la rangée sont réveillés.',
  boom_dud_bang: 'Un raté. Ne les ramasse jamais.',
  boom_dud_real: 'Un vrai raté.',
  boom_fast: 'Pourquoi courir ? Tu l’as soufflée.',
  boom_burnt: 'Ça brûle.',
  boom_finger: 'Avec le doigt, ça ne s’allume pas. Les allumettes sont par terre.',
  boom_next: 'Accrocher une autre guirlande',
  boom_tag: 'Quelqu’un vous a laissé une guirlande de pétards. Frottez une allumette.',
}

const ja: typeof en = {
  name_boom: '爆竹に火を',
  desc_boom:
    '爆竹禁止の団地の中庭に、赤い爆竹がひと連ぶら下がっている。マッチは速く擦り、火はゆっくり運ぶ。導火線に触れれば、ひと連まるごと勝手に鳴り、地面が赤い紙で埋まる。登録なしの小さな物理おもちゃ。',
  hint_boom: '箱の側面でマッチを速く擦る · 火はゆっくり運ぶ',
  boom_count: '{n} 発',
  boom_notice: '当団地内\n花火・爆竹\n禁止',
  boom_notice_by: '管理組合',
  boom_strip1: 'デジタルのもダメ。——管理組合',
  boom_strip2: 'もういい。あけおめ。——管理組合',
  boom_alarm: '並んだスクーターが全部起きた。',
  boom_dud_bang: '不発弾。絶対に拾わないこと。',
  boom_dud_real: '本当に不発。',
  boom_fast: 'なぜ走る。火が消えた。',
  boom_burnt: 'あつっ。',
  boom_finger: '指では火は点かない。マッチは足元にある。',
  boom_next: 'もうひと連つるす',
  boom_tag: '誰かが爆竹をひと連置いていった。マッチを擦って。',
}

export default { en, 'zh-CN': zhCN, es, fr, ja }
