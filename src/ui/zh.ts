// Traditional Chinese (書面語) text. See i18n.ts for how patterns work: # = a number, @ = a name, ~ = a game term.
// In a translation, #, @ and ~ are filled in order; write #2, @1 … to change the order.

/** Game terms: translated wherever they appear as whole words, inside any sentence. */
export const TERMS: Record<string, string> = {
  // weapons
  'Machine gun': '機槍', Gatling: '格林機砲', 'Beam rifle': '光束步槍', Bazooka: '火箭筒', 'Sniper rifle': '狙擊步槍', 'Missile pod': '飛彈莢艙', 'Artillery cannon': '榴彈砲',
  'Beam saber': '光束軍刀', 'Heat axe': '熱能斧', Knife: '戰術刀', 'AA guns': '防空砲', 'Main cannon': '主砲', 'Turret gun': '砲塔機槍',
  // parts
  'Sensor head': '感測頭部', Generator: '動力爐', 'Thruster legs': '推進腿部', 'Extra thrusters': '追加推進器', 'Heavy shield': '重型護盾', 'Repair module': '修復模組',
  'Mk III': 'III 型', 'Mk II': 'II 型', 'Mk I': 'I 型',
  // squad types and frames
  Assault: '突擊', Melee: '近戰', Heavy: '重裝', Sniper: '狙擊', Artillery: '砲擊', Support: '支援',
  General: '泛用型', Blade: '劍擊型', Marksman: '神射型', Raider: '突襲型', Fortress: '要塞型', 'Multi-lock': '多重鎖定型',
  'Dash strike': '衝刺斬', Overwatch: '警戒射擊', Transform: '變形', 'Siege mode': '攻城模式', 'Full burst': '全彈發射',
  // ranks
  Recruit: '新兵', Regular: '正規兵', Veteran: '老兵', Ace: '王牌', Legend: '傳奇', Elite: '精英',
  Recruits: '新兵隊', Regulars: '正規隊', Veterans: '老兵隊', Hardened: '百戰隊', Crack: '精銳隊', 'Elite guard': '近衛隊',
  // stats
  Reaction: '反應', Piloting: '操縱', Shooting: '射擊', Endurance: '耐力', Command: '指揮', Toughness: '耐久',
  // traits and triumphs
  Duelist: '決鬥者', Gunner: '砲手', Unkillable: '不死身', 'Iron nerves': '鋼鐵神經', Hunter: '獵手', Survivor: '生還者', Enhanced: '強化', 'Tailor-made': '專用', Mastered: '精通',
  // mission types and factions
  Capture: '佔領', 'Hold the line': '堅守防線', 'Rival hunt': '宿敵狩獵', 'Scrap collection': '廢料回收', 'Story mission': '主線任務', Skirmish: '遭遇戰',
  'Northern Accord': '北方協約', 'Crimson League': '赤紅同盟',
  // fixed units
  'Your mothership': '我方母艦', 'Enemy mothership': '敵方母艦', 'Old turret': '舊砲塔',
  // how a rival was beaten
  'heavy ordnance': '重火力', 'rifle fire': '步槍射擊', sniping: '狙擊', melee: '近戰',
  // salvage areas
  'Kessel junkyard': 'Kessel 廢料場', 'the Varn wreck field': 'Varn 殘骸區', 'Old Harrow depot': '舊 Harrow 補給站', 'the Salt Flats graveyard': '鹽原機體墳場', 'Tannis breaker yard': 'Tannis 拆解場',
};
/** Mission names are "Operation <A> <N>". */
export const MISSION_A: Record<string, string> = { Iron: '鋼鐵', Silent: '寂靜', Broken: '破碎', Amber: '琥珀', Winter: '寒冬', Hollow: '空谷', Red: '赤紅', Pale: '蒼白', Burning: '燃燒', Last: '最後', Granite: '花崗', Midnight: '午夜' };
export const MISSION_N: Record<string, string> = { Anvil: '鐵砧', Harbour: '港灣', Lantern: '燈火', Ridge: '山脊', Crossing: '渡口', Orchard: '果園', Gate: '之門', Spire: '尖塔', Reach: '河岸', Foundry: '鑄造廠', Causeway: '堤道', Hollow: '谷地' };

/** Shapes that a plain pattern cannot express. `t` translates a captured piece. */
export const RULES: [RegExp, (m: RegExpExecArray, t: (s: string) => string) => string][] = [
  [/^(Enemy|Your) (.+?) squad (.+)$/, (m, t) => `${m[1] === 'Enemy' ? '敵方' : '我方'} ${t(m[2])} 小隊${t(m[3])}`],
  [/^Difficulty (★+)$/, m => `難度 ${m[1]}`],
  [/^(shot down|driven off) by (.+?), (.+)$/, (m, t) => `被 ${m[2]} ${m[1] === 'shot down' ? '擊墜' : '擊退'}，${t(m[3])}`],
  [/^shot down, (.+)$/, (m, t) => `被擊墜，${t(m[1])}`],
  [/^(.+) \(hatch shut!\)$/, (m, t) => `${t(m[1])}（艙門已關！）`],
  [/^\((.+) frame(?:; last time (.+))?\)(,?)$/, (m, t) => `（${t(m[1])}機架${m[2] ? '；上次' + t(m[2]) : ''}）${m[3] ? '、' : ''}`],
  [/^Your (.+) squads are still Gen (\d+), so they will be outgunned\.$/, (m, t) => `你的${m[1].split(', ').map(t).join('、')}小隊仍是第 ${m[2]} 代機體，火力會被壓制。`],
  [/^(.+), levelled up \((.+)\)$/, (m, t) => `${t(m[1])}，升級（${m[2].split(', ').map(t).join('、')}）`],
  [/^(.+) \(and (\d+) free points? to place\)$/, (m, t) => `${m[1].split(', ').map(t).join('、')}（另有 ${m[2]} 點可自由分配）`],
  [/^(.+), a recruit, takes over the suit \(tuned to its old pilot: −(\d+) attack, −(\d+) defence\)$/, m => `新兵 ${m[1]} 接手機體（仍按原機師調校：攻擊 −${m[2]}、防禦 −${m[3]}）`],
  [/^(.+) was shot down but ejected, and (.+)$/, (m, t) => `${m[1]} 被擊墜但成功彈射，${t(m[2])}`],
  [/^(.+?) was shot down by (.+?) and (.+)$/, (m, t) => `${m[1]} 被 ${m[2]} 擊墜，${t(m[3])}`],
];

