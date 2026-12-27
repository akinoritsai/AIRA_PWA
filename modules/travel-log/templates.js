// modules/travel-log/templates.js - 範本靈感庫與情境裝備包（純靜態資料、零 Emoji）

function addDays(isoDate, offset) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d + offset);
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
} export const GEAR_PACKS = [{ id: 'hike-light', name: '低山輕裝', desc: '適合半日至單日步道健行與山頂小憩', icon: 'mountain', items: ['透氣排汗底層衣與輕量防風外套', '抓地力佳的健行鞋或越野跑鞋', '遮陽帽或保暖毛帽與薄手套', '保溫瓶（熱茶或黑咖啡）與常溫飲用水', '山頂主食（飯糰／地瓜）與輕量行動糧', '悠遊卡／交通卡、證件與少量零錢', '行動電源、短充電線與離線地圖', '濕紙巾、面紙與小型密封垃圾袋', '輕便急救包（OK繃、個人常備藥）'] }, { id: 'overnight', name: '過夜旅行', desc: '兩天一夜以上國內外住宿基本配備', icon: 'bed', items: ['身分證／護照、健保卡與信用卡', '換洗衣物、貼身衣物與睡衣', '個人盥洗用品、牙刷與基礎保養品', '多孔快充頭、手機充電線與行動電源', '常備藥品、隱形眼鏡或備用眼鏡', '輕便折疊購物袋與髒衣收納袋', '訂房確認紀錄與交通電子票券'] }, { id: 'rainy-backup', name: '雨天備案', desc: '山區陣雨或梅雨季出行的防潮防護', icon: 'umbrella', items: ['抗風折疊傘或輕便防雨外套', '背包防雨套或內層防水收納袋', '手機防水夾鏈袋', '備用乾爽襪子與上衣（夾鏈袋裝）', '吸水小毛巾', '防滑鞋款確認（避開濕滑岩壁路段）'] }]; export const TRIP_TEMPLATES = [{
    id: 'sarasa-hike', name: '日系低山散步（Sarasa 風）', tag: '單日 · 慢步', subtitle: '搭火車直達小站，輕步登頂野餐，下山逛老街吃碗熱湯。', daysCount: 1, icon: 'mountain', fixedDates: false, recommendedPack: 'hike-light', buildPlans: (startDate) => {
        const ts = Date.now(); return [{
            id: `plan_${startDate}_${ts}`, date: startDate, title: '日系低山散步提案', routeInfo: '往返約 2.5 小時 · 5 km · 輕裝慢行', notes: '保留餘裕的步調：上山聽風、山頂喝熱茶吃飯糰，下山不趕時間慢慢逛車站老街。', travelers: 1, checklist: null, stops: [{
                id: `st_${ts}_1`,
                time: '07:50',
                type: 'transport',
                title: '出發車站 → 目標小站',
                transport: '台鐵區間車',
                trainNo: '前晚確認確切班次',
                estimatedCost: '',
                actualCost: '',
                costCategory: '交通',
                note: '預留 10 分鐘進站買熱飲或確認月台',
                remindBefore: 15,
                done: false
            },
            {
                id: `st_${ts}_2`, time: '08:40', type: 'spot', title: '登山步道入口與林間緩坡', transport: '', trainNo: '', estimatedCost: '', actualCost: '', costCategory: '門票', note: '先調整呼吸節奏，沿途留意林相與光影', remindBefore: 0, done: false
            }, {
                id: `st_${ts}_3`,
                time: '10:00',
                type: 'spot',
                title: '山頂觀景平台小憩',
                transport: '',
                trainNo: '',
                estimatedCost: '',
                actualCost: '',
                costCategory: '其他',
                note: '享用自備飯糰與保溫瓶熱茶，靜看遠山與城市',
                remindBefore: 0,
                done: false
            },
            {
                id: `st_${ts}_4`, time: '11:45', type: 'food', title: '車站周邊老街午餐', transport: '', trainNo: '', estimatedCost: 200, actualCost: '', costCategory: '餐飲', note: '在地古早味小吃或暖胃湯麵', remindBefore: 0, done: false
            }, {
                id: `st_${ts}_5`,
                time: '13:00',
                type: 'transport',
                title: '返程車站 → 回家',
                transport: '台鐵區間車',
                trainNo: '下山前 15 分鐘確認北上／南下班次',
                estimatedCost: '',
                actualCost: '',
                costCategory: '交通',
                note: '',
                remindBefore: 15,
                done: false
            }
            ]
        }];
    }
},
{
    id: 'city-food-walk',
    name: '城市美食一日遊',
    tag: '單日 · 慢食',
    subtitle: '手沖咖啡開場、選物與展館漫遊、人氣午餐加上黃昏散步。',
    daysCount: 1,
    icon: 'utensils',
    fixedDates: false,
    recommendedPack: null,
    buildPlans: (startDate) => {
        const ts = Date.now();
        return [{
            id: `plan_${startDate}_${ts}`,
            date: startDate,
            title: '城市慢食與街區散步',
            routeInfo: '市區步行與大眾運輸 · 輕鬆無負擔',
            notes: '留白給巷弄裡偶然遇見的書店與咖啡香，不必塞滿行程。',
            travelers: 2,
            checklist: null,
            stops: [
                {
                    id: `st_${ts}_1`, time: '09:30', type: 'food', title: '老宅手沖咖啡館', transport: '', trainNo: '', estimatedCost: 360, actualCost: '', costCategory: '餐飲', note: '避開尖峰人潮，享受安靜的早晨咖啡與吐司', remindBefore: 0, done: false
                }, {
                    id: `st_${ts}_2`,
                    time: '11:00',
                    type: 'spot',
                    title: '美術館或文化園區看展',
                    transport: '',
                    trainNo: '',
                    estimatedCost: 300,
                    actualCost: '',
                    costCategory: '門票',
                    note: '先確認特展開放時間與休館日',
                    remindBefore: 0,
                    done: false
                },
                {
                    id: `st_${ts}_3`, time: '12:45', type: 'food', title: '預約制人氣餐廳午餐', transport: '', trainNo: '', estimatedCost: 900, actualCost: '', costCategory: '餐飲', note: '提前訂位，記下推薦招牌菜色', remindBefore: 15, done: false
                }, {
                    id: `st_${ts}_4`,
                    time: '14:30',
                    type: 'free',
                    title: '獨立書店、選物店與甜點外帶',
                    transport: '',
                    trainNo: '',
                    estimatedCost: 400,
                    actualCost: '',
                    costCategory: '其他',
                    note: '隨興走逛巷弄，挑選帶回家的點心',
                    remindBefore: 0,
                    done: false
                },
                {
                    id: `st_${ts}_5`, time: '17:00', type: 'spot', title: '河濱或高處黃昏散步', transport: '', trainNo: '', estimatedCost: '', actualCost: '', costCategory: '其他', note: '看日落色溫轉換，悠閒收尾返家', remindBefore: 0, done: false
                }]
        }];
    }
}, {
    id: 'spring-2027-7days', name: '2027 春節 7 日低山提案', tag: '7 日 · 經典路線', subtitle: '小年夜至初五，沿北部台鐵線串起 7 條親民低山、古道與老街補給。', daysCount: 7, icon: 'calendar', fixedDates: true, recommendedPack: 'hike-light', buildPlans: () => {
        const base = '2027-02-04'; const rawDays = [{ offset: 0, title: 'Day 1 小年夜｜汐止康誥坑溪賞櫻與白雲步道', routeInfo: '往返約 2.5 小時 · 4.5 km · 海拔 320m', notes: '離家最近的春節暖身路線，同時收集溪畔櫻花、茶園風光與遠眺 101 的開闊視野。', stops: [{ time: '07:45', type: 'transport', title: '汐止站 → 汐科站（北站）', transport: '台鐵區間車', trainNo: '往台北／樹林 約 10~15 分一班（車程 3 分或步行）', note: '持交通卡輕鬆進出站', remindBefore: 15 }, { time: '08:00', type: 'spot', title: '康誥坑溪賞櫻步道', note: '沿溪畔欣賞 2 月初綻放的河津櫻與山櫻花' }, { time: '08:40', type: 'spot', title: '白雲登山步道', note: '石階緩坡上行，沿途綠意盎然、林蔭舒適' }, { time: '09:40', type: 'spot', title: '南港茶葉製造示範場', note: '二樓木造觀景台遠眺台北 101 與汐止群山，享用飯糰與熱茶' }, { time: '11:30', type: 'food', title: '汐止老街／遠雄廣場', note: '吃古早味米粉湯或輕鬆午餐後返家' }, { time: '12:30', type: 'transport', title: '汐科站 → 汐止站返家', transport: '台鐵區間車', trainNo: '班次密集，隨到隨搭' }] }, { offset: 1, title: 'Day 2 除夕｜山佳進、百年大榕樹石灰坑山、鶯歌出', routeInfo: 'A進B出約 3 小時 · 7.6 km · 海拔 375m', notes: '經典 A 進 B 出路線！林間岔路較多，出發前請先存好離線軌跡。', stops: [{ time: '07:30', type: 'transport', title: '汐止站 → 山佳站', transport: '台鐵區間車', trainNo: '往中壢／新竹 07:30~08:00（車程約 45 分）', note: '前晚先確認確切車次', remindBefore: 20 }, { time: '08:25', type: 'spot', title: '山佳百年日式木造老車站', note: '欣賞保存完整的百年木造車站建築' }, { time: '08:40', type: 'spot', title: '山佳街登山口緩坡上行', note: '全程多數走在樹蔭稜線下' }, { time: '10:00', type: 'spot', title: '百年大榕樹觀景台・石灰坑山', note: '海拔 375m，俯瞰大漢溪與三峽平原，吃飯糰與熱茶' }, { time: '11:45', type: 'food', title: '鶯歌陶瓷老街', note: '吃阿婆壽司、採買年節點心' }, { time: '12:40', type: 'transport', title: '鶯歌站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車（車程約 50 分）', note: '返家準備除夕圍爐', remindBefore: 15 }] }, { offset: 2, title: 'Day 3 初一｜鶯歌車站 O 型走春（鶯歌石・碧龍宮・二坑隧道）', routeInfo: 'O型環走約 2.5 小時 · 4.7 km · 海拔 243m', notes: '大年初一走春首選！結合祈福、巨岩觀景、稜線健行與古隧道探索。', stops: [{ time: '08:00', type: 'transport', title: '汐止站 → 鶯歌站', transport: '台鐵區間車', trainNo: '往中壢／新竹（車程約 50 分）', remindBefore: 20 }, { time: '09:00', type: 'spot', title: '宏德宮登山口・鶯歌石觀景台', note: '近距離仰望傳說巨岩，俯瞰大漢溪鐵橋與火車奔馳' }, { time: '10:00', type: 'spot', title: '龜公山・碧龍宮走春祈福', note: '沿牛灶坑山稜線漫步，廟前平台吃飯糰小憩' }, { time: '11:00', type: 'spot', title: '孫龍步道・紅磚二坑隧道', note: '平緩寬敞步道，穿越古早紅磚隧道輕鬆下山' }, { time: '11:40', type: 'food', title: '鶯歌老街午餐', note: '排骨飯或傳統豆花' }, { time: '12:45', type: 'transport', title: '鶯歌站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車 約 12:45', remindBefore: 15 }] }, { offset: 3, title: 'Day 4 初二｜四腳亭環走（煤窯遺址・砲台・碇內尖稜線）', routeInfo: '環狀約 2.5 小時 · 4.5 km · 海拔 381m', notes: '春節人潮最少、氣氛靜謐的歷史低山！留意部分區間快不停四腳亭。', stops: [{ time: '07:50', type: 'transport', title: '汐止站 → 四腳亭站', transport: '台鐵區間車', trainNo: '停靠小站區間車（班距 30~40 分，車程 22 分）', note: '注意勿搭過站不停的區間快', remindBefore: 20 }, { time: '08:40', type: 'spot', title: '粗坑口煤窯遺址步道', note: '跨過基隆河畔經煤窯遺址起登' }, { time: '09:30', type: 'spot', title: '四腳亭砲台遺址', note: '探索長滿青苔的百年石砌拱門、彈藥庫與高砲台' }, { time: '10:00', type: 'spot', title: '碇內尖稜線高點展望', note: '海拔 381m，俯瞰基隆河大轉彎與瑞芳群山' }, { time: '11:40', type: 'food', title: '車站周邊小吃補給', note: '若初二公休可改享用自備行動糧' }, { time: '12:25', type: 'transport', title: '四腳亭站 → 汐止站', transport: '台鐵區間車', trainNo: '小站班距較長，下山前先看準班次', remindBefore: 15 }] }, { offset: 4, title: 'Day 5 初三｜松山進、虎山溪步道與虎山峰展望', routeInfo: '約 2~2.5 小時 · 4.0 km · 海拔 140m', notes: '搭火車僅 10 分鐘、海拔 140m，卻坐擁極佳的台北 101 正面全景展望。', stops: [{ time: '08:00', type: 'transport', title: '汐止站 → 松山站', transport: '台鐵區間車', trainNo: '往台北／樹林（車程約 10 分）', remindBefore: 15 }, { time: '08:25', type: 'spot', title: '松山慈惠堂旁登山口・虎山溪步道', note: '伴隨潺潺溪水、石拱橋與蕨類樹蔭緩步上行' }, { time: '09:45', type: 'spot', title: '虎山峰觀景台', note: '360 度近距離正面眺望台北 101，吃飯糰與熱咖啡' }, { time: '11:20', type: 'food', title: '永吉路商圈／松山車站美食街', note: '享用午餐' }, { time: '12:30', type: 'transport', title: '松山站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車班次密集', remindBefore: 15 }] }, { offset: 5, title: 'Day 6 初四｜三貂嶺瀑布群、柴寮古道越嶺至猴硐', routeInfo: '越嶺約 3~3.5 小時 · 8.5 km · 海拔 420m', notes: '若前日大雨瀑布岩壁易濕滑，改於合谷／枇杷洞瀑布折返；拉繩段建議戴薄手套。', stops: [{ time: '07:35', type: 'transport', title: '汐止站 → 三貂嶺站', transport: '台鐵區間車', trainNo: '往蘇澳／花蓮停三貂嶺（車程約 38 分）', note: '小站班距長，務必準時搭車', remindBefore: 20 }, { time: '08:30', type: 'spot', title: '三貂嶺站・碩仁國小舊址起登', note: '無公路抵達的秘境小站，沿鐵道旁小徑起登' }, { time: '09:15', type: 'spot', title: '三貂嶺瀑布群（合谷／摩天／枇杷洞）', note: '岩壁拉繩段放慢腳步防滑' }, { time: '10:30', type: 'spot', title: '越嶺鞍部・柴寮古道', note: '海拔約 420m，林間空地享用飯糰補充體力' }, { time: '11:50', type: 'spot', title: '猴硐運煤橋與煤礦園區', note: '循古道下抵猴硐，跨過歷史鐵橋慢遊' }, { time: '12:15', type: 'food', title: '猴硐車站前礦工麵店', note: '古早味麵店補充體力' }, { time: '13:05', type: 'transport', title: '猴硐站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車 約 13:05', remindBefore: 15 }] }, { offset: 6, title: 'Day 7 初五｜牡丹進、貂山古道草坡稜線、雙溪出', routeInfo: '約 2.5~3 小時 · 6.5 km · 海拔 480m', notes: '最具里山散步氛圍的收心壓軸！高點風大務必帶防風外套。', stops: [{ time: '07:35', type: 'transport', title: '汐止站 → 牡丹站', transport: '台鐵區間車', trainNo: '往蘇澳／花蓮停牡丹（車程約 45 分）', remindBefore: 20 }, { time: '08:35', type: 'spot', title: '牡丹溪谷鄉間小路', note: '出站沿溪谷漫步暖身，感受田園里山氛圍' }, { time: '09:30', type: 'spot', title: '貂山古道・無緣之墓遺址', note: '石階緩坡上行，途經日治礦務所遺址' }, { time: '10:20', type: 'spot', title: '古道最高點涼亭・草坡稜線', note: '海拔 480m，同時遠眺基隆山與太平洋，最後一次山頂野餐' }, { time: '12:15', type: 'food', title: '雙溪老街・海山餅店', note: '從牡丹搭 1 站至雙溪，品嚐在地小吃並買布丁蛋糕' }, { time: '13:30', type: 'transport', title: '雙溪站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車返家收心', remindBefore: 15 }] }]; return rawDays.map((day, dIdx) => {
            const date = addDays(base, day.offset); return {
                id: `plan_${date}`,
                date,
                title: day.title,
                routeInfo: day.routeInfo,
                notes: day.notes,
                travelers: 1,
                checklist: null,
                stops: day.stops.map((s, sIdx) => ({
                    id: `st_sp2027_${dIdx + 1}_${sIdx + 1}`,
                    time: s.time || '',
                    type: s.type || 'spot',
                    title: s.title || '',
                    transport: s.transport || '',
                    trainNo: s.trainNo || '',
                    estimatedCost: '',
                    actualCost: '',
                    costCategory: s.type === 'transport' ? '交通' : (s.type === 'food' ? '餐飲' : '其他'),
                    note: s.note || '',
                    remindBefore: Number(s.remindBefore || 0),
                    done: false
                }))
            };
        });
    }
}
];