export const ZH: Record<string, string> = {
  // ---- more battle messages and statuses
  '~ destroyed!': '~被摧毀！', '~ is below half strength': '~戰力不足一半', 'fled the field': '逃離戰場', rallied: '重整旗鼓', '@ withdrew from the battle': '@ 撤出戰鬥', '@ landed hard': '@ 硬著陸', 'suit damaged, longer rest': '機體受損，需要較長時間休息',
  '@ crashed on the deck': '@ 在甲板墜毀', 'suit out of the battle': '機體退出戰鬥', 'suit out of the battle, pilot hurt': '機體退出戰鬥，機師受傷',
  'In ship': '艦內待命', 'Resting # s': '休息中 # 秒', Returning: '返回中', 'Returning…': '返回中…', Routing: '潰逃中', Fled: '已逃離', Crashed: '已墜毀', 'Shot down': '已被擊墜', Dead: '陣亡', Recovering: '療傷中',
  Launch: '出擊', 'Wait inside the ship': '留在艦內待命', '(hatch shut!)': '（艙門已關！）', '(Focus −#)': '（專注 −#）', '# units selected': '已選取 # 個單位', 'Carrying #/# salvage': '載運 #/# 件回收物', 'in commander aura': '指揮官光環內',
  'Objective # – # (first to #)': '目標分 # – #（先取 # 分者勝）',
  // ---- pursuit prompt
  '@ is breaking off.': '@ 正在脫離戰鬥。', '@ can chase.': '@ 可以追擊。', 'Target HP #%': '目標 HP #%', 'Focus #%': '專注 #%', 'Recommend: pursue': '建議：追擊', 'Recommend: let go': '建議：放過',
  'target is badly damaged': '目標已嚴重受損', 'target is far from its ship': '目標離母艦尚遠', 'good odds': '勝算不俗', 'your ace is low on HP or Focus': '我方王牌的 HP 或專注力偏低', 'enemy ship guns are close': '敵方艦砲就在附近',
  'enemy squads are covering the retreat': '敵方小隊正在掩護撤退', 'not worth the risk': '不值得冒險', Pursue: '追擊', 'Let go': '放過', Auto: '自動', 'Always let the AI decide for this ace': '這名王牌以後一律由 AI 決定',
  // ---- more end reasons
  'collection time is up': '回收時間結束', 'time ran out': '時間耗盡', 'both sides pulled back': '雙方各自撤退', 'you ordered a retreat': '你下令撤退',
  // ---- more report lines, history and refusals
  "@'s ~ Gen # suit is ready": '@ 的~第 # 代機體已完成', 'Rested for the week': '本週休整', 'Retreat fee': '撤退費用', 'Jackpot: a sealed cache worth #': '大發現：一個價值 # 的密封物資箱', 'The Last Line': '最後防線',
  'The Breakthrough:': '突破戰：', 'The Long Ridge:': '長嶺之戰：', 'The Last Line:': '最後防線：', 'came back augmented (~ +#, ~ −#)': '經強化改造後回歸（~ +#、~ −#）', 'has adapted against ~ (+# defence against it)': '已針對~作出適應（對其防禦 +#）',
  'shot down by @, now holds a grudge against @': '被 @ 擊墜，從此對 @ 懷恨在心', 'shot down by @, now fears @': '被 @ 擊墜，從此畏懼 @', 'driven off by @, now fears @': '被 @ 擊退，從此畏懼 @',
  'beat @, earned an ~ ~ weapon': '擊敗 @，取得~~武器', 'killed in action': '陣亡', 'rose from the ranks after a strong showing in @': '在 @ 中表現出色，從士兵中崛起', 'now holds a grudge against @': '從此對 @ 懷恨在心', 'now fears @': '從此畏懼 @',
  'Not enough funds or credit (needs #, credit limit #)': '資金及信貸不足（需要 #，信貸上限 #）', 'Headquarters is at its top level': '總部已達最高等級', 'No stat points left': '沒有剩餘的能力點', 'No such prototype frame': '沒有這款試作機架', 'No such suit': '沒有這部機體',
  'That line is already at Gen #': '該系列已達第 # 代', 'That squad already has a commander': '該小隊已有指揮官', 'This squad already has a commander': '這支小隊已有指揮官', 'That stat is at its limit': '該能力已達上限',
  'The pilot must be a ~ or have # triumphs': '機師必須是~或擁有 # 項戰績', 'This pilot already has a flagship suit or one on order': '這名機師已有旗艦機，或已下訂一部', 'This suit is already past Gen #': '這部機體已超過第 # 代',
  'An army can field # squads at most': '一支部隊最多可編 # 支小隊', 'An army can keep # flagship suits': '一支部隊最多可擁有 # 部旗艦機', 'You do not own ~': '尚未擁有~', 'You do not own ~ ~': '尚未擁有~ ~',
  // ---- promotions, rivals, hangar extras
  'Promotion: @': '晉升：@', 'Their style suits a': '其戰鬥風格適合', 'frame.': '機架。', 'New custom suit': '新造專用機', "Take over @'s suit": '接手 @ 的機體', 'Make squad commander': '任命為小隊指揮官', 'Not now': '暫不決定',
  'Commander squads steady nearby units': '指揮官小隊能穩定附近單位的士氣', 'Headquarters level # supports # custom suits.': '總部 # 級可支援 # 部專用機。', 'Upgrade it in Factory & shop.': '請到「工廠與商店」升級。',
  'The war is won.': '戰爭已經獲勝。', 'You can keep taking contracts for as long as you like.': '你可以繼續承接合約，想接多久都可以。', 'No known enemy aces.': '沒有已知的敵方王牌。', Fallen: '已陣亡', 'Grudge: @': '懷恨：@',
  'No custom suits yet.': '尚未有專用機。', 'A squad pilot who earns a promotion can be given one.': '取得晉升資格的小隊機師可獲配一部。', 'Fit prototype: ~ Gen #': '裝上試作機：~第 # 代', 'Build flagship: ~ Gen #': '建造旗艦機：~第 # 代',
  'Needs ~ #': '需要~ #', '@ has been fighting like a ~ pilot': '@ 的戰鬥方式一直像~機師', 'On order: ~ Gen #, # weeks to go.': '已下訂：~第 # 代，尚餘 # 週。', 'On order: ~ Gen #, # week to go.': '已下訂：~第 # 代，尚餘 # 週。',
  'Built as Gen #.': '以第 # 代規格建造。', 'Prototype frame': '試作機架', '~ Gen # blueprint': '~第 # 代設計圖', 'Top level.': '已達最高等級。', 'Once owned, the factory can build that flagship for an ace (Hangar).': '擁有後，工廠即可為王牌建造該旗艦機（機庫）。',
  'Main weapon': '主武器', 'Second weapon': '副武器', Head: '頭部', Legs: '腿部', '~ unlocks at Gen #': '~於第 # 代解鎖', '~ at Gen #': '第 # 代可用~',
  '+# weak-point aim with ranged weapons': '遠程武器弱點瞄準 +#', '+# ~ attack score': '~攻擊值 +#', '+# ranged attack score': '遠程攻擊值 +#', '+# on ejection and emergency landings': '彈射及緊急降落 +#', '+# ~': '+# ~',
  '+# attack score against enemy aces': '對敵方王牌攻擊值 +#', '+# defence score below half HP': 'HP 低於一半時防禦值 +#', 'The enemy lost # suits': '敵方損失 # 機', 'You lost # suits': '我方損失 # 機', Losses: '損失',
  'Defence score # (Focus −#)': '防禦值 #（專注 −#）', '@ of @ squad has fought well enough to become an ~.': '@2 小隊的 @1 表現出色，足以晉升為~。', '~ #s': '~ # 秒',
  'shot down': '被擊墜', 'driven off': '被擊退', 'drove off': '擊退對手', won: '獲勝', lost: '落敗',
  // ---- screens rebuilt in the list-and-detail pattern
  'Saved campaign': '已儲存的戰役', Faction: '陣營', Squads: '小隊', Commander: '指揮官', 'Known stats': '已知能力', History: '經歷', 'Active #': '現役 #', 'Fallen #': '已陣亡 #', Debrief: '任務總結',
  'What happened each week, who was lost, and your save.': '每週發生的事、陣亡名單，以及你的存檔。', Records: '紀錄', 'Save and settings': '存檔與設定', Campaign: '戰役',
  'Everyone starts as recruits.': '所有人都由新兵做起。', "Aces, yours and the enemy's, rise from squads that fight well.": '雙方的王牌都是從表現出色的小隊中崛起。', 'Road to Ace': '王牌之路', 'Best pilot': '最佳機師',
  "This squad's best pilot is its commander.": '這支小隊的最佳機師已是指揮官。', 'Promotion earned.': '已取得晉升資格。', 'Decide it on the Missions tab.': '請到「任務」分頁決定。',
  "The squad's best pilot earns a promotion at the full bar: a custom suit as an Ace, or command of the squad.": '進度條滿時，小隊的最佳機師會取得晉升資格：成為擁有專用機的王牌，或擔任小隊指揮官。',
  '~ ~ (# owned)': '~ ~（持有 #）', '~ (# owned)': '~（持有 #）',
  'Half progress': '進度減半', 'Full progress': '全數計算', "This contract is well below your army's level, so it only counts half towards promotions.": '這份合約遠低於你部隊的水平，晉升進度只計一半。',
  "This contract was well below your army's level: Road to Ace progress was halved": '這份合約遠低於你部隊的水平：王牌之路進度已減半',
  'Cdr @': '指揮官 @', '~ level # / #': '指揮等級 # / #', 'Mostly veterans, led by a commander squad.': '以老兵為主，由一支指揮官小隊帶領。', 'Mostly recruits, led by a commander squad.': '以新兵為主，由一支指揮官小隊帶領。', 'To the next level': '距離下一級', 'Command reach': '指揮範圍', '# m': '# 米', 'Squad bonus': '小隊加成',
  "A commander steadies units inside the command reach and learns from the squad's battles: each level widens the reach and adds 1 to a squad skill.": '指揮官能穩定指揮範圍內單位的士氣，並從小隊的戰鬥中成長：每升一級，範圍擴大，並為小隊一項技能加 1。',
  'Cdr @ of @ reached command level #: wider command, +# ~': '@2 的指揮官 @1 升至指揮等級 #：指揮範圍擴大，~ +#',
  // ---- menu and header
  'Mecha War': 'Mecha War', 'Mercenary command': '傭兵指揮部', 'Lead a mercenary army of mobile suits.': '率領一支機動兵器傭兵團。',
  'Take contracts, fight battles the Total War way, and turn green pilots into aces with suits built around how they fight.': '承接合約，以大規模會戰的方式作戰，把新兵培養成王牌，並按他們的戰鬥方式打造專用機。',
  'Continue campaign': '繼續戰役', Continue: '繼續', 'New campaign': '新戰役', 'Commander name': '指揮官名稱', 'Both armies use the same suits for now.': '目前兩個陣營使用相同的機體。', 'Your lead ace:': '你的首席王牌：',
  Difficulty: '難度', Normal: '一般', Easier: '較易', 'Easier means a quarter fewer enemy squads.': '「較易」即敵方小隊減少四分之一。', 'A quarter fewer enemy squads in every mission': '每個任務的敵方小隊減少四分之一', 'Easier (a quarter fewer enemies)': '較易（敵人減少四分之一）',
  Start: '開始', 'Starting a new campaign replaces the saved one.': '開始新戰役會取代現有存檔。', 'Quick battle': '快速戰鬥', 'One even fight, # squads and an ace on each side, outside the campaign.': '一場勢均力敵的戰鬥，雙方各有 # 支小隊和一名王牌，不計入戰役。',
  'Good for trying the controls.': '適合用來熟習操作。', Fight: '開戰', 'Move a save': '轉移存檔', 'Saves live in this browser.': '存檔保存在此瀏覽器內。', 'To move one, copy the save code from the Log tab and paste it here.': '如要轉移，請在「記錄」分頁複製存檔碼，然後貼到這裡。',
  'Paste a save code': '貼上存檔碼', 'Load this save': '載入此存檔', 'That save code could not be read': '無法讀取該存檔碼', Dark: '深色', Light: '淺色', 'Switch between light and dark': '切換淺色／深色', 'Switch language': '切換語言', Week: '週次', Funds: '資金', 'Funds #': '資金 #', 'funds #': '資金 #',
  Missions: '任務', Army: '部隊', Hangar: '機庫', 'Factory & shop': '工廠與商店', Log: '記錄',
  // ---- missions
  'One mission per week.': '每週一個任務。', 'Wages and upkeep this week:': '本週薪金及維護費：', 'Rest this week': '本週休整', 'Pay wages, take no mission': '支付薪金，不接任務', 'Mission #': '任務 #', 'Low risk': '低風險', 'Pays #': '報酬 #',
  Location: '地點', Sector: '區域', Ground: '地形', Junkyard: '廢料場', 'Open field': '開闊地', Objective: '目標', Opposition: '敵情', Pay: '報酬', 'On completion': '完成後', 'Salvage only': '僅回收物', 'Take mission': '接受任務',
  'Battlefield preview': '戰場預覽', 'Theatre map with # mission markers': '戰區地圖，共 # 個任務標記', '# enemy squads:': '敵方小隊 # 支：', 'Roughly # enemy squads.': '約 # 支敵方小隊。', 'No detail.': '沒有詳情。', 'No enemy aces reported.': '未有敵方王牌的報告。',
  'Mostly regulars, led by a commander squad.': '以正規兵為主，由一支指揮官小隊帶領。', 'Mostly recruits.': '以新兵為主。', 'Mostly regulars.': '以正規兵為主。', 'Mostly veterans.': '以老兵為主。',
  'Enemy aces:': '敵方王牌：', 'unknown.': '不明。', '(never fought)': '（未曾交手）', '# salvage piles reported.': '回報有 # 堆廢料。', 'This area has been picked over recently.': '此區域近期已被搜刮過。',
  '# spare suit parts in store.': '倉庫有 # 份備用機體零件。', '# squads are under strength.': '# 支小隊未滿編。', '# squad is under strength.': '# 支小隊未滿編。', 'Refill all': '全部補充', 'up to #': '最多 #', 'Replacement suits can be bought on credit, down to −#.': '補充機體可以賒帳購買，最低至 −#。',
  // ---- army
  'Aces and custom suits #/#': '王牌與專用機 #/#', 'Squads #/#': '小隊 #/#', "Units level up from what they do in battle, and so do the enemy's.": '單位會按戰鬥中的表現升級，敵方亦然。', Service: '服役', Experience: '經驗', Kills: '擊墜', 'Wage per week': '每週薪金',
  Orders: '指令', Control: '控制', You: '你', you: '你', Style: '作風', 'Open suit settings': '開啟機體設定', 'Pilot stats': '機師能力', 'One free point per promotion.': '每次晉升可自由分配一點。',
  'Most points come from how this pilot fights: damage by weapon type, hits taken, shots dodged, flanking.': '大部分點數來自這名機師的戰鬥方式：各類武器造成的傷害、承受的攻擊、閃避的射擊、側翼攻擊。',
  Strength: '戰力', Suits: '機體', 'Skills learned in battle': '實戰習得技能', 'Three points per level, placed by what the squad did: ranged damage, close combat, fire avoided, hits taken.': '每級三點，按小隊的表現分配：遠程傷害、近身戰、避開火力、承受攻擊。',
  'Who gives this squad its orders in battle': '戰鬥中由誰指揮這支小隊', Refill: '補充', Disband: '解散', '★ Cdr @': '★ 指揮官 @', 'Gen #': '第 # 代', '~ Gen #': '~第 # 代', '~ frame': '~機架', '~ squad': '~小隊', '@ squad': '@ 小隊',
  'Grudge:': '懷恨：', 'Fears @': '畏懼 @', 'Adapted vs ~': '已適應~', Augmented: '強化改造', 'Injured: misses next mission': '負傷：缺席下次任務', 'Suit being rebuilt': '機體重建中', Injured: '負傷',
  '# free stat point to place.': '有 # 點能力點可自由分配。', '# free stat points to place.': '有 # 點能力點可自由分配。', 'Spend a free point on ~': '把一點自由點數加到~', Scars: '傷痕', Triumphs: '戰績', 'No units.': '沒有單位。',
  // ---- hangar
  'Suit settings': '機體設定', 'Pick a part to fit.': '請選擇要裝上的部件。', 'Pick a slot to change its part.': '請選擇部位以更換部件。', Weapon: '武器', 'Frame parts': '機架部件', Backpack: '背包', Frame: '機架', Combat: '戰鬥', 'Pilot fit': '機師適性', Load: '負載', Workshop: '工房',
  'Hit points': '耐久值', Armour: '裝甲', Mobility: '機動', 'Speed walk / boost': '速度 步行／推進', Sight: '視野', Attack: '攻擊', 'Defence score': '防禦值', Ability: '技能', None: '無', Weight: '重量', '~ output': '~輸出', '~ needed / @ has': '所需~／@ 現有',
  'Gen # needs a ~ pilot or # triumphs (#/#).': '第 # 代需要~機師或 # 項戰績（#/#）。', '~ parts are free to swap.': '~部件可免費更換。', 'Better parts come from the shop, salvage and scrap runs.': '更好的部件來自商店、戰利品和回收行動。',
  'WT #': '重量 #', 'EN #': '能耗 #', 'DMG #': '傷害 #', 'RNG #': '射程 #', 'Aim +#': '瞄準 +#', 'Sight +#': '視野 +#', 'Mobility +#': '機動 +#', 'Speed ×#': '速度 ×#', 'Output #': '輸出 #', 'Armour +#': '裝甲 +#', fitted: '已裝備',
  'change part': '更換部件', 'Main weapon:': '主武器：', 'Second weapon:': '副武器：', 'Head:': '頭部：', 'Legs:': '腿部：', 'Backpack:': '背包：', 'Suit figure': '機體圖', 'Nothing to build for this suit right now.': '這部機體目前沒有可建造的項目。', '(# owned)': '（持有 #）',
  'boost ×#, mobility +#, piloting requirement +#': '推進 ×#、機動 +#、操縱需求 +#', 'adds a homing missile salvo': '追加一輪追蹤飛彈齊射', '+# defence and +# armour against hits from the front': '對正面攻擊防禦 +#、裝甲 +#', 'repairs # HP per second': '每秒修復 # HP',
  Retune: '重新調校', 'Refit to ~ frame': '改裝為~機架', 'Upgrade to ~ Gen #': '升級為~第 # 代', 'Tuned for another pilot: −# attack, −# defence': '按另一名機師調校：攻擊 −#、防禦 −#', 'Too much suit for this pilot: mobility −#, speed −#%.': '機體超出這名機師的能力：機動 −#、速度 −#%。',
  'Being rebuilt.': '重建中。', 'Ready in # week.': '# 週後完成。', 'Ready in # weeks.': '# 週後完成。', 'Too heavy for this frame (#/#)': '超出此機架的載重（#/#）', 'Not enough generator output (#/#)': '動力爐輸出不足（#/#）', 'A suit needs a main weapon': '機體必須裝備主武器',
  // ---- factory and shop
  'Build squads': '組建小隊', Research: '研究', 'Parts shop': '部件商店', Store: '倉庫', 'Headquarters & blueprints': '總部與設計圖', Headquarters: '總部', 'Labs free': '研究所閒置', 'Level #': '# 級', 'Level #:': '# 級：', '# in stock': '存貨 #', '# kinds': '# 種', '# wk left': '尚餘 # 週',
  'Mass-produced squads': '量產小隊', 'Machine guns and knives.': '機槍與戰術刀。', 'The all-rounder.': '全能型。', 'Heat axes and shields.': '熱能斧與護盾。', 'Closes in and hunts snipers and artillery.': '近身突入，獵殺狙擊與砲擊小隊。',
  'Gatlings and thick armour.': '格林機砲與厚重裝甲。', 'Holds the front.': '鎮守前線。', 'Long rifles.': '長程步槍。', 'Fragile, deadly to heavies, must stand still to fire.': '脆弱，但對重裝機致命，必須靜止才能開火。',
  'Indirect cannon fire.': '曲射砲火。', 'Breaks groups and wears down aces.': '打散密集隊形，消耗王牌。', 'Repairs nearby suits and restores ace Focus.': '修復附近機體並回復王牌的專注力。', Build: '建造', 'Your army is at its squad limit': '部隊已達小隊上限',
  'Mass-produced generations': '量產機世代', 'A new generation upgrades every squad of that type at once.': '新世代會一次過升級該類型的所有小隊。', 'Gen #: HP +#%, armour +#, damage +#%.': '第 # 代：HP +#%、裝甲 +#、傷害 +#%。',
  'Gen #: HP +#%, armour +#, damage +#%, pilot skill +#.': '第 # 代：HP +#%、裝甲 +#、傷害 +#%、機師技能 +#。', 'Replacement suits cost #% more per generation.': '每高一代，補充機體的費用增加 #%。', 'One project at a time.': '每次只能進行一個項目。',
  'In the labs:': '研發中：', '# weeks to go.': '尚餘 # 週。', '# week to go.': '尚餘 # 週。', '# weeks': '# 週', 'Now Gen #': '現為第 # 代', 'Research Gen #': '研究第 # 代', 'Top generation': '已達最高世代', 'The labs are busy': '研究所正在忙',
  "This week's stock": '本週存貨', Buy: '購買', 'Sold out until next week.': '已售罄，下週補貨。', 'Parts are fitted in the Hangar.': '部件請到機庫裝上。', 'In store': '庫存', '×# owned': '持有 ×#', 'Sell one': '出售一件', 'Empty.': '空。',
  'supports # custom suits.': '可支援 # 部專用機。', Upgrade: '升級', 'Flagship blueprints': '旗艦機設計圖', 'No one is selling flagship blueprints yet.': '暫時未有人出售旗艦機設計圖。', 'Check back from week #.': '第 # 週起再來看看。',
  'Nothing on offer.': '目前沒有出售。', 'Owned:': '已擁有：', 'On offer:': '出售中：', 'Buy blueprint': '購買設計圖',
  // ---- briefing and report
  Briefing: '任務簡報', 'Choose who goes.': '選擇出擊單位。', 'You place them on the map next.': '下一步會在地圖上部署。', 'Who goes #/#': '出擊名單 #/#', 'Control (AI or you) can be changed per card during the battle.': '戰鬥中可按卡片更改控制方式（AI 或你）。',
  'Your ship starts on the left, the enemy on the right.': '我方母艦在左，敵方在右。', Back: '返回', 'Go to deployment': '前往部署', 'Pick at least one unit': '最少選擇一個單位', '# cards at most': '最多 # 張卡片',
  'Mission complete': '任務完成', 'Mission failed': '任務失敗', Retreated: '已撤退', Draw: '平手', Money: '收支', 'Mission earned': '任務收入', "This week's running costs": '本週營運開支', 'Paid every week, whatever you do with it.': '不論本週做甚麼，每週都要支付。',
  "Week's result": '本週結算', 'Back to base': '返回基地', 'Main menu': '主選單',
  // ---- rivals and log
  'Enemy aces who survive a battle come back changed: adapted to how they lost, or with better weapons in the style they won with.': '在戰鬥中生還的敵方王牌會帶著改變回歸：針對落敗的方式作出適應，或按取勝的風格換上更強的武器。',
  'No intel until you meet them in battle.': '交手之前沒有情報。', 'Never fought': '未曾交手', 'Week #:': '第 # 週：', 'Week #': '第 # 週', 'week #': '第 # 週', 'driven off by @, now holds a grudge against @': '被 @ 擊退，從此對 @ 懷恨在心',
  Memorial: '陣亡名錄', 'No one lost.': '無人陣亡。', 'Nothing yet.': '暫無記錄。', '@, commander of @': '@2 小隊指揮官 @1', 'The game saves in this browser after every week.': '遊戲每週結束後會在此瀏覽器自動存檔。', 'Copy this code to move the campaign to another device.': '複製此存檔碼，即可把戰役轉移到另一部裝置。',
  'Copy save code': '複製存檔碼', Save: '存檔', 'Abandon campaign': '放棄戰役', 'Save code copied': '已複製存檔碼', 'Select the code and copy it by hand': '請選取存檔碼後手動複製', Weeks: '週數',
  // ---- battle screen
  Pause: '暫停', Resume: '繼續', 'AI: all': 'AI：全部', 'AI: mixed': 'AI：部分', 'AI: none': 'AI：無', Box: '框選', All: '全選', Tilt: '傾斜', Reset: '重設', Retreat: '撤退', 'End collection': '結束回收', 'Click again to confirm': '再按一次確認',
  'Drag a box to select units': '拖曳方框以選取單位', 'Select every unit': '選取所有單位', 'Rotate left (Q)': '向左旋轉 (Q)', 'Rotate right (E)': '向右旋轉 (E)', 'Tilt the view (T)': '傾斜視角 (T)', 'Reset the camera': '重設鏡頭',
  'Hand every unit to the AI, or take them all back': '把所有單位交給 AI，或全部收回', 'Order for AI-controlled units': '給 AI 控制單位的指令', 'Controls and rules': '操作及規則',
  Advance: '推進', 'All-out attack': '全力進攻', 'Fall back': '後撤', 'Protect the ship': '保護母艦', 'Take the objective': '奪取目標',
  'Your ship #%': '我方母艦 #%', 'Enemy ship #%': '敵方母艦 #%', 'Your ship lost': '我方母艦已失', 'Enemy ship lost': '敵方母艦已失', 'Salvage banked #': '已回收 #', 'piles left #': '剩餘廢料堆 #', '#:# left': '剩餘 #:#', 'Hold for #:#': '堅守 #:#',
  'Deployment.': '部署階段。', 'Select units and click inside the marked zone to place them.': '選取單位後，在標示區域內點擊以放置。', 'Aces can wait inside the ship.': '王牌可留在母艦內待命。', 'Start battle': '開始戰鬥',
  'HP #/#': 'HP #/#', 'Focus #/#': '專注 #/#', 'Heat #': '熱量 #', 'Suits #/#': '機體 #/#', 'Morale #': '士氣 #', 'Defence score #': '防禦值 #', 'Armour #': '裝甲 #', Focus: '專注力',
  'Return to ship': '返回母艦', 'Emergency landing': '緊急降落', 'Withdraw from battle': '撤出戰鬥', 'You control': '由你指揮', 'AI controls': 'AI 控制', 'Your orders': '由你指揮', Careful: '謹慎', Reckless: '魯莽', Pursuit: '追擊',
  'Ask me': '詢問我', 'AI decides': '由 AI 決定', 'Always chase': '一律追擊', 'Never chase': '一律不追', 'Lands at once, even under fire.': '即使在火力下也立即降落。', 'Risk of damage or a crash.': '有損壞或墜毀的風險。',
  'Leave the battle by your map edge.': '從我方地圖邊緣撤出戰鬥。', 'The unit keeps its suits and earns half XP.': '該單位保留機體，並取得一半經驗。', Chasing: '追擊中', Destroyed: '已被摧毀',
  '(assault)': '（突擊）', '(heavy)': '（重裝）', '(sniper)': '（狙擊）', '(artillery)': '（砲擊）', '(support)': '（支援）', '(~)': '（~）',
  'YOUR SHIP': '我方母艦', 'ENEMY SHIP': '敵方母艦', OBJECTIVE: '目標', HELD: '已佔領', 'ENEMY HELD': '敵方佔領', 'LEVEL UP': '升級', PAUSED: '已暫停', JOINT: '關節', HEAD: '頭部', THRUSTER: '推進器', GENERATOR: '動力爐', FULL: '滿載',
  Victory: '勝利', Defeat: '戰敗', 'Collection over': '回收結束', 'Battle time #:#.': '戰鬥時間 #:#。', 'you called the collection off': '你中止了回收行動', 'Your commander is down': '我方指揮官被擊墜', 'Enemy commander is down': '敵方指揮官被擊墜', 'Enemy army': '敵方部隊',
  '@ made a clean emergency landing': '@ 緊急降落成功',
  // ---- battle help
  'Melee squads and blade aces dash through the enemy: they run out the far side, striking everything they cross, then turn and come again.': '近戰小隊和持劍王牌會衝過敵陣：從另一側穿出，沿途斬擊所有經過的敵人，然後掉頭再來。', 'A dashing unit is harder to shoot.': '衝刺中的單位較難被射中。',
  'How it works': '運作方式', PC: '電腦', Phone: '手機', Close: '關閉', 'Left click a unit or its card to select; drag to box-select; Shift adds.': '左鍵點選單位或其卡片；拖曳可框選；按住 Shift 可加選。',
  'Right click ground = move; right click enemy = attack;': '右鍵點地面＝移動；右鍵點敵人＝攻擊；', 'right-drag': '右鍵拖曳', '= formation line.': '＝ 排成陣線。', 'Long-press then drag': '長按後拖曳', 'One finger pans, two fingers zoom and rotate.': '單指平移，雙指縮放及旋轉。',
  'Space pause': '空白鍵 暫停', 'R return to ship': 'R 返回母艦', 'F ability': 'F 技能', 'Q/E rotate': 'Q/E 旋轉', 'T tilt': 'T 傾斜', 'wheel zoom': '滾輪 縮放', 'WASD pan': 'WASD 平移', 'Ctrl+#–# save group.': 'Ctrl+#–# 儲存編組。',
  'Tap a unit or card to select; tap ground = move; tap enemy = attack.': '點選單位或卡片；點地面＝移動；點敵人＝攻擊。', 'Each card is either under your orders or run by the AI.': '每張卡片不是由你指揮，就是交由 AI 控制。', 'AI cards follow the army order in the top bar.': 'AI 卡片會跟從頂部的全軍指令。',
  'Aces dodge using': '王牌以', '. When it runs low, send them back to the ship to rest (# s). An emergency landing is instant but can damage or wreck the suit.': '閃避攻擊。專注力偏低時，可讓他們返回母艦休息（# 秒）。緊急降落即時完成，但可能損壞甚至摧毀機體。',
  'Squads break and run when morale hits zero.': '士氣歸零時小隊會潰逃。', 'Hits from the side and rear hurt more and scare them faster.': '來自側面和後方的攻擊傷害更高，也更快打擊士氣。', 'Units within # m of your ship rearm.': '距離母艦 # 米內的單位會補充彈藥。',
  'Units level up during the fight from what they do: ranged damage raises ~, close combat ~, taking hits ~, avoided fire ~.': '單位會按戰鬥中的表現升級：遠程傷害提升~，近身戰提升~，受到攻擊提升~，避開火力提升~。', "The enemy's units do the same.": '敵方單位亦然。',
  'Squads cannot shoot through a friendly squad in the way (artillery fires over; a squad on a hill fires over those below).': '小隊無法穿過擋路的友軍小隊射擊（砲擊可越過射擊；山丘上的小隊可越過下方友軍射擊）。', 'Spread your line.': '請把戰線拉開。',
  // ---- battle messages
  '@ @ squad is routing!': '@ @ 小隊潰逃！', '@ @ squad was wiped out': '@ @ 小隊全滅', 'is routing!': '潰逃！', 'was wiped out': '全滅',
  '@, commander of @, was killed': '@2 小隊指揮官 @1 陣亡', '@ army': '@ 軍', '@ broke off the chase': '@ 放棄追擊',
  '@ commander is down': '@ 指揮官被擊墜', ejected: '已彈射', '@ destroyed!': '@ 被摧毀！', '@ ejected and will lead @ again': '@ 成功彈射，將繼續帶領 @',
  '@ is below half strength': '@ 戰力不足一半', '@ is chasing @': '@ 正在追擊 @', '@ is returning to the ship': '@ 正在返回母艦',
  '@ landed': '@ 已降落', 'resting # s': '休息 # 秒', '@ launched': '@ 出擊', '@ levelled up:': '@ 升級：', '@ squad levelled up:': '@ 小隊升級：',
  '@ unloaded # salvage': '@ 卸下 # 件回收物', '@ was shot down': '@ 被擊墜', 'no ejection seen': '未見彈射', 'the pilot ejected': '機師已彈射',
  'The enemy captured a point': '敵方佔領了一個據點', 'You captured a point': '我方佔領了一個據點',
  'Ambush!': '伏擊！', 'An enemy patrol is moving in.': '敵方巡邏隊正在接近。', 'Scavengers have turned up to fight over the scrap!': '拾荒者前來爭奪廢料！',
  // ---- why a battle ended
  'all enemy units were destroyed or routed': '敵方單位已全數被殲滅或潰逃', 'all the salvage is aboard': '所有回收物已運上母艦', 'all your units were destroyed or routed': '我方單位已全數被殲滅或潰逃',
  'the enemy held the objectives': '敵方守住了據點', 'the enemy mothership was destroyed': '敵方母艦被摧毀', 'you held the line': '成功守住防線', 'you held the objectives': '我方守住了據點', 'your mothership was destroyed': '我方母艦被摧毀',
  win: '勝利', lose: '失敗', retreat: '撤退', draw: '平手',
  // ---- mission board text
  'A decisive battle.': '決定性的一戰。', 'Winning it moves the war forward.': '取勝將推進戰局。', 'A known enemy ace is in this force.': '這支部隊中有已知的敵方王牌。', 'Bring them down for a bigger bounty.': '擊墜對方可獲更高懸賞。',
  'A larger force is coming.': '更大規模的敵軍正在逼近。', 'Keep your mothership alive for # minutes.': '保護母艦存活 # 分鐘。', 'Collect salvage from the piles and bring it back to your ship.': '從廢料堆回收物資並運回母艦。',
  'Low pay, low risk, and once in a long while a real find.': '報酬低、風險低，偶爾會找到真正的好東西。', 'Destroy the enemy mothership, or break every enemy unit.': '摧毀敵方母艦，或擊潰所有敵方單位。',
  'Hold the three marked points.': '佔領三個標示據點。', 'First side to # objective points wins.': '先取得 # 目標分的一方獲勝。',
  'Salvage run:': '回收行動：', 'The Breakthrough': '突破戰', 'The Long Ridge': '長嶺之戰', 'Hunt:': '狩獵：',
  // ---- after-battle report
  '# kills': '擊墜 #', '# kill': '擊墜 #', 'Suits lost': '損失機體', 'Units levelled up': '升級單位', 'Enemy suits shot down': '擊墜敵機', 'Lv #': '# 級', 'Lv # ▲ #': '# 級 ▲ # 級', 'Lv # ▼ #': '# 級 ▼ # 級', '~ ▲ ~': '~ ▲ ~',
  'Defence score: makes this pilot harder to hit.': '防禦值：令這名機師更難被擊中。', 'Half of it also guards the weak points.': '其一半數值亦用於保護弱點。', 'Better odds when ejecting and on emergency landings.': '提高彈射及緊急降落的成功機會。',
  'Attack score and weak-point aim with ranged weapons.': '遠程武器的攻擊值及弱點瞄準。', 'Attack score and weak-point aim with ~ weapons.': '~武器的攻擊值及弱點瞄準。', 'Focus: # for each point.': '專注：每點 #。', 'Above #, Focus comes back faster.': '高於 # 時，專注回復更快。',
  'For a squad commander: how far their command reaches.': '小隊指揮官專用：決定指揮範圍。', 'Defence score: makes the squad harder to hit.': '防禦值：令小隊更難被擊中。', '+#% suit HP for each point.': '每點令機體 HP +#%。',
  'Earned by beating enemy aces with this kind of weapon.': '以這類武器擊敗敵方王牌而獲得。', 'These weapons: +#% damage and +# attack score.': '這類武器：傷害 +#%，攻擊值 +#。', '~: +# weak-point aim.': '~：弱點瞄準 +#。',
  '~: +# attack score on the first shot from a quiet gun.': '~：靜止後第一發攻擊值 +#。', '~: +# more attack score.': '~：攻擊值再 +#。', '~: +# ~ for the pilot.': '~：機師的~ +#。', '+# defence score against this kind of weapon.': '對這類武器防禦值 +#。',
  'Already counted in the stats.': '已計入能力值。', '+# attack score against this pilot.': '對這名機師攻擊值 +#。', 'Goes for them first and always gives chase.': '優先攻擊對方，並且必定追擊。',
  '−# attack and −# defence within # m of this pilot.': '攻擊 −#、防禦 −#（在這名機師 # 米範圍內）。', 'Will not chase them and pulls back sooner.': '不會追擊對方，並會更早撤退。',
  '# of # ready for the next battle.': '# / # 機可出戰下一場。', '# shot down, then recovered after the win.': '# 機被擊落，勝利後已回收。', '# destroyed for good: replace them with Refill at the base.': '# 機徹底被毀：請回基地按「補充」補回。', '# places were already empty.': '# 個位置原本已空缺。',
  'Suits destroyed': '被毀機體', 'Destroyed: needs replacing': '被毀：需要補充', 'Wiped out': '全滅', 'Wiped out in the fight.': '戰鬥中全滅。', 'The recovered suits keep the squad going; its Road to ~ starts again': '回收的機體令小隊得以保留；其~之路重新計算',
  'Wiped out.': '全滅。', 'The squad keeps its name: refill it at the base.': '小隊番號保留：請回基地補充。', 'Its Road to ~ starts again': '其~之路重新計算', 'The pilot got out alive': '機師已安全逃生', 
  'Warning: the enemy fields Gen # suits.': '警告：敵方使用第 # 代機體。', 'Research newer suits in the Factory first, or take a contract with fewer stars.': '請先到工廠研究新一代機體，或改接星數較低的合約。', 'The ~ suit was lost with its pilot': '~機體與機師一同失去',
  'What it costs each week': '每週開支', 'Weekly bill now': '現時每週開支', 'As an ~': '晉升為~', 'As squad commander': '擔任小隊指揮官', '# a week (+#)': '每週 #（+#）', 'An ~ also needs a custom suit (# once) and keeps #% of their kill bounties.': '~另需一部專用機（一次過 #），並分得其擊墜懸賞的 #%。', 'The wage rises to # a week as a ~.': '晉升為~後，薪金升至每週 #。',
  'Missions •': '任務 •', 'Army •': '部隊 •',
  'A suit with a ~ can guard an ally: select it, press Guard, then pick the ally (or right click the ally).': '裝有~的機體可以掩護友軍：選取它，按「掩護」，再點選要保護的友軍（或直接右鍵點擊友軍）。', 'It stands in the line of fire and the shield takes the shots until it breaks.': '它會站在火線上，由護盾承受射擊，直至護盾損毀。', 'Weak-point hits go past a shield.': '命中弱點的攻擊會繞過護盾。',
  'Shield #/#': '護盾 #/#', 'Guard an ally': '掩護友軍', 'Pick the ally to guard…': '請點選要掩護的友軍…', 'Guarding @ (stop)': '正在掩護 @（停止）', 'Stand between an ally and the enemy and take the shots meant for it.': '站在友軍與敵人之間，代為承受射擊。', 'Press, then pick the ally.': '按下後再點選友軍。', 'Right-clicking an ally does the same.': '右鍵點擊友軍亦可。',
  'How long this unit stays in a losing fight.': '這個單位在劣勢中會堅持多久。', 'A Careful squad down to two suits pulls out when a shield suit under AI control can cover it.': '「謹慎」的小隊剩下兩機時，如有 AI 控制的護盾機可以掩護，便會撤離戰場。',
  '@ moves to cover @': '@ 前往掩護 @', '@ is pulling out; @ covers the retreat': '@ 正在撤離；@ 掩護撤退', "@'s shield is broken": '@ 的護盾已損毀', BLOCK: '格擋', 'The shield itself takes # damage before it breaks.': '護盾本身可承受 # 點傷害才會損毀。', 'Lets the suit guard an ally': '可讓機體掩護友軍', 'Called back on its last suits': '只剩少量機體，已被召回',
  '★ @ squad': '★ @ 小隊',
  'Killed in action': '陣亡', 'Suit destroyed': '機體被毀', 'In service': '仍可作戰', 'Lost in this battle': '本場損失', 'Empty place': '空缺', '# of # suits left, # lost, # recovered': '剩餘 # / # 機，損失 # 機，回收 # 機', 'Recovered after the win': '戰後回收', 'Suit health #%': '機體狀態 #%', 'Withdrew early: half XP': '提早撤出：經驗減半', '# loads of scrap sold': '售出 # 批廢料', '+# XP': '+# 經驗', 'dodged # shots': '閃避 # 發',
  'lost # suit': '損失 # 機', 'lost # suits': '損失 # 機', 'no losses': '無損失', 'lost a level to green replacements': '因補入新兵而降一級',
  '@ beat @ with ~ and earned:': '@ 以~擊敗 @，取得：', '~ ~ weapon.': '~~武器。', '@ grew from how they fought:': '@ 從戰鬥方式中成長：',
  '@ is dead.': '@ 已陣亡。', '@ is getting stronger': '@ 正在變強', '@ is injured and misses the next mission': '@ 負傷，缺席下次任務',
  '@ of @ squad has earned a promotion': '@2 小隊的 @1 取得晉升資格', 'decide it at the base': '請回基地決定',
  '@ was driven off by @ and now fears @.': '@ 被 @ 擊退，從此畏懼 @。', '@ was driven off by @ and now holds a grudge against @.': '@ 被 @ 擊退，從此對 @ 懷恨在心。',
  '@ was killed in action.': '@ 陣亡。', '@ was promoted to ~': '@ 晉升為~', 'gained the trait ~': '獲得特質「~」', '@ was shot down but ejected.': '@ 被擊墜但成功彈射。',
  "@'s suit was destroyed": '@ 的機體被摧毀', 'rebuilt by the week after next': '將於下下週重建完成', 'A new enemy ace has made a name:': '新的敵方王牌嶄露頭角：',
  'Contract pay': '合約報酬', 'Kill bounties': '擊墜懸賞', 'Mothership repairs': '母艦維修', 'Mothership upkeep': '母艦維護費', "Pilots' kill shares": '機師擊墜分成', Pilots: '機師', Rivals: '宿敵', Salvage: '回收物',
  'Scrap and caches': '廢料與物資箱', 'Suit repairs': '機體維修', Wages: '薪金', 'Wages deferred (in debt)': '薪金延後支付（負債中）', 'Your army': '我方部隊',
  'Found:': '發現：', 'Spare suit parts (refills one squad suit)': '備用機體零件（可補充一部小隊機體）',
  'In debt:': '負債中：', 'your backers sent # crates of spare suit parts': '出資人送來 # 箱備用機體零件', 'Out of money:': '資金耗盡：', 'your backers lent you @, an ~ squad': '出資人借出 @（~小隊）',
  'Research finished:': '研究完成：', 'every ~ squad now fields Gen # suits': '所有~小隊現已換裝第 # 代機體',
  // ---- refusals
  'Headquarters level # supports # custom suits': '總部 # 級可支援 # 部專用機', 'upgrade it first': '請先升級總部', 'No blueprint on offer': '目前沒有設計圖出售',
  'Not enough funds (needs #)': '資金不足（需要 #）', 'You do not own that blueprint': '尚未擁有該設計圖', 'The labs are busy with ~ Gen #': '研究所正在研發~第 # 代',
};
