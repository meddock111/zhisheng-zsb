#!/usr/bin/env node
/**
 * 生成英语批量原创题 A 卷（english-26 … english-265）。
 *
 * 只写 data/seed/english-bulk-a.json 与 artifacts/english-bulk-a-report.json。
 * 不执行 scripts/build-qbank.mjs，不修改现有种子、正式题库、src、tests 或 docs。
 *
 * 题目文本均为本项目原创的自编短文与句子；阅读题逐题保存原文证据，
 * 生成时检查证据确实出现在对应 material 中。这里的机器校验只证明结构与
 * 数据一致性，不替代独立人工内容审核。
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUTPUT_PATH = resolve(ROOT, 'data', 'seed', 'english-bulk-a.json')
const REPORT_PATH = resolve(ROOT, 'artifacts', 'english-bulk-a-report.json')
const SCHEMA_PATH = resolve(ROOT, 'schemas', 'question.schema.json')
const BASELINE_PATH = resolve(ROOT, 'data', 'seed', 'english.json')
const CORE_KEYS = [
  'id', 'subject', 'chapter', 'knowledgePoint', 'type', 'difficulty', 'stem',
  'material', 'options', 'answer', 'answerAliases', 'explanationSteps',
  'commonMistakes', 'errorTags', 'correctionAdvice'
]

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex')

const readingPassages = [
  {
    topic: '社区图书馆延长开放时间通知',
    genre: '应用文',
    text: [
      `Hilltop Community Library will extend its opening hours from 1 March. From Monday to Thursday, the library will stay open until 8 p.m.; on Fridays and Saturdays it will close at 6 p.m. The library will remain closed on Sundays. The change follows a six-week trial in which more than 300 residents signed a request for evening access.`,
      `During the extended hours, the ground-floor reading room and the public computers will be available. The second-floor study rooms will close at 5 p.m. because staff will use that floor for evening workshops. Visitors who need a quiet place for group discussion should book Room 2 before 4 p.m. on the day of their visit.`,
      `The book-return box will remain open at all times. Library cards can still be renewed online, but lost-card replacement is available only from 10 a.m. to 4 p.m., Monday to Friday. The library asks visitors to enter through the main entrance after 5 p.m. because the side door will be locked for security.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What time does the library close on Thursdays after 1 March?`,
        correct: `At 8 p.m.`,
        wrong: [`At 5 p.m.`, `At 6 p.m.`, `It is closed all day.`],
        evidence: `From Monday to Thursday, the library will stay open until 8 p.m.`,
        explain: `通知明确说周一至周四开放到晚上八点，因此周四闭馆时间是晚上八点；下午五点是二楼自习室关门时间，下午六点是周五、周六的闭馆时间。`,
        mistake: `把周五、周六的下午六点套到周四，忽略“Monday to Thursday”与“until 8 p.m.”的对应。`
      },
      {
        role: 'main',
        stem: `What is the main purpose of the notice?`,
        correct: `To announce longer evening opening hours and explain how services will work.`,
        wrong: [
          `To advertise paid evening workshops run by library staff.`,
          `To explain why the library will close its ground-floor reading room.`,
          `To invite residents to sign a request for a six-week trial.`
        ],
        evidence: `Hilltop Community Library will extend its opening hours from 1 March.`,
        explain: `全文先宣布延长开放时间，再分部说明自习室、还书箱、借书证和入口的安排。试运行和签名是变化的背景，不是本次通知要招募签名或宣传收费课程。`,
        mistake: `把首段说明变化缘由的“six-week trial”误当成通知的主要目的。`
      },
      {
        role: 'inference',
        stem: `Why does the library ask visitors to use the main entrance after 5 p.m.?`,
        correct: `To keep evening entry under control while the side door is locked.`,
        wrong: [
          `To force visitors to borrow books before 5 p.m.`,
          `To allow staff to clean the main entrance after 5 p.m.`,
          `To make the book-return box easier to reach in the evening.`
        ],
        evidence: `The library asks visitors to enter through the main entrance after 5 p.m. because the side door will be locked for security.`,
        explain: `原文把“走正门”与“侧门因安全原因上锁”直接相连，可推知晚上要集中由正门进出；文中没有提到清洁、借书截止或还书箱位置的变化。`,
        mistake: `只看到 after 5 p.m. 就自行补出清洁或还书理由，没有抓住 for security 这一因果线索。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 1, the word “trial” is closest in meaning to ______.`,
        correct: `a test period`,
        wrong: [`a final decision`, `a public holiday`, `a price reduction`],
        evidence: `The change follows a six-week trial in which more than 300 residents signed a request for evening access.`,
        explain: `开放时间改变之前先进行了六周的 trial，可见它是试行、测试阶段，而不是最终决定、假期或降价。`,
        mistake: `把 trial 只记成“审判”，忽略它在这里指试行期的常见用法。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward the longer evening hours?`,
        correct: `Supportive`,
        wrong: [`Opposed`, `Doubtful`, `Uninterested`],
        evidence: `The change follows a six-week trial in which more than 300 residents signed a request for evening access.`,
        explain: `通知用积极的背景信息说明延长开放是回应三百多位居民的请求，并细致交代如何继续使用服务，语气是支持而非反对、怀疑或冷漠。`,
        mistake: `把通知中“side door will be locked”的安全要求误读为作者反对延长开放。`
      }
    ]
  },
  {
    topic: '校园花园志愿活动邮件',
    genre: '应用文',
    text: [
      `From: Green Roof Team`,
      `Subject: Saturday Garden Morning — 12 volunteers needed`,
      `Dear students,`,
      `Our campus garden needs twelve volunteers this Saturday, 18 April, from 9:30 a.m. to 12:30 p.m. We will clear the winter beds, plant herbs, and move two water tanks to the east wall. No gardening experience is necessary: team leaders will demonstrate each task at the start.`,
      `Please wear closed shoes and bring a reusable water bottle. We provide gloves, tools, and a simple lunch at noon. If rain is heavy at 8 a.m., the event will be moved to 25 April; a message will be sent to everyone who has registered.`,
      `Registration closes at 6 p.m. on Thursday. Use the link in this email to choose either “planting” or “lifting and carrying”. We especially need people for the lifting team. If you have a back or knee injury, choose the planting team or wait for a later event.`,
      `The garden is behind the science building. Enter by the gate beside the bicycle parking area. Please do not arrive before 9:15, as the gate stays locked until then.`,
      `Thank you,`,
      `Green Roof Team`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What will happen if heavy rain falls at 8 a.m. on 18 April?`,
        correct: `The event will be moved to 25 April and registered volunteers will be told.`,
        wrong: [
          `The event will begin at 8 a.m. and finish at noon.`,
          `The event will continue indoors at the science building.`,
          `The event will be cancelled and registration will reopen on 25 April.`
        ],
        evidence: `If rain is heavy at 8 a.m., the event will be moved to 25 April; a message will be sent to everyone who has registered.`,
        explain: `邮件给出明确条件与结果：早上八点雨大就改到4月25日，并通知已登记的人；没有提室内替代，也不是直接取消。`,
        mistake: `把“moved to 25 April”误看成“取消后在25日重新报名”，或自行添加“室内举行”。`
      },
      {
        role: 'main',
        stem: `Why did the Green Roof Team send this email?`,
        correct: `To recruit volunteers for a campus garden morning and explain the arrangements.`,
        wrong: [
          `To report how much food the garden produced last winter.`,
          `To ask students to donate gardening tools and water tanks.`,
          `To announce a new course on planting herbs and repairing tools.`
        ],
        evidence: `Our campus garden needs twelve volunteers this Saturday, 18 April, from 9:30 a.m. to 12:30 p.m.`,
        explain: `开头直接提出需要十二名志愿者，随后说明任务、装备、降雨安排、报名和入口，目的是招募并交代安排；工具和午餐由团队提供，并非募捐或招生。`,
        mistake: `把“we provide gloves, tools”误当作呼吁学生捐赠工具。`
      },
      {
        role: 'inference',
        stem: `Why should a volunteer not arrive before 9:15 a.m.?`,
        correct: `The entrance gate is not open yet.`,
        wrong: [
          `The team leaders will still be having lunch.`,
          `The garden is too wet to enter before 9:15.`,
          `Late registrations are accepted until 9:15 on Saturday.`
        ],
        evidence: `Please do not arrive before 9:15, as the gate stays locked until then.`,
        explain: `原文用 as 说明原因：大门直到9:15都锁着。午餐在中午、雨天改期与入口开门时间无关，提前到达的理由只能是门未开。`,
        mistake: `忽略 as 引出的原因，把“9:15”与报名截止或活动开始时间混淆。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 4, the word “beds” refers to ______.`,
        correct: `areas of soil where plants grow`,
        wrong: [`pieces of garden furniture`, `containers for drinking water`, `paths between the garden walls`],
        evidence: `We will clear the winter beds, plant herbs, and move two water tanks to the east wall.`,
        explain: `beds 与 plant herbs 并列，是花园里种植植物的土床，不是床铺、家具、装水容器或通道。`,
        mistake: `只按 bed 的“床”义理解，没有利用 plant herbs 提供的园艺语境。`
      }
    ]
  },
  {
    topic: '河岸历史步行导览手册',
    genre: '应用文',
    text: [
      `River Bend Heritage Walk`,
      `Join our volunteer guides for a 90-minute walk along the old harbour. The route is flat and about 2.5 kilometres long. We stop at seven sites, but we do not enter buildings. The walk ends at the Mill Lane ferry stop, a ten-minute bus ride from the city centre.`,
      `Tours run at 10 a.m. and 2 p.m. every Wednesday and Saturday from May to September. Tickets cost £6 for adults and £3 for children aged 8–16. Children under 8 join free but must stay with an adult. Well-behaved dogs on short leads are welcome.`,
      `The morning tour includes a short visit to the fish market, which closes at noon. The afternoon tour follows the same route but skips the market, so it is quieter and usually smaller. Both tours include a five-minute break beside the old lighthouse.`,
      `Wear shoes suitable for uneven stone paths. There are no toilets on the route, and the only café is 20 minutes from the start. In wet weather, guides may shorten the walk; the ticket price does not change. Book online to guarantee a place, or pay the guide if tickets remain. Groups of eight or more should call the office first.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `Which tour includes a stop at the fish market?`,
        correct: `Only the 10 a.m. tour.`,
        wrong: [`Only the 2 p.m. tour.`, `Both the 10 a.m. and 2 p.m. tours.`, `Neither tour; the market is closed to walkers.`],
        evidence: `The morning tour includes a short visit to the fish market, which closes at noon. The afternoon tour follows the same route but skips the market`,
        explain: `上午团（10 a.m.）会短访鱼市场，下午团虽走同一路线却 skips the market；手册不是说市场谢绝步行者。`,
        mistake: `看到“same route”就认定两团停留点完全相同，忽略 but skips the market。`
      },
      {
        role: 'main',
        stem: `What is the main purpose of this leaflet?`,
        correct: `To give visitors practical information about a guided harbour walk.`,
        wrong: [
          `To persuade tourists to move to the Mill Lane area.`,
          `To explain the history of the fish market and old lighthouse.`,
          `To advertise a 90-minute bus tour from the city centre.`
        ],
        evidence: `Join our volunteer guides for a 90-minute walk along the old harbour.`,
        explain: `本文介绍步行团的路线、时间、票价、团体差异和参观注意事项，是导览宣传与实用说明；它没有展开市场或灯塔的历史，也不是巴士游广告。`,
        mistake: `把“ten-minute bus ride”这一返程交通信息误当作全文在宣传巴士游。`
      },
      {
        role: 'inference',
        stem: `Why is the afternoon tour likely to be quieter than the morning tour?`,
        correct: `It leaves out the busy fish-market stop.`,
        wrong: [
          `It walks a much longer route away from the harbour.`,
          `It is limited to groups of fewer than eight people.`,
          `It takes place only when the weather is dry.`
        ],
        evidence: `The afternoon tour follows the same route but skips the market, so it is quieter and usually smaller.`,
        explain: `原文在原因句中给出 skips the market，并紧接着说 so it is quieter；路线相同且没有取消上午团在任何天气下举行。人数“usually smaller”是结果，不是限制少于八人的规定。`,
        mistake: `把“usually smaller”误读成“不超过八人”的硬性规则，或以为下午团路线不同。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 4, the word “remain” is closest in meaning to ______.`,
        correct: `are still available`,
        wrong: [`stay open later`, `become cheaper`, `have been forgotten`],
        evidence: `Book online to guarantee a place, or pay the guide if tickets remain.`,
        explain: `if tickets remain 指如果有余票，即票仍然可买到；这里不是“继续开放”“变便宜”或“被遗忘”。`,
        mistake: `把 remain 机械译成“留下”，没有结合 tickets 和 pay the guide if 的条件语境。`
      },
      {
        role: 'attitude',
        stem: `What is the leaflet writer’s tone toward first-time visitors?`,
        correct: `Helpful and practical`,
        wrong: [`Worried and discouraging`, `Formal but indifferent`, `Playful and careless`],
        evidence: `Wear shoes suitable for uneven stone paths. There are no toilets on the route, and the only café is 20 minutes from the start.`,
        explain: `手册逐条提醒鞋子、厕所、咖啡馆、雨天和购票方式，是在帮初次参加者作准备，既不是劝退，也不是漠不关心或开玩笑。`,
        mistake: `看到“uneven stone paths”和“no toilets”就认为作者劝人别来，忽略这些是实用提醒。`
      }
    ]
  },
  {
    topic: '校园失物招领处临时搬迁告示',
    genre: '应用文',
    text: [
      `Lost and Found Office — Temporary Change of Location`,
      `The Student Services Lost and Found Office will move from the ground floor of the library to Room 104 in the East Teaching Building while the library entrance is repaired. The temporary office opens on 6 May and will operate Monday to Friday, 9–11:30 a.m. and 1–4 p.m. It will not open on weekends or public holidays.`,
      `Students looking for small items such as keys, glasses, or bank cards should visit the office in person. A student card is required before an item can be released. For large items such as bags, coats, or sports equipment, please call the office first so that staff can check the storage room. Do not leave items outside the office; anything left in the corridor will be sent to security.`,
      `Items are kept for 30 days. After that, unclaimed clothing is donated to a local charity, while other unclaimed items are passed to security. The old office in the library is now closed. Online notices remain the fastest way to check whether an item has been handed in.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What must a student show before collecting a lost item?`,
        correct: `A student card.`,
        wrong: [`A receipt for the item.`, `A letter from a teacher.`, `A note left at the old library office.`],
        evidence: `A student card is required before an item can be released.`,
        explain: `原文直接规定领取前须出示学生证，没有要求购物收据、教师证明或旧办公室的纸条。`,
        mistake: `把“release an item”误解成“把东西交到办公室”，于是以为需要收据或证明。`
      },
      {
        role: 'main',
        stem: `Why has the Lost and Found Office issued this notice?`,
        correct: `To announce the office’s temporary move and explain how to collect items there.`,
        wrong: [
          `To ask students to donate unclaimed clothing to a charity.`,
          `To explain how the library entrance will be repaired.`,
          `To advertise a new security office in the East Teaching Building.`
        ],
        evidence: `The Student Services Lost and Found Office will move from the ground floor of the library to Room 104 in the East Teaching Building while the library entrance is repaired.`,
        explain: `第一段宣布临时搬迁、地址与办公时间，后文说明领取步骤和保管期限；慈善捐赠只是逾期物品的处置方式，不是征捐广告，也未介绍维修工程本身。`,
        mistake: `把逾期衣物捐给慈善机构误当作通知的主要目的，忽略开头的搬迁地点与时间。`
      },
      {
        role: 'inference',
        stem: `Why should students call first about a large item?`,
        correct: `Staff need time to check a separate storage area for it.`,
        wrong: [
          `Large items can only be returned on public holidays.`,
          `The office does not keep bags, coats, or sports equipment.`,
          `Students must pay a storage fee before the item is released.`
        ],
        evidence: `For large items such as bags, coats, or sports equipment, please call the office first so that staff can check the storage room.`,
        explain: `原文说明打电话是为了让工作人员先查看储藏室，可推知大件并不放在随手可取的前台位置；文中没有收费、禁存或只在节假日归还的规定。`,
        mistake: `把“call the office first”理解成必须先预约领取时间，忽略后面“so that staff can check the storage room”。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 2, the word “released” is closest in meaning to ______.`,
        correct: `given back to the owner`,
        wrong: [`thrown away as rubbish`, `moved to another building`, `listed on the internet`],
        evidence: `A student card is required before an item can be released.`,
        explain: `在失物招领处，物品被 released 指核验后发还失主；不是扔掉、搬走或上网登记。`,
        mistake: `只想到 release 的“释放、发布”义，没有结合失物招领和领取前查学生证的语境。`
      }
    ]
  },
  {
    topic: '陶艺体验课预约确认邮件',
    genre: '应用文',
    text: [
      `Subject: Your Pottery Evening — Friday 9 October`,
      `Dear Ms Patel,`,
      `Thank you for booking the beginner pottery evening at Clay Room Studio. The class runs from 6:30 to 9 p.m. on Friday 9 October. Please arrive by 6:15 so that you have time to put on an apron and choose a seat. The studio is on the second floor of 14 Bridge Street; the lift is at the back of the building.`,
      `You do not need to bring materials. Clay, tools, and one finished cup are included in the £38 fee. We will fire your cup and keep it for collection for three weeks. If you cannot collect it, we can post it to you for an extra £6. Please tell a staff member before you leave if you want this option.`,
      `The class uses water and clay, so wear comfortable clothes that you do not mind getting dirty. Long hair must be tied back. If you need to cancel, please contact us at least 48 hours before the class for a full refund. Later cancellations cannot be refunded, but you may send another person in your place if you tell us their name.`,
      `We look forward to seeing you.`,
      `Clay Room Studio`
    ],
    questions: [
      {
        role: 'detail',
        stem: `By what time is Ms Patel asked to arrive at the studio?`,
        correct: `6:15 p.m.`,
        wrong: [`6:30 p.m.`, `9 p.m.`, `6:15 a.m.`],
        evidence: `Please arrive by 6:15 so that you have time to put on an apron and choose a seat.`,
        explain: `邮件说请最迟6:15到，以便穿围裙、选座位；6:30是课程开始时间，晚上9点是结束时间，不是早晨6:15。`,
        mistake: `把课程开始时间6:30当成到达时间，或漏掉 by 的“最迟”含义。`
      },
      {
        role: 'main',
        stem: `Why was this email sent to Ms Patel?`,
        correct: `To confirm her pottery booking and give her practical information for the evening.`,
        wrong: [
          `To invite her to teach a beginner pottery class at the studio.`,
          `To ask her to collect a cup that has already been fired.`,
          `To cancel her booking because the class is full.`
        ],
        evidence: `Thank you for booking the beginner pottery evening at Clay Room Studio. The class runs from 6:30 to 9 p.m. on Friday 9 October.`,
        explain: `开场感谢她预约，随后交代到达、地点、材料费、烧制和取消规则，是确认函兼课前提示；她只是学员，不是老师，也没有被取消预约。`,
        mistake: `把关于烧制杯子的后续说明误当成让她现在去取杯子。`
      },
      {
        role: 'inference',
        stem: `Why does the studio ask Ms Patel to speak to staff before leaving if she wants her cup posted?`,
        correct: `So she can arrange the optional delivery service on the spot.`,
        wrong: [
          `So she can choose a different cup before it is fired.`,
          `So she can cancel the class without paying the full fee.`,
          `So staff can return her £38 fee in person.`
        ],
        evidence: `If you cannot collect it, we can post it to you for an extra £6. Please tell a staff member before you leave if you want this option.`,
        explain: `前一句给出额外6英镑的邮寄选项，后一句要求在离开前告知工作人员，可见是当场安排邮寄，不是换杯、退费或取消课程。`,
        mistake: `忽略 this option 指代上一句的邮寄服务，把告知员工误当成退费手续。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 4, the phrase “in your place” is closest in meaning to ______.`,
        correct: `instead of you`,
        wrong: [`at your home`, `on your behalf, as your teacher`, `in your favourite seat`],
        evidence: `Later cancellations cannot be refunded, but you may send another person in your place if you tell us their name.`,
        explain: `迟到取消不能退款，但可以告知姓名后让别人代替她来上课；in your place 在这里是“代替你”，不是到你家或替你授课。`,
        mistake: `把 place 误解为“座位”或“住所”，没有结合 send another person 和告知姓名的语境。`
      },
      {
        role: 'attitude',
        stem: `What is the tone of the email?`,
        correct: `Welcome and practical`,
        wrong: [`Annoyed and strict`, `Excited but vague`, `Cold and uninterested`],
        evidence: `We look forward to seeing you.`,
        explain: `邮件以感谢预约开头、以期待见面收尾，并把到达、材料、费用、穿着和取消方法交代清楚，整体既友好又务实，并非冷淡或责备。`,
        mistake: `因为出现 must be tied back 和 cannot be refunded 等规则，就误以为全信语气是在训斥顾客。`
      }
    ]
  },
  {
    topic: '社区游泳馆暑期会员规则',
    genre: '应用文',
    text: [
      `Northside Leisure Centre — Summer Membership Rules`,
      `Summer members may use the main pool, the teaching pool, and the gym. The outdoor pool opens only when an air temperature of at least 22°C is recorded at 8 a.m. This decision is made daily and cannot be changed by reception staff.`,
      `Members must show their card at the gate. A card may be used by one person only and cannot be lent to a friend. Lost cards should be reported immediately. A replacement costs £4, and the old card will be stopped.`,
      `Children under 12 must be with an adult in the water. One adult may supervise up to two children. Children aged 12–15 may swim alone with written permission from a parent, but they must leave the gym and pool areas by 6 p.m.`,
      `Locker keys are available at reception for a £1 coin, which is returned when the key is brought back. Please do not bring glass bottles or food onto the poolside. Water in a closed plastic bottle is allowed. Swimming caps are required in the main pool but not in the teaching pool.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `When can members use the outdoor pool?`,
        correct: `Only when the 8 a.m. temperature is at least 22°C.`,
        wrong: [
          `Whenever reception staff decide that the weather is pleasant.`,
          `Only when the indoor teaching pool is closed.`,
          `Every day in summer after the gym closes.`
        ],
        evidence: `The outdoor pool opens only when an air temperature of at least 22°C is recorded at 8 a.m.`,
        explain: `原文给出明确温度门槛和时间点（早上八点至少22°C），并说前台不能改决定；没提教学池关闭或健身房闭馆。`,
        mistake: `只记得“夏天开放”，漏掉“早上八点测得的温度至少22°C”的条件。`
      },
      {
        role: 'main',
        stem: `What is the main purpose of this document?`,
        correct: `To state the conditions and rules for using the centre as a summer member.`,
        wrong: [
          `To advertise a new outdoor swimming pool for the following summer.`,
          `To explain how to become a swimming teacher at the centre.`,
          `To report how many children used the centre last summer.`
        ],
        evidence: `Summer members may use the main pool, the teaching pool, and the gym.`,
        explain: `全文列举夏季会员可用的设施以及户外池开放条件、证件、儿童、储物柜和泳池用品规则，是使用须知；没有招聘教师或统计过去使用人数。`,
        mistake: `看到 outdoor pool 就当成新设施广告，忽略全文是面向现有会员的规定。`
      },
      {
        role: 'inference',
        stem: `Which visitor is allowed to swim at 5 p.m.?`,
        correct: `A 13-year-old with written parental permission, without an adult.`,
        wrong: [
          `A 9-year-old alone with a student card.`,
          `A 14-year-old whose parent is waiting outside the building.`,
          `A 13-year-old with a friend’s handwritten note.`
        ],
        evidence: `Children aged 12–15 may swim alone with written permission from a parent, but they must leave the gym and pool areas by 6 p.m.`,
        explain: `12–15岁凭家长书面许可可独自游泳，须在下午6点前离开，所以13岁有家长书面许可者在下午5点可以游。9岁必须有成人在水中，朋友写的纸条不等于家长许可；在楼外等待的家长也不符合“with an adult in the water”的要求。`,
        mistake: `忽略“written permission from a parent”和“in the water”，把“有家长在附近”当作满足陪护条件。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 3, the word “supervise” is closest in meaning to ______.`,
        correct: `watch over`,
        wrong: [`pay for`, `teach to swim`, `carry out of the water`],
        evidence: `One adult may supervise up to two children.`,
        explain: `一个成人最多 supervise 两个孩子，指在水中看护、监管，而不是替孩子付费、教游泳或把孩子抱上岸。`,
        mistake: `把 supervise 误记成“照顾起居”，忽略这是泳池安全规则。`
      }
    ]
  },
  {
    topic: '地方博物馆摄影展参观指南',
    genre: '应用文',
    text: [
      `Light and Storm: Photographs of the North Coast`,
      `Gallery 3, 14 June – 3 September`,
      `This exhibition brings together 60 photographs taken along the north coast between 1950 and 1990. Some show fishing families at work; others record storms, empty beaches, and the building of the coastal road. The photographs are arranged in four rooms, following the coast from south to north. A free large-print guide is available at the entrance.`,
      `Visitors may take photographs without flash. Tripods and selfie sticks are not allowed inside Gallery 3. Sketching with a pencil is welcome, but pens must not be used near the photographs. Seating is limited to three benches in the final room; visitors who need a chair may borrow a folding stool from the desk.`,
      `The gallery is open Tuesday to Sunday, 10 a.m.–5 p.m. Last entry is at 4:30. On the first Thursday of each month, the exhibition stays open until 8 p.m. and entry is free after 5 p.m. The café next to the gallery serves drinks until 4:15; it closes earlier than the exhibition.`,
      `A 45-minute talk by the exhibition curator takes place at 2 p.m. every Saturday. Booking is not required, but space is limited to 30 people, so collect a free ticket at the desk from noon.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What are visitors allowed to do in Gallery 3?`,
        correct: `Take photographs without using a flash.`,
        wrong: [`Use a selfie stick.`, `Sketch with a pen near the photographs.`, `Bring a folding stool from home.`],
        evidence: `Visitors may take photographs without flash. Tripods and selfie sticks are not allowed inside Gallery 3.`,
        explain: `参观者可以不用闪光灯拍照，禁止三脚架和自拍杆，照片附近不能用钢笔，折叠凳是从服务台借的而不是自带的。`,
        mistake: `把“may take photographs”看成无条件允许，忽略后面 without flash 的限制。`
      },
      {
        role: 'main',
        stem: `What is the guide mainly intended to do?`,
        correct: `Introduce the exhibition and provide the information visitors need for their visit.`,
        wrong: [
          `Explain the complete history of the north-coast fishing industry.`,
          `Persuade visitors to buy large-print books about photography.`,
          `List the names of every photographer whose work is displayed.`
        ],
        evidence: `This exhibition brings together 60 photographs taken along the north coast between 1950 and 1990.`,
        explain: `开头概述展览主题、时间和内容，后面说明参观规定、开放时间与周末讲解，目的是介绍展览并服务到访；文中没有列摄影师姓名，也没有推销书籍。`,
        mistake: `把展览简介误读成一篇完整的渔业史或摄影史论文。`
      },
      {
        role: 'inference',
        stem: `Why does the guide mention the café’s closing time?`,
        correct: `To warn visitors that the café is not available for the whole visiting period.`,
        wrong: [
          `To prove that visitors are not allowed to bring their own drinks.`,
          `To explain why the exhibition closes early on Thursdays.`,
          `To advertise the café as part of the photography exhibition.`
        ],
        evidence: `The café next to the gallery serves drinks until 4:15; it closes earlier than the exhibition.`,
        explain: `文字特意说咖啡馆4:15结束、比展览更早关门，是提醒晚到者不要以为闭馆前一直能买饮料；没有禁带饮品或延长周四开放的意思。`,
        mistake: `看到 closing time 就以为是闭馆时间，忽略 it closes earlier than the exhibition 是在比较。`
      },
      {
        role: 'vocab',
        stem: `In the last paragraph, the word “curator” refers to ______.`,
        correct: `the person who organises and looks after the exhibition`,
        wrong: [`a visitor who buys the most tickets`, `a guard at the gallery entrance`, `a photographer selling prints`],
        evidence: `A 45-minute talk by the exhibition curator takes place at 2 p.m. every Saturday.`,
        explain: `由 exhibition curator 作一场45分钟的展览讲解，可判断 curator 是负责策划、管理展览的人；不是观众、门卫或卖照片的摄影师。`,
        mistake: `只把 curator 和“管理”泛泛联系起来，误选画廊保安等一般工作人员。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward visitors who need extra support?`,
        correct: `Considerate and accommodating`,
        wrong: [`Indifferent to their needs`, `Doubtful about their interest`, `Strict about limiting their access`],
        evidence: `A free large-print guide is available at the entrance.`,
        explain: `入口提供免费大字版指南，还说明可借折叠凳，体现照顾不同参观需求；并非冷漠、怀疑或限制他们。`,
        mistake: `忽略“free large-print guide”和“borrow a folding stool”等服务细节，把中性说明误判成漠不关心。`
      }
    ]
  },
  {
    topic: '大学生睡眠与学习调查邀请邮件',
    genre: '应用文',
    text: [
      `Subject: Invitation to a Sleep and Study Survey`,
      `Dear students,`,
      `We are researchers from the Department of Psychology. We are studying how sleep affects students’ ability to concentrate during the examination period. You are invited to complete a short online survey that takes about 12 minutes.`,
      `The survey asks about your usual bedtime, sleep quality, and study habits. It does not ask for your name or student number, and answers cannot be linked to you. You may skip any question. The results will be used only for a summary report; no individual answers will be shared with teachers or the university.`,
      `The survey closes on 30 November. To take part, follow the link below and confirm that you are at least 18. Participation is voluntary, and you may stop at any time. If you have questions, contact Dr Maya Chen before 25 November.`,
      `We are also looking for eight students for a follow-up interview. If you are interested, enter your email address at the end of the survey. This is separate from your survey answers.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `How long does the online survey take?`,
        correct: `About 12 minutes.`,
        wrong: [`About 8 minutes.`, `About 25 minutes.`, `About 30 minutes.`],
        evidence: `You are invited to complete a short online survey that takes about 12 minutes.`,
        explain: `邮件明确说问卷约需12分钟；8是后续访谈招募人数，25日和30日都是11月的日期，不是时长。`,
        mistake: `把日期或招募人数当成做题时间，没有定位 takes about 12 minutes。`
      },
      {
        role: 'main',
        stem: `What is the main purpose of the email?`,
        correct: `To invite students to join an anonymous sleep survey and explain how it is run.`,
        wrong: [
          `To warn students that their individual sleep answers will be sent to teachers.`,
          `To announce that the psychology department has cancelled its examination-period study.`,
          `To ask all students to attend an eight-person interview about study habits.`
        ],
        evidence: `You are invited to complete a short online survey that takes about 12 minutes.`,
        explain: `邮件是参与邀请，交代研究目的、匿名性、退出权、截止日期和后续访谈；明确说个体答案不会给教师或学校，访谈也只招募八人。`,
        mistake: `把“looking for eight students”误读为所有学生都必须参加访谈。`
      },
      {
        role: 'inference',
        stem: `Why does the team ask interested students to enter an email address separately at the end?`,
        correct: `So they can contact interview volunteers without linking the address to survey answers.`,
        wrong: [
          `So they can send every participant’s individual answers to the university.`,
          `So they can force students to complete the survey before leaving.`,
          `So they can replace the anonymous survey with a public list of names.`
        ],
        evidence: `If you are interested, enter your email address at the end of the survey. This is separate from your survey answers.`,
        explain: `前文保证问卷不记名、无法与学生本人关联，末尾又说邮箱与答案分开，因此可推知邮箱只用于联系访谈志愿者，避免破坏匿名性；其余说法与原文相反。`,
        mistake: `看到“email address at the end”就以为整份问卷不再匿名，忽略 This is separate from your survey answers。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 4, the word “voluntary” is closest in meaning to ______.`,
        correct: `a matter of personal choice`,
        wrong: [`required for a course grade`, `paid at a fixed rate`, `secret from the researchers`],
        evidence: `Participation is voluntary, and you may stop at any time.`,
        explain: `后文 and you may stop at any time 印证 voluntary 是自愿参与，不是必修、有偿或对研究者保密。`,
        mistake: `把 voluntary 与“志愿者固定安排”混为一谈，未利用后半句推断。`
      }
    ]
  },
  {
    topic: '旧书交换日活动公告',
    genre: '应用文',
    text: [
      `Leaf-to-Leaf: Autumn Book Exchange`,
      `Bring up to five books in good condition and take home the same number. Fiction, poetry, history, and children’s books are welcome. Textbooks older than ten years, magazines, and damaged books will not be accepted. All books must be brought to the hall before 10:30 a.m., as volunteers need time to sort them.`,
      `The exchange desk opens at 11 a.m. and closes at 3 p.m. You do not have to stay; your books will be held until 2:30 if you arrive, leave your books, and collect a ticket. Uncollected books become the property of the school library at 3 p.m.`,
      `This year we are also running a “first page” table. At 1 p.m., volunteers will read the first page of selected books aloud. Listeners may then choose one of those books before they are placed on the main tables. No extra ticket is needed.`,
      `Tea and cake will be sold by the student cooking club. Money raised will buy new books for the children’s hospital. Please bring a reusable bag, and do not park bicycles in the hall entrance.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What happens to books that are not collected by 3 p.m.?`,
        correct: `They become the property of the school library.`,
        wrong: [
          `They are sold to buy tea and cake.`,
          `They are returned to the people who donated them.`,
          `They are kept for another exchange the following week.`
        ],
        evidence: `Uncollected books become the property of the school library at 3 p.m.`,
        explain: `公告直接说三点后无人领取的书归学校图书馆所有；茶点收入用于给儿童医院买新书，不是买茶点，也没有退还或留到下周的规定。`,
        mistake: `把“held until 2:30”与“become the property ... at 3 p.m.”混在一起，以为三点后仍会一直保管。`
      },
      {
        role: 'main',
        stem: `What is the main purpose of the announcement?`,
        correct: `To explain how the autumn book exchange works and what participants should know.`,
        wrong: [
          `To collect money for a new school library building.`,
          `To advertise a reading competition with prizes from a cooking club.`,
          `To ask people to donate only textbooks older than ten years.`
        ],
        evidence: `Bring up to five books in good condition and take home the same number.`,
        explain: `公告说明交换数量、书籍类别、交书时间、领取规则、朗读桌和茶点，目的是让参与者了解活动；旧教材反而不收，筹款是给儿童医院买书。`,
        mistake: `看到“school library”与“cha”就以为在为图书馆建房筹款，忽略活动核心是换书。`
      },
      {
        role: 'inference',
        stem: `Why must all books be brought to the hall before 10:30 a.m.?`,
        correct: `The volunteers need time to organise the books before the desk opens.`,
        wrong: [
          `The hall doors are locked after 10:30 a.m.`,
          `The cooking club stops selling tea at 10:30 a.m.`,
          `Only books brought early can be read aloud at 1 p.m.`
        ],
        evidence: `All books must be brought to the hall before 10:30 a.m., as volunteers need time to sort them.`,
        explain: `as 引出原因：志愿者需要时间分类整理，而交换台11点才开放；文中没有说10:30后锁门或茶点截止。`,
        mistake: `把交书截止时间10:30误当作大厅锁门时间或朗读桌报名截止时间。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 2, the word “held” is closest in meaning to ______.`,
        correct: `kept for you until you return`,
        wrong: [`sold at a higher price`, `washed and repaired`, `counted as library property`],
        evidence: `You do not have to stay; your books will be held until 2:30 if you arrive, leave your books, and collect a ticket.`,
        explain: `你可以离开，工作人员会把书留到2:30，凭票回来领取；“held”在这里是替你保管，不是出售、修补或立刻变成图书馆财产。`,
        mistake: `看到后面的 school library 就提前把 held 理解成“归图书馆所有”，忽略凭票领取的语境。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward the book exchange?`,
        correct: `Enthusiastic and well organised`,
        wrong: [`Reluctant and confused`, `Amused but uninterested`, `Critical of everyone who brings books`],
        evidence: `This year we are also running a “first page” table.`,
        explain: `公告用“welcome”欢迎多种书籍，又主动介绍新的朗读桌和茶点，并清楚安排规则，可看出作者热情且有条理；不是勉强、困惑或批评。`,
        mistake: `把“rules for damaged books”这类必要限制当成作者对参与者的敌意。`
      }
    ]
  },
  {
    topic: '共享单车服务调整通知',
    genre: '应用文',
    text: [
      `CityCycle Service Update — 2 June`,
      `From Monday 9 June, CityCycle bicycles will no longer be available at the railway station east exit. The station landlord is repairing that entrance, and the cycle stands must be removed until work ends in late August. The nearest alternative stands are at the south exit (a three-minute walk) and outside the central library (eight minutes).`,
      `Monthly pass holders will automatically receive a seven-day extension to their current pass. No action is needed. Rides that begin at the east exit during the closure will not be charged. If you have already paid for a ride from that stand, the amount will appear as a credit on your account.`,
      `We are adding 20 bicycles to the south exit to replace the lost capacity. Staff will also be available there from 7:30 to 9:30 a.m. on weekdays during the first two weeks. The east exit stand will be fenced off. Please do not leave bicycles against the fence, as they may be removed by station staff.`,
      `For help, use the in-app chat or call 0800 555 0142. Our phone line is open daily, 8 a.m.–6 p.m.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `Why will the east-exit cycle stands be removed?`,
        correct: `The station landlord is carrying out repairs at that entrance.`,
        wrong: [
          `Too many bicycles have been left against the fence.`,
          `The south exit is going to be closed for three minutes each day.`,
          `CityCycle is replacing its monthly passes with a new app.`
        ],
        evidence: `The station landlord is repairing that entrance, and the cycle stands must be removed until work ends in late August.`,
        explain: `原文说明拆除原因是车站业主维修该入口，工程到八月下旬；靠围栏停车和南出口只是后续提醒或替代点，不是拆除原因。`,
        mistake: `把后文“不要靠围栏停车”误当成单车停放点被拆除的原因。`
      },
      {
        role: 'main',
        stem: `What is the notice mainly about?`,
        correct: `A temporary east-exit closure, with alternative stands and account adjustments.`,
        wrong: [
          `A plan to stop selling monthly passes from 9 June.`,
          `A new railway station entrance opening in late August.`,
          `A price increase for rides beginning at the central library.`
        ],
        evidence: `From Monday 9 June, CityCycle bicycles will no longer be available at the railway station east exit.`,
        explain: `通知开头讲东出口暂停服务，接着给替代停车点、月卡自动延期、未收费处理和新增车辆安排；月卡没有停售，也没说新入口开放或图书馆涨价。`,
        mistake: `把“seven-day extension”误读为停止月卡服务，忽略了 No action is needed。`
      },
      {
        role: 'inference',
        stem: `What do monthly pass holders need to do to get the seven-day extension?`,
        correct: `Nothing; the extension is applied automatically.`,
        wrong: [
          `Call the phone line before 9 June to request it.`,
          `Return their pass to the south exit within two weeks.`,
          `Pay an extra fee through the in-app chat.`
        ],
        evidence: `Monthly pass holders will automatically receive a seven-day extension to their current pass. No action is needed.`,
        explain: `原文连续说 automatically receive 和 No action is needed，明确持卡人不用申请、交费或到场操作；电话只是有疑问时的帮助渠道。`,
        mistake: `看到电话和聊天方式就以为领取延期必须先联系客服，忽略 No action is needed。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 3, the word “capacity” refers to ______.`,
        correct: `the number of bicycles available for use there`,
        wrong: [`the speed at which the bicycles travel`, `the number of staff working at the station`, `the amount of electricity stored in each bicycle`],
        evidence: `We are adding 20 bicycles to the south exit to replace the lost capacity.`,
        explain: `东出口停用后损失的是可借车辆数量，因此南出口增加20辆车来补足这部分“容量/供应量”；不是速度、员工数或储电量。`,
        mistake: `只背 capacity 为“容量”而不知在此可指可提供的车辆数量，误选电量。`
      }
    ]
  },
  {
    topic: '城市屋顶农场的降温效应',
    genre: '说明文',
    text: [
      `On hot days, a flat roof covered in dark tar can reach 70°C, warming the rooms below and the air around the building. A roof garden works differently. Soil and plants absorb sunlight instead of turning it into heat, and water lost from leaves cools the surface in much the same way that sweating cools the human body.`,
      `In a three-summer study in a city of narrow streets, researchers compared 24 buildings with planted roofs with 24 similar buildings without them. On the hottest afternoons, air just above the planted roofs was 2–3°C cooler. The effect was strongest where several green roofs stood close together. Inside the buildings, air-conditioning use fell by 12 per cent, although the exact saving depended on the roof’s depth of soil and the building’s insulation.`,
      `Green roofs are not a complete answer to urban heat. They add weight to a structure, cost money to establish, and need water during dry periods. A roof farm also cannot cool a street at night as effectively as a park with tall trees. Yet the study suggests that a group of green roofs can make an immediate difference at the level of a building and its neighbours. The researchers therefore recommend planting roofs first where old buildings are being repaired and where air-conditioning costs are highest.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `How much cooler was the air just above the planted roofs on the hottest afternoons?`,
        correct: `By 2–3°C.`,
        wrong: [`By 12°C.`, `By 24°C.`, `By 70°C.`],
        evidence: `On the hottest afternoons, air just above the planted roofs was 2–3°C cooler.`,
        explain: `研究测得屋顶上方空气低2–3°C；12%是室内空调用量下降比例，24是每组建筑数，70°C是深色平屋顶可能达到的温度。`,
        mistake: `把12%、24栋和70°C等文中数字都与“屋顶上方降温幅度”混为一谈。`
      },
      {
        role: 'main',
        stem: `Which statement best summarises the passage?`,
        correct: `Green roofs can reduce heat and cooling needs, but they have real limits.`,
        wrong: [
          `Green roofs are a complete solution to heat in every city.`,
          `Green roofs cost more than they save and should not be planted.`,
          `Tall trees cool streets better than roof gardens, so roof gardens are useless.`
        ],
        evidence: `Green roofs are not a complete answer to urban heat.`,
        explain: `文章先说明屋顶绿化的降温机制和研究结果，再指出重量、费用、缺水、夜间效果等限制，最后给出有条件的建议；正确项兼顾效果与限制，既不夸大也不全盘否定。`,
        mistake: `只读前两段的正面结果就选“完全解决”，或只读第三段限制就选“应该停止”。`
      },
      {
        role: 'inference',
        stem: `Why was the cooling effect strongest where several green roofs stood close together?`,
        correct: `Their cooled areas could affect the air around nearby buildings as well as their own roofs.`,
        wrong: [
          `Each building used more air conditioning when its neighbours had green roofs.`,
          `The roofs received more direct sunlight when several of them were grouped.`,
          `The study measured only the inside temperature of those buildings.`
        ],
        evidence: `The effect was strongest where several green roofs stood close together.`,
        explain: `单靠“几座屋顶靠近效果更强”以及上段所说屋顶周围空气被冷却，可以推知相邻绿化的降温效果会相互影响周围空气；空调使用是下降而非上升，研究也明确测了屋顶上方空气。`,
        mistake: `把“effects were strongest”当成“每栋建筑空调用得更多”，忽略前文 fell by 12 per cent。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 3, the word “establish” is closest in meaning to ______.`,
        correct: `create and begin`,
        wrong: [`advertise widely`, `close down`, `measure exactly`],
        evidence: `They add weight to a structure, cost money to establish, and need water during dry periods.`,
        explain: `屋顶绿化要先建造、开始运行，需要花钱 establish；和宣传、关闭、测量无关。`,
        mistake: `只记 establish 为“建立机构”，未把它理解为“建设/设立绿化设施”。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward green roofs?`,
        correct: `Positive but realistic`,
        wrong: [`Completely opposed`, `Uncritically enthusiastic`, `Totally uninterested`],
        evidence: `Yet the study suggests that a group of green roofs can make an immediate difference at the level of a building and its neighbours.`,
        explain: `作者称研究显示绿化屋顶能带来立竿见影的改变并支持优先在合适建筑推广，同时明确列出限制，是“有保留的肯定”，不是盲目热情或反对。`,
        mistake: `把 Yet 后面的积极结论读成完全否定，或把“not a complete answer”误以为作者反对所有屋顶绿化。`
      }
    ]
  },
  {
    topic: '纸质地图为何仍被使用',
    genre: '说明文',
    text: [
      `Navigation apps can find a route in seconds, yet paper maps have not disappeared. Printed maps are especially common in places where mobile signals are weak: mountain paths, remote coasts, and some underground stations. They do not need a battery, and a large sheet can show a whole region at once, helping walkers notice a river, a railway, or a range of hills that a small phone screen may hide.`,
      `Paper maps also show their age. A crease may mark the route a traveller used most often; a pencil circle may show a meeting point. In studies of hikers, several participants said that handling a map gave them a stronger sense of where they were than following a stream of turn-by-turn instructions. One guide explained that a map lets a walker look ahead and ask, “What if I go that way?” rather than simply obeying the next arrow.`,
      `None of this means printed maps are always better. A paper map can be out of date as soon as a new road opens, and it cannot warn of a sudden closure. The most careful travellers often carry both: a phone for current warnings and a paper map for the shape of the land. The paper map survives not because it is old-fashioned, but because it offers a different, and sometimes clearer, way to think about a journey.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What is one limitation of a paper map mentioned in the passage?`,
        correct: `It may be out of date when a road changes.`,
        wrong: [
          `It cannot show a whole region at once.`,
          `It stops working where mobile signals are weak.`,
          `It cannot be marked with a pencil.`
        ],
        evidence: `A paper map can be out of date as soon as a new road opens, and it cannot warn of a sudden closure.`,
        explain: `第三段明确指出纸质地图可能在新路开通后过时，也无法预警临时封闭；它不需要电或信号，能一次展示大区域，而且第二段说可以用铅笔圈记号。`,
        mistake: `把手机在弱信号地区的不足套到纸质地图上，误选“没信号就不能用”。`
      },
      {
        role: 'main',
        stem: `What does the passage mainly explain?`,
        correct: `Why paper maps remain useful alongside digital navigation despite their limits.`,
        wrong: [
          `How mobile navigation apps can replace printed maps completely.`,
          `Why paper maps are always more accurate than electronic maps.`,
          `How the printing industry has changed since mobile phones appeared.`
        ],
        evidence: `The paper map survives not because it is old-fashioned, but because it offers a different, and sometimes clearer, way to think about a journey.`,
        explain: `全文先列纸质地图在离线、整体空间感和路线思考上的优势，再承认其更新滞后的不足，主张与手机配合；并非说纸质永远更好或已经被完全取代。`,
        mistake: `把“None of this means printed maps are always better”漏掉，错选“总是更准确”。`
      },
      {
        role: 'inference',
        stem: `What does the guide’s question “What if I go that way?” suggest about using a map?`,
        correct: `It can help walkers consider choices instead of only following directions.`,
        wrong: [
          `It proves that walkers should never use step-by-step directions.`,
          `It shows that every walker needs a guide to explain the map.`,
          `It suggests that maps are less useful once a route has been chosen.`
        ],
        evidence: `One guide explained that a map lets a walker look ahead and ask, “What if I go that way?” rather than simply obeying the next arrow.`,
        explain: `引语把“看地图思考其他走法”与“只服从下一个箭头”作对比，强调地图让人主动规划与比较路线；文中没有说不能使用逐向导航或必须请导游。`,
        mistake: `把 rather than simply obeying the next arrow 绝对化为“完全不能用导航指令”。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 2, the word “crease” is closest in meaning to ______.`,
        correct: `a line made by folding the paper`,
        wrong: [`a printed symbol for a river`, `a note added in pencil`, `a missing part of the map`],
        evidence: `A crease may mark the route a traveller used most often; a pencil circle may show a meeting point.`,
        explain: `crease 与铅笔圈并列，都是地图使用后留下的痕迹；它与折叠纸张形成的折痕最接近，不是河流符号、铅笔注记或缺损。`,
        mistake: `把 crease 与 pencil circle 混为同一种标记，忽略前者是纸张折叠留下的线。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward paper maps?`,
        correct: `Appreciative but balanced`,
        wrong: [`Nostalgic and dismissive of phones`, `Strongly opposed to all printed maps`, `Indifferent to the choice of map`],
        evidence: `The most careful travellers often carry both: a phone for current warnings and a paper map for the shape of the land.`,
        explain: `作者肯定纸质地图的独特价值，也明说它们会过时，并建议两者搭配，态度是欣赏而平衡，不是怀旧排外、反对或冷漠。`,
        mistake: `看到作者称赞纸质地图，就忽略第三段“None of this means printed maps are always better”的限定。`
      }
    ]
  },
  {
    topic: '蜜蜂摇摆舞的信息传递',
    genre: '说明文',
    text: [
      `Honeybees that find a rich patch of flowers can tell other workers where to go without a map or words. The returning bee performs a “waggle dance” on the honeycomb. The dance consists of a straight run followed by two return loops, one on each side, making a figure-of-eight pattern. The longer the straight run, the farther away the flowers are said to be.`,
      `The direction is also encoded. Inside a dark hive, the bee uses gravity as a reference. A dance straight upward means “fly toward the sun.” If the straight run points 40 degrees to the left of vertical, the food lies 40 degrees to the left of the sun. A dance straight downward tells the other bees to fly away from the sun's direction. Bees following the dancer read these movements closely, and many can reach the flowers quickly after a single performance.`,
      `The system is not a perfect copy of the landscape. The direction is measured when the bee is on the vertical honeycomb, so the actual route may require turns around trees and buildings. Scientists have therefore shown that the dance provides a useful guide rather than a complete flight plan. Recent work has also found that bees combine the dance with smells from the flowers brought back on the dancer’s body.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What does a longer straight run in the waggle dance indicate?`,
        correct: `The flowers are farther from the hive.`,
        wrong: [`The flowers are closer to the hive.`, `The flowers smell stronger.`, `The dance is meant for a different group of workers.`],
        evidence: `The longer the straight run, the farther away the flowers are said to be.`,
        explain: `原文明确说直线跑得越久，表示花丛距离越远，属于“越……越……”的正相关，不是越近或气味更强。`,
        mistake: `把“longer ... farther”读反，误以为跑得长表示距离近。`
      },
      {
        role: 'main',
        stem: `What is the passage mainly about?`,
        correct: `How the waggle dance communicates distance and direction, and why it is only a guide.`,
        wrong: [
          `How honeybees build their honeycomb and collect rainwater.`,
          `Why bees prefer flowers that grow close to their hive.`,
          `How scientists teach bees to follow maps made by humans.`
        ],
        evidence: `Honeybees that find a rich patch of flowers can tell other workers where to go without a map or words.`,
        explain: `前两段解释摇摆舞如何编码距离和方向，第三段指出它不是完整飞行图，还要结合转弯与气味；没有讨论筑巢、雨水或人类教蜜蜂看地图。`,
        mistake: `把开头“without a map or words”误读为蜜蜂会阅读人类绘制的地图。`
      },
      {
        role: 'inference',
        stem: `Why does the dance not provide a complete flight plan?`,
        correct: `It is made on the honeycomb and cannot show every obstacle on the real route.`,
        wrong: [
          `Bees cannot remember any information after returning to the hive.`,
          `The dance is performed only when flowers are within a few metres.`,
          `Scientists have found that bees ignore the direction of the straight run.`
        ],
        evidence: `The direction is measured when the bee is on the vertical honeycomb, so the actual route may require turns around trees and buildings.`,
        explain: `原文把蜂窝上表示的方向与真实地形对比，指出还要绕开树木和建筑，所以它只是指引而非完整路线；蜜蜂显然能记住并交流信息。`,
        mistake: `把“not a perfect copy”理解为舞蹈完全没用，忽略前文蜜蜂能迅速找到花丛的证据。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 2, the word “encoded” is closest in meaning to ______.`,
        correct: `expressed in a special pattern`,
        wrong: [`completely hidden from viewers`, `forgotten after the dance`, `translated into human words`],
        evidence: `The direction is also encoded. Inside a dark hive, the bee uses gravity as a reference.`,
        explain: `后文说方向通过直线跑相对重力的角度来表达，说明 encoded 是把信息用特定动作模式表示出来，而不是藏起来、忘掉或译成人类语言。`,
        mistake: `把 encode 只理解成“加密、隐藏”，没有利用下文的向上、向左等方向说明。`
      },
      {
        role: 'attitude',
        stem: `What is the author’s attitude toward the waggle dance as a source of information?`,
        correct: `Impressed by its usefulness but careful about its limits.`,
        wrong: [
          `Dismissive because it cannot show a complete route.`,
          `Certain that it is an exact copy of the landscape.`,
          `Uninterested in what bees communicate.`
        ],
        evidence: `Scientists have therefore shown that the dance provides a useful guide rather than a complete flight plan.`,
        explain: `作者既介绍蜜蜂凭一次舞蹈快速找到花丛的高效，也明确指出它并非完美地形图，态度是欣赏其作用又保留分寸。`,
        mistake: `只抓住“not a perfect copy”就认定作者否定整个摇摆舞的价值。`
      }
    ]
  },
  {
    topic: '手写笔记与理解记忆',
    genre: '说明文',
    text: [
      `Many students now type lecture notes, but the act of writing by hand may change what is remembered. In a classic study, students watched short lectures and took notes either on a laptop or on paper. When tested on factual questions, the two groups did little differently. On questions asking them to explain ideas, however, the handwriting group performed better.`,
      `One explanation is that writing is slower than typing. Students cannot copy every word, so they must decide what matters and express it in their own language. This selection and rephrasing may help them build a clearer picture of the argument. Typists, by contrast, can record almost everything and may think less about the meaning of what they are recording.`,
      `The finding does not mean that laptops are harmful. Typing is faster, easier to search, and often the only practical choice for students with limited hand movement or for large classes with many details. Later studies suggest that the advantage of handwriting depends on what is being taught and how notes are used. A carefully organised digital note may be excellent; an untidy paper note copied without thought may not help at all. What seems to matter most is not the tool but whether the learner transforms information rather than merely storing it.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `On which kind of test did the handwriting group do better in the classic study?`,
        correct: `Questions that asked them to explain ideas.`,
        wrong: [`Questions about exact facts from the lecture.`, `Tests of typing speed.`, `Tests taken before the lecture began.`],
        evidence: `On questions asking them to explain ideas, however, the handwriting group performed better.`,
        explain: `研究说事实题两组差别很小，但要求解释观点时手写组表现更好；打字速度不是研究测试内容。`,
        mistake: `把“factual questions”与“explain ideas”两种结果对调，忽略 however 引出的转折。`
      },
      {
        role: 'main',
        stem: `Which statement best expresses the central idea of the passage?`,
        correct: `Handwriting may help understanding, but the learner’s mental processing matters more than the tool alone.`,
        wrong: [
          `Laptops should be banned from lectures because they harm learning.`,
          `Handwriting always produces better notes than typing.`,
          `Facts are the only thing worth remembering from a lecture.`
        ],
        evidence: `What seems to matter most is not the tool but whether the learner transforms information rather than merely storing it.`,
        explain: `文章以研究说明手写较慢，促使筛选和改写，可能帮助理解；最后却说工具不是唯一因素，电子笔记也可优秀，重点在学习者是否加工信息。`,
        mistake: `把“手写组在解释题上更好”扩大为“手写永远更好、应禁笔记本电脑”。`
      },
      {
        role: 'inference',
        stem: `Why may typing almost every word lead to less understanding?`,
        correct: `The typist can record words without deciding what they mean or what matters.`,
        wrong: [
          `Typing is always slower than handwriting.`,
          `A laptop cannot store enough information for a lecture.`,
          `Students who type are unable to search their notes later.`
        ],
        evidence: `Typists, by contrast, can record almost everything and may think less about the meaning of what they are recording.`,
        explain: `原文说明打字快，能几乎逐字记录，于是可能较少思考意义和重点；这并不意味着打字更慢、容量不够或不能搜索，文中反而说更易搜索。`,
        mistake: `忽略 by contrast 和 may think less，把“可能”说成“所有打字者都不理解”。`
      },
      {
        role: 'vocab',
        stem: `In the last sentence, the word “transforms” is closest in meaning to ______.`,
        correct: `changes into a more meaningful form`,
        wrong: [`stores without changing`, `hides from the learner`, `copies word for word`],
        evidence: `What seems to matter most is not the tool but whether the learner transforms information rather than merely storing it.`,
        explain: `transforms 与 merely storing 相对，指对信息进行选择、改写和重新组织，而不是原样存储或逐字照抄。`,
        mistake: `把 transform 理解成单纯 transfer/storing，忽略 rather than merely storing 的对比。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward laptop note-taking?`,
        correct: `Balanced: it is useful in some circumstances but not automatically the best for understanding.`,
        wrong: [
          `Hostile: laptops have no place in a serious lecture.`,
          `Uncritical: typing always improves learning.`,
          `Uninterested: the choice of note-taking tool does not matter at all.`
        ],
        evidence: `The finding does not mean that laptops are harmful. Typing is faster, easier to search, and often the only practical choice for students with limited hand movement or for large classes with many details.`,
        explain: `作者明确否认研究说明电脑有害，并列举打字快速、易检索、方便手部活动受限者等优势，同时又指出理解取决于如何使用笔记，态度平衡有分寸。`,
        mistake: `只记住前半段手写优势，忽略“does not mean that laptops are harmful”及适用条件。`
      }
    ]
  },
  {
    topic: '方言保护与数字录音',
    genre: '说明文',
    text: [
      `When a language community is small, its spoken varieties can lose ground quickly. In one mountain area, fewer than 500 people still use a local form of the dialect in daily conversation, and most of them are over sixty. To record a language is not simply to make a dictionary. Researchers also record songs, jokes, instructions for planting, and arguments about village decisions.`,
      `A digital archive can keep these recordings available, but a recording is not the same as a living speaker. It cannot answer a new question or invent a phrase for a mobile phone repair. Some communities have therefore paired archives with weekly meetings where older speakers and schoolchildren cook, play games, and talk. The children are not tested; the aim is to make the language useful again in ordinary activity.`,
      `This approach treats language as practice rather than as a collection of words. A phrase that is recorded in a list may be forgotten; a joke told while preparing food may be repeated. The archive remains valuable, especially when a generation can no longer teach every phrase to the next. Yet it works best when it serves everyday use rather than replacing it.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What do researchers record besides words for a dictionary?`,
        correct: `Songs, jokes, planting instructions, and discussions of village decisions.`,
        wrong: [
          `Only the names of speakers who are over sixty.`,
          `New mobile-phone repair terms invented by researchers.`,
          `Written laws about the use of local dialect in schools.`
        ],
        evidence: `Researchers also record songs, jokes, instructions for planting, and arguments about village decisions.`,
        explain: `原文直接列出歌曲、笑话、耕种说明和关于村庄决定的争论，并未说记录年龄名单、发明手机维修词或采集学校法律。`,
        mistake: `只读“make a dictionary”就以为采集内容全是词条，漏掉 also record 后的生活材料。`
      },
      {
        role: 'main',
        stem: `What overall message does the passage convey?`,
        correct: `Digital archives help preserve a dialect, but everyday use is needed to keep it alive.`,
        wrong: [
          `Digital archives can fully replace older speakers in a language community.`,
          `Small dialects should be left to disappear rather than recorded.`,
          `Schoolchildren should be tested regularly on local dialect words.`
        ],
        evidence: `Yet it works best when it serves everyday use rather than replacing it.`,
        explain: `文章先介绍录音档案保存语言的价值，再说明录音不能代替活生生的使用者，并以社区每周活动为例强调日常实践；最后一句点明档案应服务而非取代使用。`,
        mistake: `把“档案有价值”扩大成“档案可以完全替代说话者”，忽略第二、三段的反驳。`
      },
      {
        role: 'inference',
        stem: `Why are the children not tested at the weekly meetings?`,
        correct: `To encourage them to use the language naturally rather than feel pressured.`,
        wrong: [
          `Because the children already know more dialect than the older speakers.`,
          `Because the archive has replaced the need for any teaching.`,
          `Because the meetings are only for recording songs and jokes.`
        ],
        evidence: `The children are not tested; the aim is to make the language useful again in ordinary activity.`,
        explain: `原文把“不考试”与“让语言在普通活动中重新有用”相连，说明重点在自然使用和兴趣，而非考核或档案取代教学。`,
        mistake: `把“not tested”理解成“不需要学习”，忽略后面每周做饭、游戏、交谈的实际活动。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 1, the phrase “lose ground” is closest in meaning to ______.`,
        correct: `become less widely used`,
        wrong: [`become more difficult to hear`, `gain new speakers quickly`, `move to another mountain area`],
        evidence: `When a language community is small, its spoken varieties can lose ground quickly.`,
        explain: `后文用“不足500人、多数超过六十岁”说明使用人数在减少，可见 lose ground 指逐渐失去使用范围或优势，不是声音变小、人数增加或地理位置迁移。`,
        mistake: `按字面理解为“失去土地”，没有利用后文人数和年龄线索。`
      }
    ]
  },
  {
    topic: '夜间列车与低碳出行',
    genre: '说明文',
    text: [
      `Night trains are returning to several European routes after years of decline. A passenger can board in the evening and wake up in another city, avoiding an early-morning flight. Airports lie away from city centres and require passengers to arrive well before departure. A night train, by contrast, often leaves from a central station and arrives in the middle of town.`,
      `The environmental case is often stronger than the economic one. On an overnight journey, a train may use less energy per passenger than a short flight, especially when the train is well filled. Yet sleeping cars are expensive to build and carry only a small number of people. If a train runs half empty, its fuel saving per passenger falls sharply.`,
      `Night trains also need difficult timetables. They must share tracks with freight services and with local trains that stop frequently. A delay of thirty minutes can leave a whole crew and hundreds of passengers waiting. Rail companies therefore say that night services need steady public support if they are to be planned years ahead. Supporters argue that the value of a network should not be judged only by ticket income; convenient connections may help other rail trips and reduce short flights.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What convenience of a night train does the first paragraph mention?`,
        correct: `It usually leaves from a central station and arrives in the middle of town.`,
        wrong: [
          `It always leaves later than an early-morning flight.`,
          `It carries passengers directly from airport to airport.`,
          `It offers sleeping space at every city-centre station.`
        ],
        evidence: `A night train, by contrast, often leaves from a central station and arrives in the middle of town.`,
        explain: `第一段把机场远离市中心与夜间列车从中心车站出发、抵达市中心作对比，明确突出这一便利；文中并未说直达机场或每个市中心站都有卧铺。`,
        mistake: `把“avoids an early-morning flight”误解为夜车一定比早班航班出发更晚。`
      },
      {
        role: 'main',
        stem: `Which sentence best states the central concern of the passage?`,
        correct: `The appeal of night trains, the challenges they face, and the case for public support.`,
        wrong: [
          `Why short flights are always cheaper than overnight rail travel.`,
          `How freight companies are taking over European passenger routes.`,
          `Why sleeping cars should be removed to make trains lighter.`
        ],
        evidence: `Rail companies therefore say that night services need steady public support if they are to be planned years ahead.`,
        explain: `文章谈夜车在市中心到发、节能方面的吸引力，也讲卧铺成本、上座率、时刻表等挑战，最后归结到是否值得公共支持；没有断言航班总是更便宜，也没主张取消卧铺。`,
        mistake: `只读第二段“经济账较弱”就认为全文在反对夜车，忽略第三段关于公共价值的论证。`
      },
      {
        role: 'inference',
        stem: `Why can a thirty-minute delay be especially serious for a night train?`,
        correct: `Its tightly shared timetable can create waiting and disruption for many people.`,
        wrong: [
          `Night trains are allowed to leave only once every thirty minutes.`,
          `A thirty-minute delay changes the train into a freight service.`,
          `Passengers on night trains are not told about delays.`
        ],
        evidence: `A delay of thirty minutes can leave a whole crew and hundreds of passengers waiting.`,
        explain: `前文说夜车要与货运和频繁停站的本地列车共用轨道，后文说半小时延误会让整组人员和数百乘客等候，可推知其时刻安排紧、波及面大；文中没有“每30分钟一班”或乘客不知情的信息。`,
        mistake: `把“30 minutes”误读成发车间隔，或忽略共享轨道造成的连锁影响。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 2, the word “sharply” is closest in meaning to ______.`,
        correct: `significantly`,
        wrong: [`slightly`, `slowly`, `accidentally`],
        evidence: `If a train runs half empty, its fuel saving per passenger falls sharply.`,
        explain: `半空的车里，每名乘客分摊的节能效果会大幅下降；sharply 表示幅度明显，不是略微、缓慢或偶然。`,
        mistake: `把 sharply 只理解成“锋利地”，没有结合 falls 判断是“急剧地”。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward night trains?`,
        correct: `Cautiously supportive`,
        wrong: [`Strongly opposed`, `Completely uncritical`, `Indifferent to their future`],
        evidence: `Rail companies therefore say that night services need steady public support if they are to be planned years ahead.`,
        explain: `文章既讲夜车的中心可达和低碳优势，也承认成本、上座率和调度困难，并以支持者的公共价值论点收束，态度是有保留的支持；不是全盘否定或无保留吹捧。`,
        mistake: `看到“expenses”“difficult timetables”就认定作者强烈反对夜车。`
      }
    ]
  },
  {
    topic: '博物馆无障碍触摸导览',
    genre: '说明文',
    text: [
      `For visitors who cannot see, a museum object behind glass is mostly a voice on a headset. Touch tours change that. In a quiet room beside the main gallery, a guide places a handling object on a table and invites each visitor to explore it with both hands. The object may be a copy of a bowl, a model of a bridge, or a piece of carved stone. Visitors are told what the original object is made of, how large it is, and which parts are missing.`,
      `The guidance matters more than the object alone. A guide begins with the whole shape, then describes its edges and surface. Visitors are encouraged to say what they notice. One visitor might feel a crack and ask whether the bowl was repaired; another might compare the weight with a cup used at home. In this way, the object becomes a topic of conversation rather than a test with one expected answer.`,
      `Touchable copies have limits. A model can simplify a carving, and a smooth copy cannot reproduce the cold of stone or the sound of metal. Some museums also worry about damage or theft. For these reasons, the best touch collections combine careful copies with clear labels, trained staff, and time for questions. The aim is not to pretend that everyone has the same experience, but to make the museum’s ideas available through another route.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What are visitors told about the original object in a touch tour?`,
        correct: `Its material, size, and any missing parts.`,
        wrong: [
          `Its price, owner, and date of donation.`,
          `The name of every visitor who has touched it.`,
          `The exact weight of the copy in grams.`
        ],
        evidence: `Visitors are told what the original object is made of, how large it is, and which parts are missing.`,
        explain: `第一段末明确列出原件材质、大小和缺失部分；没有讲价格、收藏者或捐赠日期，也没说精确到克的复制品重量。`,
        mistake: `把“how large it is”偷换成“精确重量”，把材质与价格混在一起。`
      },
      {
        role: 'main',
        stem: `What is the central focus of the passage?`,
        correct: `How guided touch tours make museum ideas accessible, and what their limitations are.`,
        wrong: [
          `Why museums should remove all glass cases from their galleries.`,
          `How to make exact copies of every carved stone in a museum.`,
          `Why blind visitors are not interested in guided conversation.`
        ],
        evidence: `Touch tours change that.`,
        explain: `文章说明触摸导览如何由讲解员引导触摸复制品、鼓励交流，也承认复制品在温度、声音和简化造型上的限制，并提出改进条件；不是主张拆除所有展柜或复制一切展品。`,
        mistake: `把“touch tours”误解为所有参观者都能随意触摸真品，忽略复制品和限制的说明。`
      },
      {
        role: 'inference',
        stem: `Why does the writer describe the object as “a topic of conversation rather than a test”?`,
        correct: `Visitors’ different observations are welcomed rather than checked against one right answer.`,
        wrong: [
          `Visitors are expected to remain silent so they can hear the guide.`,
          `The tour uses only objects that have no missing parts.`,
          `Each visitor must give the same answer before touching the object.`
        ],
        evidence: `Visitors are encouraged to say what they notice. One visitor might feel a crack and ask whether the bowl was repaired; another might compare the weight with a cup used at home.`,
        explain: `作者举出一人发现裂缝、一人比较重量的不同反应，并说被鼓励说出注意到的东西，说明触摸后欢迎多样观察和交流，不是寻找唯一标准答案的考试。`,
        mistake: `把“not a test”误读成“不需要思考”，忽略鼓励提问和比较的细节。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 1, the phrase “handling object” refers to an object that is ______.`,
        correct: `meant to be touched and examined`,
        wrong: [`kept behind glass for protection`, `too heavy to lift safely`, `sold in the museum shop`],
        evidence: `In a quiet room beside the main gallery, a guide places a handling object on a table and invites each visitor to explore it with both hands.`,
        explain: `它放在桌上供参观者用双手探索，且后文说可能是复制品或模型，因此 handling object 是可触摸、可细察的展品；不是玻璃后的原件或商店商品，也未必重到不能拿。`,
        mistake: `把 handling 只理解为工作人员“搬运”，没有结合 invite ... explore with both hands。`
      }
    ]
  },
  {
    topic: '树木年轮与气候记录',
    genre: '说明文',
    text: [
      `Every year a tree adds a ring just beneath its bark. The new wood is wide when water and warmth allow rapid growth and narrow when conditions are poor. By measuring rings across many trees, scientists can build a record of wet and dry years that reaches back centuries, long before written weather observations began.`,
      `The method has rules. A single tree may have a damaged crown or grow beside a stream, so its rings reflect local luck as well as climate. Researchers therefore sample many trees of the same species across a region. They also compare living trees with old timber from roofs and ships. If the rings line up, an old piece of wood can be dated to the year it was cut.`,
      `Tree rings do not tell the whole climate story. They say more about rainfall and growing-season temperature than about storms on a particular afternoon. A ring is also a yearly summary, not a daily diary. Even so, the records are valuable because they are independent of human instruments. When a tree-ring record agrees with a written account of a drought, confidence grows; when it disagrees, scientists look for a local explanation, such as a spring that once watered one small valley.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `Why do researchers sample many trees of the same species across a region?`,
        correct: `A single tree may reflect its local surroundings as well as the general climate.`,
        wrong: [
          `Old timber cannot be used to study climate.`,
          `Each tree records only one particular day of the year.`,
          `Trees of the same species always have identical rings.`
        ],
        evidence: `A single tree may have a damaged crown or grow beside a stream, so its rings reflect local luck as well as climate.`,
        explain: `第二段说单棵树可能因树冠受损或临溪而更多反映局部偶然，所以要在同一地区取多种同种树，以组成更有代表性的区域记录；树木并非每天记一次，也不会有完全相同的年轮。`,
        mistake: `把“sample many trees”理解成重复劳动，忽略第一段“单株受局地条件影响”的解释。`
      },
      {
        role: 'main',
        stem: `Which option best captures the passage’s central point?`,
        correct: `How tree rings provide long climate records and what their limitations are.`,
        wrong: [
          `How to measure the exact age of a living tree without cutting it.`,
          `Why written weather records are less useful than local stories.`,
          `How storms on a single afternoon change the width of a tree ring.`
        ],
        evidence: `By measuring rings across many trees, scientists can build a record of wet and dry years that reaches back centuries`,
        explain: `全文讲年轮如何记录过去湿干与生长季状况、取样方法，以及年轮不能记录某场午后风暴等限制，最后说明与文献互证的价值；没有专讲不砍树测龄或贬低书面记录。`,
        mistake: `把“A ring is also a yearly summary, not a daily diary”反过来，选“午后风暴会直接改变年轮宽度”。`
      },
      {
        role: 'inference',
        stem: `Why do researchers compare living trees with old timber from roofs and ships?`,
        correct: `To extend the record further back and help date the old wood.`,
        wrong: [
          `To prove that trees on roofs grow faster than trees in forests.`,
          `To replace all written weather records with building plans.`,
          `To show that ship timber has no clear rings.`
        ],
        evidence: `They also compare living trees with old timber from roofs and ships. If the rings line up, an old piece of wood can be dated to the year it was cut.`,
        explain: `下一句说明年轮吻合时能把旧木料定到砍伐年份，也把年表接到更早年代；不是比较屋顶和森林的生长速度，更不是否定书面记录。`,
        mistake: `忽略 If the rings line up 与 can be dated，误以为比较木料只是为了证明年轮不清晰。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 2, the phrase “line up” is closest in meaning to ______.`,
        correct: `match in pattern`,
        wrong: [`grow in a straight line`, `fall down in a storm`, `get cut at the same time`],
        evidence: `If the rings line up, an old piece of wood can be dated to the year it was cut.`,
        explain: `这里不是指树排成直线，而是新旧木料的年轮模式能够对应吻合，从而确定旧木料的砍伐年份；其余选项把比喻义理解成了字面动作。`,
        mistake: `只按 line up 的“排队、排成一行”理解，忽略年轮模式对照的语境。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward tree-ring evidence?`,
        correct: `Appreciative but careful about its range`,
        wrong: [`Dismissive because it is not a daily record`, `Entirely uncritical of every climate claim`, `Unconcerned with how the evidence is checked`],
        evidence: `Tree rings do not tell the whole climate story.`,
        explain: `作者称年轮记录独立于人类仪器、很有价值，同时说明只长于反映降雨和生长季温度、不能记录每日情况，并提倡与文字记录互证，态度审慎而肯定。`,
        mistake: `把作者承认局限理解成否定年轮价值，或把“valuable”误读成作者认为它无所不能。`
      }
    ]
  },
  {
    topic: '可修复设计减少电子垃圾',
    genre: '说明文',
    text: [
      `Most electronic products are designed to be thrown away. Their cases are glued shut, their batteries cannot be replaced without special tools, and software often stops receiving security updates after a few years. This pattern is sometimes called planned obsolescence: a product may still work, but it becomes inconvenient or impossible to keep using.`,
      `Repair-friendly design challenges that pattern. A phone with a removable back and standard screws can be fixed by a local shop instead of being returned to the maker. A laptop with a replaceable battery may serve a student for several more years. Several places have passed “right to repair” laws requiring manufacturers to provide spare parts and repair instructions for a stated period. Supporters say this saves money and reduces the mining and energy needed to make new devices.`,
      `Critics point out that repairability is not free. Waterproofing and very thin cases are harder to achieve when parts must open easily. More parts can also make a product heavier. The aim, therefore, is not to make every device a simple box. Designers need to decide which repairs are most valuable and to make those possible without weakening safety. A useful first step is a label showing how long a product can be expected to receive updates, parts, and repairs.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What is “planned obsolescence” as defined in the passage?`,
        correct: `A product still works but becomes inconvenient or impossible to keep using.`,
        wrong: [
          `A product breaks down immediately after it is first switched on.`,
          `A plan to repair every electronic product free of charge.`,
          `A law requiring shops to collect old batteries.`
        ],
        evidence: `This pattern is sometimes called planned obsolescence: a product may still work, but it becomes inconvenient or impossible to keep using.`,
        explain: `冒号后的定义说明，planned obsolescence 不是立即损坏，而是产品虽还能运转，却因封胶、难换电池或停止更新等而难以继续使用。`,
        mistake: `只按字面理解“计划性报废”为“一买来就坏”，忽略 defined 后的精确解释。`
      },
      {
        role: 'main',
        stem: `What overall point does the writer make about repair-friendly design?`,
        correct: `Repair-friendly design can extend product life, but it involves practical trade-offs.`,
        wrong: [
          `Every electronic device should be made as simple as a box.`,
          `Right-to-repair laws have ended electronic waste completely.`,
          `Waterproof devices should never be repaired or opened.`
        ],
        evidence: `Repair-friendly design challenges that pattern.`,
        explain: `文章介绍不可维修的问题与可维修设计的好处、相关法律，再说明防水、轻薄和重量方面的取舍，主张分清值得维修的部件并提供信息标签；没有要求所有设备变简单盒子，也不夸大法律效果。`,
        mistake: `只读第二段的好处就认定可维修设计没有任何代价，漏掉 Critics point out 一段。`
      },
      {
        role: 'inference',
        stem: `Why is a label about update, parts, and repair support useful?`,
        correct: `It helps buyers compare how long products are likely to remain usable and repairable.`,
        wrong: [
          `It forces every manufacturer to make all parts from standard screws.`,
          `It replaces the need for safety testing of waterproof devices.`,
          `It shows that heavier products are always easier to repair.`
        ],
        evidence: `A useful first step is a label showing how long a product can be expected to receive updates, parts, and repairs.`,
        explain: `上一段提出设计者要判断哪些维修有价值，最后提出标签列明更新、零件和维修可获得的期限，可推知这是让购买者比较产品的可持续使用预期；并没有强制所有螺丝、取消防水测试或说越重越好。`,
        mistake: `把 label 当作法律强制所有设计统一，忽略它只是让期限信息可见。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 1, the word “obsolescence” is closest in meaning to ______.`,
        correct: `the state of becoming outdated or no longer useful`,
        wrong: [`the cost of building a new factory`, `the act of repairing a device`, `the speed of a security update`],
        evidence: `This pattern is sometimes called planned obsolescence: a product may still work, but it becomes inconvenient or impossible to keep using.`,
        explain: `冒号后的解释正是“还能工作却逐渐不便或无法继续使用”，即变得过时、失去使用价值的状态，不是建厂成本、维修动作或更新速度。`,
        mistake: `只背 obsolete 的“淘汰”却不敢选 becoming outdated，反而被 technology 等词带偏。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward right-to-repair rules?`,
        correct: `Supportive, while recognising that repair-friendly design requires compromises.`,
        wrong: [
          `Completely opposed because waterproofing becomes harder.`,
          `Enthusiastic without noticing any costs.`,
          `Indifferent because product design has no effect on waste.`
        ],
        evidence: `Several places have passed “right to repair” laws requiring manufacturers to provide spare parts and repair instructions for a stated period.`,
        explain: `作者把相关法律放在支持可维修设计的论证中，并肯定减少采矿与耗能的价值；同时承认防水、薄型、重量上的代价，主张不牺牲安全地取舍，是支持但务实的立场。`,
        mistake: `把对设计取舍的客观说明理解为作者反对维修权法律。`
      }
    ]
  },
  {
    topic: '同伴反馈在写作教学中的作用',
    genre: '说明文',
    text: [
      `Teachers cannot read every draft, but classmates can. Peer feedback asks students to comment on one another’s work before it reaches the teacher. It saves marking time only when the comments are useful. If students simply write “good” or “I like it,” the teacher still has to find the same problems.`,
      `Useful peer feedback usually follows a narrow focus. In a history class, students might look only for clear topic sentences; in a science report, they might check whether each result is linked to a unit of measurement. A short checklist and one model comment help. So does a rule: comment on the writing, not the writer. “The second paragraph repeats your first point” is more useful than “You are confusing.”`,
      `Researchers find that the student who gives feedback may gain as much as the student who receives it. To explain a weakness, a reviewer has to read closely and decide what would help. Yet peer review should not replace the teacher’s judgement. It works best as an early stage, when there is still time to change a plan or a draft, and when the teacher checks a sample of comments. The goal is a habit of careful reading, not a way to avoid teaching.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `According to the passage, what should peer comments focus on?`,
        correct: `The writing itself rather than the character of the writer.`,
        wrong: [
          `The writer’s personality and effort.`,
          `Every problem in the draft at once.`,
          `The teacher’s marking style.`
        ],
        evidence: `So does a rule: comment on the writing, not the writer.`,
        explain: `原文把“comment on the writing, not the writer”作为有用反馈的规则，并给出针对段落重复的具体例句，而不是评判写作者本人或一次指出所有问题。`,
        mistake: `把“I like it”当成有效反馈，忽略它只谈感受、没有针对文本。`
      },
      {
        role: 'main',
        stem: `Which statement best summarises the writer’s argument about peer feedback?`,
        correct: `Structured peer feedback can help students learn, but it should support rather than replace the teacher.`,
        wrong: [
          `Peer feedback is useful only when it saves teachers all their marking time.`,
          `Students should never comment on each other’s drafts.`,
          `Teachers should grade every peer comment as part of the final mark.`
        ],
        evidence: `Yet peer review should not replace the teacher’s judgement.`,
        explain: `文章说明同伴反馈要聚焦、有清单和示范、对写作不对人，还强调给反馈者也能学习；最后明确它不能替代教师且教师应抽查。`,
        mistake: `把“saves marking time”当作全文唯一目标，忽略其对学习与教师角色的限定。`
      },
      {
        role: 'inference',
        stem: `Why might the student who gives feedback learn as much as the receiver?`,
        correct: `Explaining a weakness requires close reading and thought about what would help.`,
        wrong: [
          `The giver is automatically given a higher mark by the teacher.`,
          `The giver is allowed to avoid writing a draft.`,
          `The receiver must copy the giver’s own essay word for word.`
        ],
        evidence: `To explain a weakness, a reviewer has to read closely and decide what would help.`,
        explain: `原文给出机制：要说明问题，评阅者必须细读并思考怎样才有帮助，所以可能同样受益；没有奖励分数、免写草稿或照抄文章的规定。`,
        mistake: `把“gain as much”理解为分数收益，没有从下句的 reading closely 找依据。`
      },
      {
        role: 'vocab',
        stem: `In the last paragraph, the word “sample” is closest in meaning to ______.`,
        correct: `a small selection used to check the whole`,
        wrong: [`a complete set of every comment`, `a final grade for the course`, `a public list of student names`],
        evidence: `It works best as an early stage, when there is still time to change a plan or a draft, and when the teacher checks a sample of comments.`,
        explain: `教师不可能逐条检查所有反馈，因此 checks a sample 指抽查一部分以了解整体质量，不是全查、最终评分或公布名单。`,
        mistake: `把 sample 误记成“范例”后只想到示范文本，忽略 checks a sample of comments 是抽查。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward peer feedback?`,
        correct: `Supportive when it is focused, early, and supervised.`,
        wrong: [
          `Hostile because students cannot write useful comments.`,
          `Uncritical because peer review can replace all teaching.`,
          `Indifferent because it has no effect on the reviewer.`
        ],
        evidence: `It works best as an early stage, when there is still time to change a plan or a draft, and when the teacher checks a sample of comments.`,
        explain: `作者提出明确条件（聚焦、清单、示范、早期、教师抽查）后肯定其学习价值，说明是“有条件支持”，并非反对或认为可完全替代教师。`,
        mistake: `看到“should not replace”就误以为作者否定同伴反馈本身。`
      }
    ]
  },
  {
    topic: '父亲修伞摊与一把红伞',
    genre: '记叙文',
    text: [
      `On Sunday afternoons, my father turned our narrow balcony into a small repair shop. He spread newspaper on the table and opened his wooden box of tools. Neighbours brought him clocks, radios, and once a plastic dinosaur whose leg had come off. He rarely charged them money. “A thing with a little life left in it,” he would say, “deserves another chance.”`,
      `When I was fifteen, I brought him a red umbrella I had found in a rubbish bin. One spoke was bent, and the cloth hung loose on one side. I expected him to laugh. Instead, he held the umbrella open and turned it slowly. “The frame is good,” he said. “Someone gave up too soon.” We worked together for an hour. He showed me how to bend the spoke back with two pairs of small pliers and how to stitch the loose cloth close to the old holes.`,
      `I used that umbrella for three winters. It never stood perfectly straight, and my friends teased me about its crooked edge. I did not mind. When the wind pulled one of my new repairs apart, I took it back to the balcony and tried again. Today the wooden box sits on my own desk. I still cannot mend everything, but I have stopped treating every broken object as rubbish. Some things simply need someone to look closely and give them time.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What was wrong with the red umbrella the narrator found?`,
        correct: `One spoke was bent and the cloth was loose on one side.`,
        wrong: [
          `Its wooden handle had been completely burnt.`,
          `All its spokes were missing and the cloth was new.`,
          `It had no cloth but the frame was perfect.`
        ],
        evidence: `One spoke was bent, and the cloth hung loose on one side.`,
        explain: `第二段直接描述红伞的损坏：一根伞骨弯了，一侧布面松垂；没有提木柄烧坏或伞骨全失。`,
        mistake: `把父亲说“The frame is good”理解为伞完全没坏，忽略 bent spoke 和 loose cloth。`
      },
      {
        role: 'main',
        stem: `What is the main lesson the narrator learned from the father?`,
        correct: `Broken things deserve close attention and time before being thrown away.`,
        wrong: [
          `Every object can be repaired perfectly with the right tools.`,
          `Neighbours should pay more for small repair jobs.`,
          `Old umbrellas are more valuable than new clocks and radios.`
        ],
        evidence: `Some things simply need someone to look closely and give them time.`,
        explain: `末句点明主旨：父亲教给“我”的不只是修伞手艺，而是先细看、给时间，不把破损之物直接当垃圾；文中明确说 cannot mend everything，不认为所有东西都能完美修好。`,
        mistake: `把“a thing with a little life left in it deserves another chance”绝对化为“所有东西都能修好”。`
      },
      {
        role: 'inference',
        stem: `Why did the narrator not mind the friends’ teasing about the umbrella?`,
        correct: `The umbrella was valuable to the narrator because of what it represented and could still do.`,
        wrong: [
          `The narrator had never noticed that the umbrella looked crooked.`,
          `The friends were actually praising the narrator’s repair skills.`,
          `The narrator planned to sell the umbrella to a collector.`
        ],
        evidence: `It never stood perfectly straight, and my friends teased me about its crooked edge. I did not mind.`,
        explain: `前文说“我”用了三个冬天、坏了仍愿意再修，最后把它和父亲的教导联系起来，可推知伞的外形不重要，重要的是它的用处和意义；文中没有否认伞歪、朋友称赞或卖伞。`,
        mistake: `只看到“teased”就认为朋友在恶意嘲笑，忽略后文“我”继续使用和珍惜的暗示。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 3, the word “crooked” is closest in meaning to ______.`,
        correct: `not straight`,
        wrong: [`brightly coloured`, `very light`, `carefully folded`],
        evidence: `It never stood perfectly straight, and my friends teased me about its crooked edge.`,
        explain: `前句说它从未完全笔直（never stood perfectly straight），朋友拿它的 crooked edge 开玩笑，可见 crooked 是“歪斜、不直”，不是颜色、轻重或折叠方式。`,
        mistake: `把 crooked 与“卷曲的布面”混为一谈，忽略它与 straight 的直接对照。`
      },
      {
        role: 'attitude',
        stem: `What is the narrator’s attitude toward the father’s way of repairing things?`,
        correct: `Admiring and grateful`,
        wrong: [`Embarrassed and resentful`, `Doubtful and mocking`, `Completely indifferent`],
        evidence: `Today the wooden box sits on my own desk.`,
        explain: `“我”保留父亲的工具箱、延续修伞和再尝试的习惯，并以“给它们时间”总结父亲的教导，态度是敬佩和感激，而非羞耻、怨恨或冷漠。`,
        mistake: `把儿时“expected him to laugh”的担心残留为成年后对父亲的不满，没有注意结尾的转变。`
      }
    ]
  },
  {
    topic: '养老院教手机课的小时',
    genre: '记叙文',
    text: [
      `I had agreed to help at the care home because the advertisement asked for “patient people who can repeat things”. I thought I was patient. Then I met Mr. Owen, who held his new phone at arm’s length as if it might bite him.`,
      `We spent the first visit doing nothing except turning it on and finding the home screen. He asked why the pictures on the screen moved when he did not touch them. I started to explain apps, notifications, and software updates. He looked tired. I stopped.`,
      `On my second visit, I brought a sheet with four large drawings: a green phone symbol, a blue camera, a red envelope, and a microphone. We matched each one to the screen. “So this is a doorbell for my daughter?” he asked, pointing at the green symbol. I said it was, and we called her. When she answered, he sat up straight. He did not need to understand the phone’s memory or its software. He needed to hear her voice.`,
      `At the end of the month, Mr. Owen made a call by himself while I was across the room. He looked up and nodded at me. I had gone there to teach an old man about technology. I left having learned something about what being helpful means. It is less about being the person who knows and more about finding the door the other person wants to open.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What did the narrator bring on the second visit?`,
        correct: `A sheet with four large drawings of phone symbols.`,
        wrong: [
          `A new phone with a larger screen.`,
          `A written guide to apps, notifications, and updates.`,
          `A recording of Mr. Owen’s daughter speaking.`
        ],
        evidence: `On my second visit, I brought a sheet with four large drawings: a green phone symbol, a blue camera, a red envelope, and a microphone.`,
        explain: `原文明确说第二次带去画有四个大图标的纸：绿色电话、蓝色相机、红色信封和麦克风，没有带新手机、软件说明书或录音。`,
        mistake: `把第一次尝试讲的 apps、notifications 误记成第二次带来的纸质指南。`
      },
      {
        role: 'main',
        stem: `What is the main point of the narrator’s story?`,
        correct: `Helping means starting from what the other person needs, not displaying what the helper knows.`,
        wrong: [
          `Older people cannot learn to use any modern technology.`,
          `A smartphone is useful only for making telephone calls.`,
          `Care-home staff should never repeat instructions to residents.`
        ],
        evidence: `It is less about being the person who knows and more about finding the door the other person wants to open.`,
        explain: `故事写“我”从急于讲技术术语，转为用图标帮欧文先生联系女儿，最后反思“帮助”是找到对方想开的门；他后来能自己打电话，故并非老人学不会或手机只能打电话。`,
        mistake: `把欧文先生第一次的困惑当成“老人学不会”的证据，忽略第二次图标引导下的成功。`
      },
      {
        role: 'inference',
        stem: `Why did Mr. Owen call the green phone symbol “a doorbell for my daughter”?`,
        correct: `He understood the symbol through his wish to contact his daughter.`,
        wrong: [
          `He believed the phone was a real doorbell fitted to his room.`,
          `He thought the green symbol could open the care home’s front door.`,
          `He wanted the narrator to remove the calling feature from the phone.`
        ],
        evidence: `“So this is a doorbell for my daughter?” he asked, pointing at the green symbol. I said it was, and we called her.`,
        explain: `他把绿色电话图标理解成能“按响”女儿那边的门铃，并立刻想到给她打电话；这是用熟悉的生活经验理解新图标，不是把手机当门禁，也不是要删掉通话功能。`,
        mistake: `只按字面理解“doorbell”，没有注意他指向的是绿色电话符号并随后给女儿打电话。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 1, the phrase “as if it might bite him” most nearly suggests that Mr. Owen ______.`,
        correct: `was nervous about handling the phone`,
        wrong: [`wanted to buy a phone that could speak`, `was angry with the narrator for visiting`, `had already used the phone for many years`],
        evidence: `Then I met Mr. Owen, who held his new phone at arm’s length as if it might bite him.`,
        explain: `把新手机伸到一臂之外，仿佛怕它咬人，是比喻他紧张、戒备、不敢靠近，不是真的以为手机会咬人，也不是愤怒或熟练。`,
        mistake: `忽略 as if 的比喻标志，误把“might bite”当成手机真的会咬人的事实。`
      },
      {
        role: 'attitude',
        stem: `How does the narrator look back on the first attempt to explain the phone?`,
        correct: `As a mistake caused by focusing too much on technical details.`,
        wrong: [
          `As a complete success that taught Mr. Owen everything.`,
          `As proof that Mr. Owen was unwilling to learn.`,
          `As an approach that should be repeated with more terms.`
        ],
        evidence: `I started to explain apps, notifications, and software updates. He looked tired. I stopped.`,
        explain: `“我”注意到对方累了便停止，并在第二个月改用大图标的办法；最后反思 helpful 的含义，可见回望第一次时带有自省，认为满口术语不是对方所需，而非自夸成功或责怪老人。`,
        mistake: `把“He looked tired”误读成“他拒绝学习”，忽略叙述者随后调整方法并反思。`
      }
    ]
  },
  {
    topic: '末班公交车上的口琴声',
    genre: '记叙文',
    text: [
      `The last bus from the hospital to my neighbourhood left at 11:20. I usually sat alone with my headphones on, but that night a man in a grey coat got on carrying a small case. At the next stop, the bus stopped for a long time. The driver got out to speak to a taxi parked across two spaces. Soon the driver was raising his voice, and the passengers began to whisper.`,
      `The man in grey opened his case. It held a harmonica. At first he played so softly that I was not sure I had heard it. Then a few people looked up and smiled. An old woman next to him began to tap her foot. When the driver returned, still angry, the tune had reached the back of the bus. He hesitated, then laughed and asked, “Is that ‘Red River Valley’?” The man nodded. The driver sat down and drove on.`,
      `We reached my stop ten minutes late. I thanked the man. He shrugged and said he played at the hospital for children twice a week. “You never know when a room needs a different sound,” he said. I have kept my headphones in my bag ever since, but I do not always put them on. Sometimes I leave a little space for whatever the journey brings.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `Why was the bus delayed at the next stop?`,
        correct: `The driver got out to speak to a taxi driver who had parked across two spaces.`,
        wrong: [
          `The man in grey was playing a harmonica for the passengers.`,
          `The old woman had lost her ticket and could not board.`,
          `The hospital had asked the bus to wait for more passengers.`
        ],
        evidence: `The driver got out to speak to a taxi parked across two spaces.`,
        explain: `延误源于出租车占了两个车位，司机下车交涉；口琴是等待期间发生的事，不是停车原因，文中也没提老妇人丢票或医院要求等客。`,
        mistake: `把后来吹口琴的情节当成车辆延误的原因，因果顺序读反。`
      },
      {
        role: 'main',
        stem: `What is the main message of the story?`,
        correct: `A small act of music can ease tension and open people to shared experience.`,
        wrong: [
          `Passengers should always complain when a bus is late.`,
          `Harmonica players should never perform in public.`,
          `Headphones are the best way to avoid strangers on a bus.`
        ],
        evidence: `When the driver returned, still angry, the tune had reached the back of the bus. He hesitated, then laughed and asked, “Is that ‘Red River Valley’?”`,
        explain: `口琴声让原本低声议论的乘客微笑、让愤怒的司机犹豫后笑出声，叙述者也从此不再总戴耳机，主题是音乐缓和气氛、打开人与人之间的空间。`,
        mistake: `只把口琴当成无关插曲，忽略它改变了司机和车厢气氛，也改变了叙述者的习惯。`
      },
      {
        role: 'inference',
        stem: `Why has the narrator kept the headphones in the bag but stopped always wearing them?`,
        correct: `The narrator still values private music but now stays open to what may happen on a journey.`,
        wrong: [
          `The headphones no longer work after that night.`,
          `The narrator now dislikes music and prefers recordings of the harmonica.`,
          `The narrator wants to play music publicly on every bus journey.`
        ],
        evidence: `Sometimes I leave a little space for whatever the journey brings.`,
        explain: `耳机仍在包里，只是不总戴上，末句说给旅途留一点空间，可推知仍需要私人音乐，却愿意对偶遇和共同体验保持开放；没有说耳机损坏或厌恶音乐。`,
        mistake: `把“kept my headphones”误读成“从未再用耳机”，或把不再总戴耳机理解为不再喜欢音乐。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 2, the word “hesitated” is closest in meaning to ______.`,
        correct: `paused before acting`,
        wrong: [`shouted even louder`, `began driving immediately`, `refused to listen`],
        evidence: `He hesitated, then laughed and asked, “Is that ‘Red River Valley’?”`,
        explain: `司机原本还在生气，听到曲子后先犹豫停顿，随后笑了并开口询问；hesitated 指短暂停顿、迟疑，不是更大声吼叫或立刻开车。`,
        mistake: `把 hesitated 理解成“拒绝”，忽略 then laughed and asked 表明他改变了情绪。`
      }
    ]
  },
  {
    topic: '旧货市场里的航海笔记本',
    genre: '记叙文',
    text: [
      `My aunt collects old photographs, so on a rainy Saturday I went with her to a market full of boxes and broken furniture. While she searched for pictures, I found a cloth-covered notebook at the bottom of a crate. Its first page was dated 3 April 1938 and began, “Left the harbour before the fog lifted.”`,
      `Most of the entries were short. They described the price of rope, a cook who could not make bread, and a cat that had learned to open the ship’s pantry. I read the notebook on the bus home, laughing at the cat and then stopping at an entry from June: “Wind from the south-west. We are farther from land than I have ever been.” There was no name inside the cover, only a drawing of a bird.`,
      `I wrote to the market seller, who said the crate had come from a house clearance and he did not know more. I took photographs of the notebook and posted them in a local history group. A week later, an old woman called me. She said the bird was her grandfather’s mark, and that he had kept accounts for a small fishing boat. She had never seen the notebook, but her mother had spoken of a diary lost when the family moved. We met at a café and looked through it together. She read lines aloud that I had passed over, and the ship became a place I could almost see.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `Where did the narrator find the notebook?`,
        correct: `At the bottom of a crate at a market.`,
        wrong: [
          `In the aunt’s collection of old photographs.`,
          `On a fishing boat that left the harbour in 1938.`,
          `In a local history group’s library.`
        ],
        evidence: `I found a cloth-covered notebook at the bottom of a crate.`,
        explain: `第二段前文说与姑妈去满是箱子和破家具的市场，叙述者在箱子底部找到布面笔记本；姑妈找的是旧照片，后来联系上的是老妇人和本地历史群。`,
        mistake: `把姑妈收藏的旧照片与叙述者发现的笔记本混为一体，误选在姑妈收藏中。`
      },
      {
        role: 'main',
        stem: `Which statement best describes the narrator’s experience with the notebook?`,
        correct: `An old ship’s notebook that connected the narrator with the family who had lost it.`,
        wrong: [
          `A lesson on how to identify rare birds along the north coast.`,
          `A history of the local market and the people who sell old furniture.`,
          `A scientific account of how fog affects small fishing boats.`
        ],
        evidence: `A week later, an old woman called me. She said the bird was her grandfather’s mark, and that he had kept accounts for a small fishing boat.`,
        explain: `文章从发现笔记本写起，经过读日记、联系卖家、发到历史群，到祖父的后代联系并共同阅读，核心是笔记本把陌生人与其家族记忆连接起来。`,
        mistake: `把日记里“不会做面包的厨师”“会开食品柜的猫”等趣事当作全文主旨，只见局部不见主线。`
      },
      {
        role: 'inference',
        stem: `How was the old woman able to identify the notebook’s owner?`,
        correct: `The bird drawing was a family mark she recognised.`,
        wrong: [
          `The notebook had the owner’s full name written on the cover.`,
          `The market seller had told her the exact address of the buyer.`,
          `She had seen the same notebook on the fishing boat as a child.`
        ],
        evidence: `She said the bird was her grandfather’s mark, and that he had kept accounts for a small fishing boat.`,
        explain: `老妇人凭封面上的鸟认出是祖父的标记，并补充祖父替一艘小渔船记账；原文明确说封面没有姓名，她也没见过笔记本，只是母亲提过搬家时遗失的日记。`,
        mistake: `没注意“There was no name inside the cover”，误以为她是凭姓名确认主人。`
      },
      {
        role: 'vocab',
        stem: `In the last paragraph, the phrase “passed over” is closest in meaning to ______.`,
        correct: `read quickly without paying much attention to`,
        wrong: [`translated into another language`, `copied out by hand`, `tore out of the notebook`],
        evidence: `She read lines aloud that I had passed over, and the ship became a place I could almost see.`,
        explain: `老妇人把叙述者“passed over”的句子朗读出来，随后船在想象中变得清晰，说明那些句子是叙述者初读时略过、没细想的；不是翻译、抄写或撕掉。`,
        mistake: `把 pass over 按字面理解成“从上方经过”，忽略她读的是“我”此前略过的内容。`
      },
      {
        role: 'attitude',
        stem: `How does the narrator’s attitude toward the notebook change?`,
        correct: `From amused curiosity to a deeper sense of connection with the ship and its family.`,
        wrong: [
          `From anger at the seller to complete distrust of the old woman.`,
          `From professional expertise to a decision to sell the notebook.`,
          `From fear of the sea to a wish to forget the diary.`
        ],
        evidence: `She read lines aloud that I had passed over, and the ship became a place I could almost see.`,
        explain: `起初“我”笑猫、好奇地读，后来老妇人读出被略过的句子，船在“我”脑中几乎可见，显示态度由觉得有趣的发现转向更深的情感联系；没有愤怒、卖书或恐惧。`,
        mistake: `忽略最后“the ship became a place I could almost see”的变化，仍用开头的“laughing”概括整个态度。`
      }
    ]
  },
  {
    topic: '失败的面包比赛',
    genre: '记叙文',
    text: [
      `The summer I turned seventeen, I entered the village bread contest with a loaf I had never made before. My neighbour Mrs. Hale, who had won the contest four times, gave me her recipe for a dark rye loaf. I followed it exactly, except that I used a packet of yeast I had kept in a warm cupboard since spring. I did not think yeast could be old.`,
      `On the morning of the contest, my dough rose for twenty minutes and then stopped. I put it in the oven anyway. The result was a heavy brick with a pale, sour centre. The judge, a baker from the next town, cut it in half and looked at the closed crumb. “Your oven is fine,” he said. “Your yeast was tired.” I felt my face go hot. Everyone could see what I had done.`,
      `Mrs. Hale did not tell me I should have known. She took a fresh packet from her bag and said, “We have two hours before judging closes.” We made a second dough together. This time I waited until it doubled and pressed it gently with a finger to see whether it sprang back. The second loaf was not beautiful, but it was light and had a good crust. It did not win. The judge gave it a small card that said “good recovery”.`,
      `I still have that card. It reminds me that being careful is not the same as being perfect, and that a mistake is often the beginning of a better question rather than the end of the attempt.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `Why did the first loaf fail?`,
        correct: `The yeast was too old to make the dough rise properly.`,
        wrong: [
          `The oven had stopped working before the contest.`,
          `The judge cut the loaf before it had cooled.`,
          `Mrs. Hale had given the narrator the wrong recipe.`
        ],
        evidence: `“Your oven is fine,” he said. “Your yeast was tired.”`,
        explain: `面团20分钟后就不再发起来，评委明确说烤箱没问题而是“酵母累了”；叙述者自己也想起那包酵母从春天起就放在温橱柜里。`,
        mistake: `被“heavy brick”误导为烤箱问题，忽略评委直接说“Your oven is fine”。`
      },
      {
        role: 'main',
        stem: `What is the main lesson of the bread-contest story?`,
        correct: `A mistake can be a useful starting point for asking better questions and trying again.`,
        wrong: [
          `Winning a contest is the only way to prove that one can bake.`,
          `Old yeast works faster if the dough is left in the oven.`,
          `Neighbours should not share their recipes with beginners.`
        ],
        evidence: `I still have that card. It reminds me that being careful is not the same as being perfect, and that a mistake is often the beginning of a better question rather than the end of the attempt.`,
        explain: `故事写第一次失败后，在 Mrs. Hale 帮助下重做、观察发酵并获“good recovery”卡片，最后明确点出错误可成为更好问题和再次尝试的起点；第二次并未获胜，故不是以夺冠证明能力。`,
        mistake: `看到“good recovery”卡就以为第二名或获胜，忽略“It did not win”。`
      },
      {
        role: 'inference',
        stem: `Why did the judge give the second loaf a card saying “good recovery”?`,
        correct: `He wanted to recognise the narrator’s effective response after the first failure.`,
        wrong: [
          `He believed the second loaf was the best bread in the village.`,
          `He wanted to apologise for saying the first oven was broken.`,
          `He had forgotten that the first loaf had failed.`
        ],
        evidence: `The second loaf was not beautiful, but it was light and had a good crust. It did not win. The judge gave it a small card that said “good recovery”.`,
        explain: `第二只面包没获胜，只是轻、有脆皮，卡片“good recovery”指从第一次失败中恢复得好、改正了发酵做法，并非赢得第一名、为烤箱误判道歉或忘记失败。`,
        mistake: `把“good recovery”理解成“最佳口感”，没有结合“It did not win”和前文失败。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 3, the phrase “sprang back” is closest in meaning to ______.`,
        correct: `returned quickly to its original shape`,
        wrong: [`rose far above the bowl`, `stayed flat under pressure`, `turned a darker colour`],
        evidence: `This time I waited until it doubled and pressed it gently with a finger to see whether it sprang back.`,
        explain: `用手指轻按发好的面团，看它是否“sprang back”，是检查面团是否恢复原来形状、发酵是否充分，不是继续长高、按后不回弹或变色。`,
        mistake: `把 spring back 按字面理解成“向后跳”，没有结合按压面团检查发酵的语境。`
      }
    ]
  },
  {
    topic: '推迟到校时间的争论',
    genre: '议论文',
    text: [
      `Many secondary schools begin lessons before eight in the morning. Supporters of an early start argue that it prepares students for working life and leaves the afternoon free for sport and other activities. These are reasonable aims. But they do not settle the question of when learning is most effective.`,
      `During adolescence, the body’s natural sleep rhythm shifts later. A student who cannot fall asleep until midnight may need to be awake again at six, losing two hours of rest night after night. Sleep researchers find that when school start times are moved later, attendance improves and students report less daytime sleepiness. Some schools also report fewer late arrivals. The gain is not unlimited: a change of ten minutes will do little. A shift of an hour, combined with earlier bedtimes, is more likely to matter.`,
      `Opponents worry about practical costs. Later starts may conflict with parents’ work schedules, school bus routes, and after-school jobs. These concerns deserve attention, but they are problems of arrangement rather than proof that early starts help learning. A later first lesson does not shorten the school day if the timetable is adjusted; it changes the order of the day. Schools should test such changes and report what happens. Until then, the burden of proof should be on those who begin lessons before the bodies in front of them are ready to learn.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What do sleep researchers find when school start times are moved later?`,
        correct: `Attendance improves and students report less daytime sleepiness.`,
        wrong: [
          `Students go to bed later and still lose two hours of sleep.`,
          `All schools no longer need afternoon sports.`,
          `Students’ natural sleep rhythms move earlier in adolescence.`
        ],
        evidence: `Sleep researchers find that when school start times are moved later, attendance improves and students report less daytime sleepiness.`,
        explain: `第二段直接给出研究结果：出勤改善，学生自报白天困倦减少；文中说青春期自然节律后移，不是提前，也没有说取消体育活动。`,
        mistake: `把“身体节律本来后移”读成“上学晚了会让节律后移”，混淆生理规律与干预结果。`
      },
      {
        role: 'main',
        stem: `What is the writer’s main argument?`,
        correct: `Later school starts deserve serious trial because adolescent sleep needs and learning may benefit.`,
        wrong: [
          `Schools should begin earlier so that students can finish sport before noon.`,
          `Parent work schedules make later starts impossible to consider.`,
          `Students should simply go to bed earlier instead of changing school hours.`
        ],
        evidence: `Until then, the burden of proof should be on those who begin lessons before the bodies in front of them are ready to learn.`,
        explain: `作者承认早起的合理目标，但用青春期睡眠规律和研究证据主张认真试行推迟到校，并认为实际困难是安排问题、可经测试解决；不是主张更早到校或将家长作息当成不可讨论的终点。`,
        mistake: `把开头“Supporters ... argue”误当作作者自己的立场，忽略后面的 But 转折。`
      },
      {
        role: 'inference',
        stem: `Why does the writer say that a ten-minute change “will do little”?`,
        correct: `A very small shift cannot give teenagers much of the sleep they are missing.`,
        wrong: [
          `Ten minutes is longer than the hour the writer recommends.`,
          `Students cannot notice any change in the length of a school day.`,
          `Only schools with buses are allowed to change their start times.`
        ],
        evidence: `The gain is not unlimited: a change of ten minutes will do little. A shift of an hour, combined with earlier bedtimes, is more likely to matter.`,
        explain: `前句说熬夜到午夜却要六点起床，少两小时休息，后句把十分钟与一小时的调整作对比，可见十分钟太短，补不回缺失的睡眠，而非比一小时更长或与校车资格相关。`,
        mistake: `漏掉前后句的“两小时睡眠缺口”和“一小时更可能有效”，误选十分钟更长。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 3, the phrase “burden of proof” is closest in meaning to ______.`,
        correct: `the responsibility to provide evidence`,
        wrong: [`the cost of repairing a school building`, `the duty to carry students’ bags`, `the number of studies already completed`],
        evidence: `Until then, the burden of proof should be on those who begin lessons before the bodies in front of them are ready to learn.`,
        explain: `作者说在试行并报告结果之前，应由主张早晨提前上课的人承担“burden of proof”，即拿出证据证明其对学习的必要性和效果，不是建筑修缮费、书包负担或研究数量。`,
        mistake: `把 proof 只和数学证明联系，没有看出这里在讨论“谁负举证责任”。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward the argument for early starts?`,
        correct: `Respectful of its aims but unconvinced by its conclusion.`,
        wrong: [
          `Completely dismissive of any concern about after-school activities.`,
          `Wholeheartedly in favour of starting before eight.`,
          `Uninterested in what sleep research shows.`
        ],
        evidence: `These are reasonable aims. But they do not settle the question of when learning is most effective.`,
        explain: `作者先称早起的活动安排与工作准备是 reasonable aims，随后用 But 指出它们不能回答学习何时最有效，显示尊重目标但不被说服；不是全盘否定或热心支持早到校。`,
        mistake: `看到作者说“reasonable aims”就认为作者支持早到校，忽略紧接着的 But。`
      }
    ]
  },
  {
    topic: '屏幕阅读与深度阅读',
    genre: '议论文',
    text: [
      `When a new reading tool appears, people often ask whether it will destroy careful reading. The arrival of the printed book worried some scholars, and so did television. Today the concern is aimed at screens. The question is worth taking seriously, but “screen” is too broad a category to answer it.`,
      `A phone screen encourages interruption: a message appears, a headline slides into view, and the reader’s attention divides. Yet the same phone can hold a long novel, and many readers have finished difficult books on it. Research that compares comprehension on paper and screens usually finds only small average differences. The bigger differences come from how the reading is organised. A reader who sets a goal, takes notes, and returns to a passage can read deeply on either surface. A paper reader who skims the openings of chapters is not practising deep reading merely because the pages are made of paper.`,
      `The real problem is not the tool alone but an environment designed to pull attention elsewhere. Schools can teach students to protect their attention by removing notifications, choosing a single task, and discussing what they have read. Publishers can design pages without constant prompts. These measures make more sense than telling young people that one surface is sacred and another is shallow. The future of deep reading depends less on paper versus pixels than on whether anyone is taught, and given time, to do it.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What does research comparing comprehension on paper and screens usually find?`,
        correct: `Only small average differences between the two.`,
        wrong: [
          `Paper readers always understand far more than screen readers.`,
          `Screen readers can never finish a difficult book.`,
          `Both groups have no attention problems at all.`
        ],
        evidence: `Research that compares comprehension on paper and screens usually finds only small average differences.`,
        explain: `第二段明确说研究通常只发现很小的平均差异；它没有说纸质总是远胜，也不否认屏幕可读完难书或注意会受干扰。`,
        mistake: `把作者对纸质和屏幕的中立比较误读成“研究证明纸质总是更好”。`
      },
      {
        role: 'main',
        stem: `What is the writer’s main point?`,
        correct: `Deep reading depends more on reading habits and environment than on paper or screen alone.`,
        wrong: [
          `Printed books were never threatened by any new reading technology.`,
          `Phones are unsuitable for reading any long or difficult text.`,
          `Schools should ban all notifications and return to printed books only.`
        ],
        evidence: `The future of deep reading depends less on paper versus pixels than on whether anyone is taught, and given time, to do it.`,
        explain: `文章承认手机容易打断注意，但用小说、研究差异和纸面略读的例子说明媒介并非唯一原因，最后归因于注意力训练和阅读环境；不是全盘否定屏幕或主张只读纸书。`,
        mistake: `把“phone screen encourages interruption”扩大成“手机不能读任何长书”，忽略同段 Yet 的转折。`
      },
      {
        role: 'inference',
        stem: `Why does the writer mention a paper reader who skims the openings of chapters?`,
        correct: `To show that deep reading depends on how one reads, not just on the material used.`,
        wrong: [
          `To prove that paper readers are always less serious than screen readers.`,
          `To argue that chapter openings should never be read quickly.`,
          `To recommend replacing paper books with screens in schools.`
        ],
        evidence: `A paper reader who skims the openings of chapters is not practising deep reading merely because the pages are made of paper.`,
        explain: `例子把“纸面”与“深度阅读”拆开：只是在纸上略读章节开头，也不能算深度阅读，说明方式比介质更关键；不是比较哪类读者更差，也不是禁止快速阅读。`,
        mistake: `把用来打破“纸质神话”的反例当作作者在贬低所有纸质读者。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 3, the word “sacred” is closest in meaning to ______.`,
        correct: `treated as too valuable to question`,
        wrong: [`too costly for most readers`, `completely digital`, `widely ignored`],
        evidence: `These measures make more sense than telling young people that one surface is sacred and another is shallow.`,
        explain: `sacred 在这里与 shallow 对比，指把一种阅读媒介奉为不可质疑、神圣优越，并非昂贵、数字化或被忽视；作者反对这种简单二分。`,
        mistake: `只记 sacred 的宗教义“神圣的”而不敢选“被奉为不可质疑”，或误以为在说价格。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward the claim that paper is inherently superior to screens?`,
        correct: `Skeptical`,
        wrong: [`Supportive`, `Nostalgic`, `Indifferent`],
        evidence: `These measures make more sense than telling young people that one surface is sacred and another is shallow.`,
        explain: `作者认为与其把一种媒介说成神圣、另一种说成浅薄，不如教注意力和阅读方法，显然对“纸天然高一等”持怀疑态度，而非支持、怀旧或漠不关心。`,
        mistake: `看到作者引用“paper versus pixels”就误以为作者站在纸质一边，忽略“make more sense than”。`
      }
    ]
  },
  {
    topic: '城市应为骑行者留出空间',
    genre: '议论文',
    text: [
      `City governments often announce new cycle lanes by counting the bicycles already on the road. This gets the order backwards. Most people do not avoid cycling because they prefer cars; they avoid it because a busy road without a protected space feels unsafe. Build a connected route, and the number of cyclists can rise.`,
      `The evidence is clearest where lanes are physically separated from traffic. Paint alone does not protect a child or an older rider from a turning lorry. A protected lane may reduce space for parking or one traffic lane, and those are real losses for some road users. But a street is not a private warehouse for parked cars. It is public space, and its value should include the journeys people make without driving. Shops sometimes fear that removing parking will reduce customers. Studies in several cities show that pedestrians and cyclists often spend more over a month than drivers who park once and walk a short distance.`,
      `None of this means every street should look the same. A quiet residential road may need only lower speed limits and signs. A major junction needs more careful design. What matters is that routes join up. A pretty lane that ends at a dangerous crossing will persuade few people to leave the car at home. Cycling policy should be judged by whether ordinary residents, not only confident athletes, can reach school, work, and the shops by a safe route.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `According to the writer, why do most people avoid cycling?`,
        correct: `They feel unsafe on busy roads without protected cycling space.`,
        wrong: [
          `They prefer driving cars in every situation.`,
          `They cannot afford the price of a bicycle.`,
          `They believe cycling is only for confident athletes.`
        ],
        evidence: `Most people do not avoid cycling because they prefer cars; they avoid it because a busy road without a protected space feels unsafe.`,
        explain: `原文直接否定“因为更喜欢汽车”，并说明主要原因是繁忙道路上缺少受保护的骑行空间、让人感觉不安全；没有提负担不起单车。`,
        mistake: `只读“prefer cars”就选了首选汽车，忽略前面的 do not avoid ... because。`
      },
      {
        role: 'main',
        stem: `What case does the writer build about city cycling?`,
        correct: `Cities should build connected, protected cycle routes that serve ordinary residents.`,
        wrong: [
          `Cycling should be discouraged until there are already many cyclists.`,
          `Every residential road must have the same kind of cycle lane.`,
          `Removing parking always benefits shops more than adding cycle lanes.`
        ],
        evidence: `Cycling policy should be judged by whether ordinary residents, not only confident athletes, can reach school, work, and the shops by a safe route.`,
        explain: `作者反对以现有骑行者数量决定是否修路，主张建设安全连通的路线，让普通居民能骑车上学、上班、购物；也明说并非每条街都一样，停车场研究只是回应商店担忧。`,
        mistake: `把“build a connected route，人数就会上升”误读成“先等人数上升再修路”。`
      },
      {
        role: 'inference',
        stem: `Why does the writer mention what pedestrians and cyclists spend over a month?`,
        correct: `To question the assumption that taking space from parked cars must hurt shops.`,
        wrong: [
          `To prove that drivers never visit local shops.`,
          `To argue that all parking should be made more expensive.`,
          `To show that shoppers should always travel on foot.`
        ],
        evidence: `Studies in several cities show that pedestrians and cyclists often spend more over a month than drivers who park once and walk a short distance.`,
        explain: `作者先提商家担忧取消车位会减少顾客，再引用研究说步行和骑行者在整月内常消费更多，是用证据回应这种担忧，不是一概说司机不消费、应涨价或强制步行。`,
        mistake: `把“often spend more”绝对化为“司机从不购物”，忽略 often 和研究的限定。`
      },
      {
        role: 'attitude',
        stem: `Which statement best reflects the writer’s view of cycle lanes marked only with paint?`,
        correct: `They are not enough to protect less confident riders from traffic.`,
        wrong: [
          `They are the best possible design for every road.`,
          `They are worse than having no road markings at all.`,
          `They matter only on quiet residential roads.`
        ],
        evidence: `Paint alone does not protect a child or an older rider from a turning lorry.`,
        explain: `作者明确说仅靠涂料线无法保护儿童或年长骑行者免受转弯卡车伤害，随后强调物理隔离的证据最清楚，可见对仅画线车道持“不够充分”的审慎态度；并非全盘否定或宣称所有路都该如此。`,
        mistake: `因为作者没有说“完全没用”，就选了“所有道路的最佳方案”，把有保留的质疑读成全力赞成。`
      }
    ]
  },
  {
    topic: '大学是否应强制志愿服务',
    genre: '议论文',
    text: [
      `Some universities require students to complete a number of volunteer hours before graduation. The intention is admirable: students should meet people outside campus and learn that their education carries responsibilities. But a requirement can produce the opposite of the habit it hopes to create.`,
      `When volunteering is compulsory, some students choose the easiest activity and attend only enough hours to be signed off. Others arrive without interest, and community partners spend time training people who will not return. This is not a reason to think students are selfish. It is a reason to notice what a rule rewards. If the reward is a signature, many students will learn to collect signatures.`,
      `A better plan is to offer a wide choice, connect service to a course where possible, and ask students to reflect on what they learned. A student who helps at a food bank can study how food waste is measured; a student who reads to children can examine how stories are chosen. The link gives the work meaning and prepares students to continue after the requirement ends. Universities should also listen to community organisations: a placement should meet a real need, not create extra paperwork.`,
      `Voluntary schemes with clear information and support may achieve more than a compulsory number. Before making service mandatory, a university should show that it can offer good placements and that students understand why they are there. Otherwise it may manufacture hours while losing the very commitment it set out to build.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `What problem can compulsory volunteering create according to the passage?`,
        correct: `Some students do the minimum to get a signature and do not return.`,
        wrong: [
          `Community partners refuse to train any student volunteers.`,
          `Students spend too many hours serving others and neglect their studies.`,
          `Universities cannot find enough courses about food waste.`
        ],
        evidence: `When volunteering is compulsory, some students choose the easiest activity and attend only enough hours to be signed off.`,
        explain: `第二段指出强制时有人挑最轻松的活动、只做够签字时长，机构还得培训不会再回来的人；文中没提学生因服务过多而荒废学业。`,
        mistake: `把“community partners spend time training”误读成机构拒绝培训志愿者。`
      },
      {
        role: 'main',
        stem: `What position does the writer take on compulsory volunteering?`,
        correct: `Compulsory volunteer hours may weaken commitment, so universities should build supported, meaningful service instead.`,
        wrong: [
          `Universities should give academic credit only to students who collect the most signatures.`,
          `Community organisations should stop accepting student volunteers.`,
          `Volunteering has no place in a university education.`
        ],
        evidence: `Voluntary schemes with clear information and support may achieve more than a compulsory number.`,
        explain: `作者肯定让学生接触社会、理解责任的初衷，却指出强制易导致凑时长；主张提供选择、与课程联系、重视反思和机构需求，用有支持的志愿方案替代单纯数字。`,
        mistake: `把作者对强制时长的批评误读成“完全反对大学生参加志愿服务”。`
      },
      {
        role: 'inference',
        stem: `Why does the writer give the examples of a food bank and reading to children?`,
        correct: `To show how linking service to academic study can make volunteering more meaningful.`,
        wrong: [
          `To prove that only these two kinds of volunteering are useful.`,
          `To recommend that all students work at a food bank.`,
          `To argue that volunteer work should never be discussed in class.`
        ],
        evidence: `A student who helps at a food bank can study how food waste is measured; a student who reads to children can examine how stories are chosen.`,
        explain: `作者在两个例子中把服务与课程内容相连，并紧接说这种联系 gives the work meaning、有助于要求结束后继续参与，不是限定只有两类活动或强制去食物银行。`,
        mistake: `把举例当成完整清单，误选“只有这两种志愿服务有用”。`
      },
      {
        role: 'vocab',
        stem: `In Paragraph 2, the phrase “signed off” is closest in meaning to ______.`,
        correct: `officially recorded as completed`,
        wrong: [`removed from the volunteer list`, `sent to a different campus`, `paid for their work in cash`],
        evidence: `When volunteering is compulsory, some students choose the easiest activity and attend only enough hours to be signed off.`,
        explain: `学生只做够时长以便被“signed off”，即由组织方签字确认时数完成、记入要求，而不是被除名、转校区或领现金。`,
        mistake: `把 sign 只理解成签名动作本身，忽略它在学时认定语境里是“正式确认完成”。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward making volunteer hours compulsory?`,
        correct: `Doubtful that it can build lasting commitment.`,
        wrong: [
          `Uncritically enthusiastic about its results.`,
          `Opposed to any university contact with community groups.`,
          `Indifferent to whether students continue serving.`
        ],
        evidence: `Otherwise it may manufacture hours while losing the very commitment it set out to build.`,
        explain: `作者承认初衷令人钦佩，却用“manufacture hours while losing the very commitment”警示强制可能反效果，态度是有保留的怀疑而非全盘反对服务或盲目赞成。`,
        mistake: `忽略作者肯定的 intention，误以为他反对大学与社区建立任何联系。`
      }
    ]
  },
  {
    topic: '人工智能写作工具与写作教学',
    genre: '议论文',
    text: [
      `Students now have tools that can produce a plausible essay in seconds. Some teachers respond by banning the tools. A ban is difficult to enforce, however, and it may teach students less about writing than about hiding their use. Others respond by accepting every machine-made paragraph as if effort no longer mattered. Both reactions miss a useful distinction: the value of a writing task depends on what the student is meant to practise.`,
      `If the task is to check whether a student can organise an argument under time pressure, a writing tool may remove the very difficulty being assessed. If the task is to revise a weak draft, the tool can be useful: it may suggest a clearer sentence, which the student then judges and changes. The teacher must make the purpose of the assignment clear. Students can then be asked to record their sources, explain a change they rejected, or compare their own version with a machine-generated one.`,
      `Writing instruction should not pretend that tools are neutral. A system trained on past text may repeat common assumptions and may sound confident when it is wrong. Students need practice checking claims, choosing evidence, and deciding what their own voice adds. Those abilities become more important, not less, when a machine can produce fluent sentences. The question is not whether to use such tools. It is whether the assignment still gives students something worth learning to do.`
    ],
    questions: [
      {
        role: 'detail',
        stem: `When might a writing tool remove the difficulty a teacher wants to assess?`,
        correct: `When the task tests whether a student can organise an argument under time pressure.`,
        wrong: [
          `When students use it to revise a weak draft and then judge the changes.`,
          `When students explain a suggested change that they decided to reject.`,
          `When students compare their own writing with a machine-generated paragraph.`
        ],
        evidence: `If the task is to check whether a student can organise an argument under time pressure, a writing tool may remove the very difficulty being assessed.`,
        explain: `第二段明确把限时组织论点列为可能被工具替做的任务；修改弱稿、解释拒绝的修改和比较版本则是作者建议可借助工具进行的学习活动。`,
        mistake: `把“工具可用于修改稿子”误套到“限时独立组织论点”的评估任务上。`
      },
      {
        role: 'main',
        stem: `What is the writer’s main point about writing tools?`,
        correct: `Their place in learning depends on the purpose of the assignment and how students use them.`,
        wrong: [
          `They should be banned because students cannot be trusted.`,
          `They make writing instruction unnecessary now that fluent text is easy.`,
          `They are neutral and always improve every kind of writing task.`
        ],
        evidence: `Both reactions miss a useful distinction: the value of a writing task depends on what the student is meant to practise.`,
        explain: `作者既反对一刀切禁用，也反对无条件接受，主张按任务目的区分能否使用，并要求学生记录来源、判断修改、核验机器内容，重点是作业是否仍有学习价值。`,
        mistake: `把作者批评“ban”误读为支持“接受一切机器生成段落”，忽略 Both reactions miss。`
      },
      {
        role: 'inference',
        stem: `Why does the writer warn that a system trained on past text may sound confident when wrong?`,
        correct: `Fluent output may make unexamined assumptions or errors seem reliable.`,
        wrong: [
          `Students are unable to read long sentences produced by a machine.`,
          `Past text never contains any useful evidence about writing.`,
          `Teachers can no longer mark essays without using a machine.`
        ],
        evidence: `A system trained on past text may repeat common assumptions and may sound confident when it is wrong.`,
        explain: `文中紧接说学生需要练习核查主张、选择证据、决定个人表达增加什么，可见担忧是工具的流畅与自信可能让偏见或错误显得可信，需要判断而非盲从；不是因长句难读或过去文本全无用。`,
        mistake: `把系统“may sound confident when it is wrong”误解为它只会输出明显乱语，忽略需要核验的隐蔽风险。`
      },
      {
        role: 'vocab',
        stem: `In the first sentence, the word “plausible” is closest in meaning to ______.`,
        correct: `seeming reasonable or believable`,
        wrong: [`impossible to read`, `copied from a student`, `carefully checked by a teacher`],
        evidence: `Students now have tools that can produce a plausible essay in seconds.`,
        explain: `工具能在几秒内写出一篇看起来像合理的文章，plausible 指表面上可信、说得通，并不等于经过核实或原创，因此后文才提醒核查。`,
        mistake: `把 plausible 理解成“已经被证实正确”，忽略它只是表面可信。`
      },
      {
        role: 'attitude',
        stem: `What is the writer’s attitude toward simply banning writing tools?`,
        correct: `Doubtful, because a ban is hard to enforce and may not teach real writing judgement.`,
        wrong: [
          `Enthusiastic, because it protects students from all errors.`,
          `Indifferent, because students will never use such tools anyway.`,
          `Completely opposed to any discussion of writing tools in class.`
        ],
        evidence: `A ban is difficult to enforce, however, and it may teach students less about writing than about hiding their use.`,
        explain: `作者用 however 指出禁令难执行，还可能只教学生隐藏使用，随后提出按任务目的设计作业，因此对单纯禁用持怀疑态度，而不是热情支持或漠不关心。`,
        mistake: `把作者对工具的审慎提醒误当成他主张课堂不许谈工具。`
      }
    ]
  }
]

const en2zhSingles = [
  {
    kp: '转折连词 but 与 must',
    source: `The workshop is free, but you must reserve a seat online.`,
    correct: `工作坊免费，但你必须在线预约座位。`,
    wrong: [
      `工作坊收费，但你必须在线预约座位。`,
      `工作坊免费，但你不必在线预约座位。`,
      `工作坊免费，但你必须在线购买工作坊。`
    ],
    why: `free 译“免费”，but 表转折，must 表“必须”，reserve a seat 是“预约座位”。其余项分别把免费改成收费、把必须改成不必、把预约座位曲解为购买工作坊。`
  },
  {
    kp: 'remain open 与 until 的时间边界',
    source: `The library will remain open until 8 p.m. on Thursdays.`,
    correct: `图书馆周四将开放至晚上八点。`,
    wrong: [
      `图书馆周四将在晚上八点开门。`,
      `图书馆周四将一直关闭到晚上八点。`,
      `图书馆只在周四晚上八点开放。`
    ],
    why: `remain open until 8 p.m. 指从原开放时间持续开放到晚上八点为止，不是八点才开门、一直关闭或只在八点那刻开放。`
  },
  {
    kp: 'if 条件句与 before 的先后',
    source: `Please hand in your form before Friday if you wish to join the trip.`,
    correct: `如果你想参加这次旅行，请在周五前交表。`,
    wrong: [
      `如果你参加了旅行，请在周五前交表。`,
      `请在周五前把表格交给旅行团。`,
      `如果你想参加旅行，请在周五之后交表。`
    ],
    why: `if 引出“想参加”的条件，before Friday 是“周五前”交表，hand in your form 是交表格。其余项把条件变成已参加、把交表对象改成旅行团，或把时间改成周五之后。`
  },
  {
    kp: 'not all 的部分否定',
    source: `Not all the rooms have a window facing the river.`,
    correct: `并非所有房间都有朝向河流的窗户。`,
    wrong: [
      `所有房间都没有朝向河流的窗户。`,
      `所有房间都有朝向河流的窗户。`,
      `没有房间有窗户，但都能看见河。`
    ],
    why: `not all 是部分否定，意为“不是全部”，即有些房间没有，但不能说“全部没有”或“全部都有”；原文也没说所有房间无窗。`
  },
  {
    kp: 'make it easier for sb to do',
    source: `The new bridge makes it easier for villagers to reach the market.`,
    correct: `新桥使村民去市场更方便了。`,
    wrong: [
      `村民建新桥是为了更方便地到达市场。`,
      `新桥让村民更愿意去市场。`,
      `新桥使市场更容易到达村民。`
    ],
    why: `make it easier for sb to do 表示“使某人做某事更容易”，动作是村民到达市场；不是村民建桥的目的、不是“更愿意”，也不是市场到村民。`
  },
  {
    kp: 'because 因果与 too few',
    source: `The class was cancelled because too few students had signed up.`,
    correct: `因为报名人数太少，这门课被取消了。`,
    wrong: [
      `因为取消的课程太少，学生们都报名了。`,
      `尽管报名人数很少，这门课还是取消了。`,
      `这门课取消了，因为太多学生报了名。`
    ],
    why: `because 引出原因：报名学生太少；主句是课程被取消。其余项倒置主从句、把 because 改成让步，或把 too few 改成太多。`
  },
  {
    kp: 'at no extra cost 与 replace',
    source: `The shop will replace the battery at no extra cost.`,
    correct: `商店将免费更换电池。`,
    wrong: [
      `商店将更换电池，但要收取额外费用。`,
      `商店将免费更换整部手机。`,
      `商店将免费出售电池，不负责安装。`
    ],
    why: `at no extra cost 是“不另收费”，replace the battery 是更换电池而非手机，也不是只卖不装；其余项在收费、对象或动作上增加、改变信息。`
  },
  {
    kp: 'any 与 but must',
    source: `You can return the book to any branch, but you must bring the receipt.`,
    correct: `你可以把书还到任何分馆，但必须带上收据。`,
    wrong: [
      `你可以把任何分馆的书带回家，但要有收据。`,
      `你可以把收据还给任何分馆，但必须带上书。`,
      `你可以把书还到任何分馆，但不必带收据。`
    ],
    why: `return the book 指还书，any branch 指任何分馆，bring the receipt 指带收据。其余项把书和收据的角色对调，或把 must 变成不必。`
  },
  {
    kp: 'before 从句的主语与先后',
    source: `The volunteers painted the fence before the children arrived.`,
    correct: `志愿者们在孩子们到达之前把篱笆刷了漆。`,
    wrong: [
      `孩子们到达之前，志愿者们让孩子们给篱笆刷漆。`,
      `孩子们到达后，志愿者们给篱笆刷了漆。`,
      `志愿者们到达之前，孩子们把篱笆刷了漆。`
    ],
    why: `动作主体是 volunteers，被刷的是 fence，时间在 children arrived 之前；其余项换了动作执行者，或把 before 译成之后。`
  },
  {
    kp: 'not...but... 强调结构',
    source: `It is not the price but the quality that matters most to us.`,
    correct: `对我们来说，最重要的不是价格，而是质量。`,
    wrong: [
      `对我们来说，价格和质量都不重要。`,
      `对我们来说，最重要的是价格而不是质量。`,
      `对我们来说，价格和质量最重要。`
    ],
    why: `not A but B 是“不是 A，而是 B”，强调 quality 最重要。其余项或把两者都说成不重要，或对调价格与质量，或抹掉对比重点。`
  },
  {
    kp: 'so...that... 结果状语',
    source: `He spoke so quietly that only the people in the front row heard him.`,
    correct: `他说话声音很轻，只有前排的人听见了。`,
    wrong: [
      `他说话声音很大，但只有前排的人听见了他。`,
      `他说话声音很轻，但前排的人都听不见他。`,
      `只有他前排的人小声说话，别人听见了。`
    ],
    why: `so quietly 是“声音如此轻”，that 引出结果“只有前排听见”。其余项把轻声改大声、把听见改听不见，或把动作主体和对象颠倒。`
  },
  {
    kp: '被动语态 connected by',
    source: `The two towns are connected by a new railway line.`,
    correct: `这两个城镇由一条新铁路连接起来。`,
    wrong: [
      `这两个城镇连接了一条新铁路。`,
      `一条新铁路把两个城镇分开了。`,
      `这两个城镇连接着两条新铁路。`
    ],
    why: `are connected by 表示城镇被一条新铁路连接，铁路是连接手段；其余项主宾关系错误、把连接说成分开，或把一条改成两条。`
  },
  {
    kp: '现在完成时与 leave...at',
    source: `If you have finished the form, please leave it at the front desk.`,
    correct: `如果你已经填完表格，请把它留在前台。`,
    wrong: [
      `如果你要填表格，请从前台领取。`,
      `如果你填完了表格，请把前台留在那里。`,
      `虽然你已经填完表格，请不要把它留在前台。`
    ],
    why: `have finished 表已经完成，leave it at the front desk 指把表留在前台；其余项把完成改成将要填、把表与前台颠倒，或把条件改成让步并否定动作。`
  },
  {
    kp: 'so 与 instead 的逻辑',
    source: `The cafe is closed on Mondays, so we will meet on Tuesday instead.`,
    correct: `咖啡馆周一不营业，所以我们改在周二见面。`,
    wrong: [
      `咖啡馆周二不营业，所以我们改到周一见面。`,
      `咖啡馆周一营业，因此我们周二不去见面。`,
      `咖啡馆周一不营业，因此我们周二仍去那里，但不见面。`
    ],
    why: `周一 closed 是原因，instead 表示改到周二见面。其余项把周一、周二对调，把不营业改营业，或保留不营业却仍说去那里。`
  },
  {
    kp: 'does not guarantee 与 may help',
    source: `Completing the course does not guarantee a job, but it may help you prepare for one.`,
    correct: `完成这门课程并不保证能找到工作，但可能有助于你为此做准备。`,
    wrong: [
      `完成这门课程保证能找到工作，虽然可能没有帮助。`,
      `找到工作并不需要完成课程，但可能有助于你为课程做准备。`,
      `完成课程既不能保证工作，也完全无助于准备。`
    ],
    why: `does not guarantee 是“不保证”，may help 是“可能有助于”，help 的对象是找工作准备。其余项或说保证找到、或交换工作与课程、或否定可能帮助。`
  },
  {
    kp: 'be blocked by 与 have to turn back',
    source: `The road was blocked by fallen trees, so we had to turn back.`,
    correct: `道路被倒下的树堵住了，所以我们不得不折返。`,
    wrong: [
      `倒下的树被道路堵住了，所以我们只好继续前进。`,
      `道路堵住了倒下的树，因此我们不必折返。`,
      `道路被倒下的树堵住了，因此我们才能继续向前。`
    ],
    why: `道路是受事者，倒树是施事者；have to turn back 是不得不返回。其余项颠倒施受关系、把不得不改成不必，或把折返改成前进。`
  },
  {
    kp: '现在完成时与 for 加时间段',
    source: `She has worked at the plant for ten years, and now she trains new staff.`,
    correct: `她已在这家工厂工作十年，现在负责培训新员工。`,
    wrong: [
      `她十年前离开这家工厂，现在正接受新员工培训。`,
      `她将在这家工厂工作十年，现在正培训新员工。`,
      `她在这家工厂工作了十年，现在成为了一名新员工。`
    ],
    why: `has worked ... for ten years 表示持续至今的十年，now 表目前负责培训新员工。其余项把持续说成离开、把已完成说成将来，或把培训者说成新人。`
  },
  {
    kp: 'put off 与 because 原因',
    source: `The meeting was put off until next week because the manager was ill.`,
    correct: `由于经理生病，会议推迟到了下周。`,
    wrong: [
      `由于会议推迟，经理下周才会生病。`,
      `经理因病取消了会议，下周再病。`,
      `由于经理生病，会议提前到了下周。`
    ],
    why: `put off until next week 是推迟到下周，because 引出经理生病这一原因。其余项颠倒因果、把推迟改成取消，或把推迟改成提前。`
  },
  {
    kp: 'how 从句与 save 的双宾语',
    source: `A small change in how we dry clothes can save a family a lot of electricity.`,
    correct: `我们烘干衣服的方式若稍作改变，就能为一个家庭节省大量电。`,
    wrong: [
      `一个家庭的大量电费来自烘干衣服时的小变化。`,
      `只要我们把衣服烘干得慢一点，就会多消耗很多电。`,
      `电器的微小变化可以为烘干衣服的家庭节省许多水。`
    ],
    why: `how we dry clothes 是“烘干方式”，save a family a lot of electricity 是“替家庭省大量电”。其余项把省电变成耗电、把 electricity 换成水，或把改变烘干方式曲解为电费来源。`
  },
  {
    kp: 'may 表许可与转折',
    source: `The notice says visitors may take photos, but they may not use a flash.`,
    correct: `告示上说，参观者可以拍照，但不得使用闪光灯。`,
    wrong: [
      `告示上说，参观者可以开闪光灯，但不得拍照。`,
      `告示上说，参观者既不可以拍照，也不可以开闪光灯。`,
      `告示上说，参观者只有开闪光灯时才能拍照。`
    ],
    why: `may take photos 表允许拍照，may not use a flash 表禁止闪光灯，but 连接两项相反许可。其余项对调拍照与闪光灯、把两者都变成禁止，或添加“只有……才”的条件。`
  },
  {
    kp: '动名词作主语与 help sb do',
    source: `Keeping a diary in English has helped me notice the phrases I use most.`,
    correct: `用英语写日记帮助我注意到自己最常用的短语。`,
    wrong: [
      `坚持用英语写日记，使我注意不到自己常用哪些短语。`,
      `英语日记最常帮助我记录自己用过的短语本。`,
      `我注意到自己最常用的短语已经帮助我用英语写日记。`
    ],
    why: `Keeping a diary in English 是主语，help me notice 表帮助我注意到，the phrases I use most 是“我最常用的短语”。其余项把 notice 变否定、把短语变成短语本，或颠倒帮助者与受益者。`
  },
  {
    kp: '比较级 longer than expected 与 but',
    source: `The repair took longer than expected, but the shop did not raise the price.`,
    correct: `修理花的时间比预期更长，但商店没有提高价格。`,
    wrong: [
      `修理时间比预期短，但商店提高了价格。`,
      `商店预计修理会更久，于是没有涨价。`,
      `修理花了更长时间，所以商店因此没有报价。`
    ],
    why: `longer than expected 是比预期久，but 后 did not raise the price 是没有涨价。其余项同时把两分句说反，或把 but 的转折改成因果、把 raise the price 与报价混淆。`
  },
  {
    kp: 'advise sb to do 与 even on',
    source: `Our guide advised us to carry water even on short walks.`,
    correct: `我们的向导建议我们即使短途步行也要带水。`,
    wrong: [
      `我们的向导建议我们只在短途步行时带水。`,
      `我们的向导建议短途步行时不要带水。`,
      `我们的向导建议水只用来应付短途步行。`
    ],
    why: `advise us to carry water 是建议带水，even on short walks 是“即使短途也”。其余项把 even 改成 only、把带水变不要带水，或把句子重心移到水的用途而漏掉建议。`
  },
  {
    kp: 'by the end of 与过去完成时',
    source: `By the end of the month, the team had collected more than 2,000 books for the school.`,
    correct: `到月底时，这个团队已经为学校募集了两千多本书。`,
    wrong: [
      `月底之前，这个团队打算为学校募集两千多本书。`,
      `到月底时，学校已经为团队募集了两千多个书架。`,
      `到这个月底，团队才准备去收集两千多本书。`
    ],
    why: `had collected 表到过去某时点已完成，more than 2,000 books 是两千多本书，for the school 表受益者。其余项把已完成改打算、把团队和学校交换，或把书改成书架。`
  },
  {
    kp: 'what 主语从句与 not...but',
    source: `What surprised the visitors most was not the size of the hall, but its quietness.`,
    correct: `最让参观者吃惊的不是大厅的大小，而是它的安静。`,
    wrong: [
      `最让参观者吃惊的是大厅的大小和安静。`,
      `大厅的安静最让参观者吃惊，而不是它的大小。`,
      `参观者最惊讶的是安静的大厅并不大。`
    ],
    why: `What surprised ... most 是主语从句，not A but B 强调 quietness 而非 size。其余项把两者并列、把强调重点对调，或另造“安静的大厅并不大”这一原文没有的意思。`
  }
]

const zh2enSingles = [
  {
    kp: 'by 加时间点与 return...to',
    source: `请把这本书还给图书馆，最迟不要超过周五。`,
    correct: `Please return this book to the library by Friday at the latest.`,
    wrong: [
      `Please return this book to the library until Friday at the latest.`,
      `Please borrow this book from the library by Friday at the latest.`,
      `Please return this book to the library by Friday at latest.`
    ],
    why: `“在周五前”的截止期限用 by Friday，at the latest 是“最迟”；还给图书馆是 return ... to，不是 borrow ... from。其余项误用 until、把还书说成借书，或漏掉固定短语中的 the。`
  },
  {
    kp: '一般过去时被动与 still in use',
    source: `这座桥建于一百多年前，如今仍在使用。`,
    correct: `The bridge was built more than a hundred years ago and is still in use.`,
    wrong: [
      `The bridge built more than a hundred years ago and is still in use.`,
      `The bridge was built more than a hundred years ago and is still using.`,
      `The bridge is built more than a hundred years ago and is still in use.`
    ],
    why: `桥是“被建造”，且时间是过去，需 was built；still in use 是“仍在使用中”。其余项缺谓语助动词、误用主动 using，或把过去被动写成现在被动。`
  },
  {
    kp: 'suggest 加 that 从句与虚拟语气',
    source: `我建议你提前订票，以确保有座位。`,
    correct: `I suggest that you book your ticket in advance to make sure you have a seat.`,
    wrong: [
      `I suggest you to book your ticket in advance to make sure you have a seat.`,
      `I suggest that you booking your ticket in advance to make sure you have a seat.`,
      `I advise you booking your ticket in advance to make sure you have a seat.`
    ],
    why: `suggest 后接 that 从句时用 (should) book，不能写成 suggest sb to do；advise 要用 advise sb to do。“提前”是 in advance，“确保”是 make sure。其余项均违反固定句型。`
  },
  {
    kp: 'not...until 与过去完成时',
    source: `他直到做完作业才打开电视。`,
    correct: `He did not turn on the TV until he had finished his homework.`,
    wrong: [
      `He turned on the TV until he finished his homework.`,
      `Not until he finished his homework he turned on the TV.`,
      `He did not turn on the TV until he finishes his homework.`
    ],
    why: `“直到……才”用 not ... until；“做完作业”发生在打开电视之前，用过去完成时 had finished。其余项误用肯定式、倒装句缺少 did 的主句倒装，或时态不一致。`
  },
  {
    kp: 'be worth doing 固定搭配',
    source: `这本书值得一读。`,
    correct: `This book is worth reading.`,
    wrong: [
      `This book is worth to read.`,
      `This book is worthy reading.`,
      `This book is worth being read.`
    ],
    why: `be worth doing 是固定结构，主动形式表被动意义，后接动名词 reading。其余项误用不定式、worthy 后缺 of，或把 worth doing 错写成被动 being read。`
  },
  {
    kp: 'so...that... 结果状语',
    source: `她太累了，走不完剩下的路。`,
    correct: `She was so tired that she could not finish the remaining walk.`,
    wrong: [
      `She was too tired that she could not finish the remaining walk.`,
      `She was so tired to finish the remaining walk.`,
      `She was such tired that she could not finish the remaining walk.`
    ],
    why: `so 修饰形容词 tired，后接 that 引导结果从句；too 应搭配 to do，such 修饰名词而非直接修饰 tired。其余项分别混用 too...that、so...to 和 such...that。`
  },
  {
    kp: 'only 加状语置于句首的部分倒装',
    source: `只有坚持每天练习，你才能取得进步。`,
    correct: `Only by practising every day can you make progress.`,
    wrong: [
      `Only you practise every day, you can make progress.`,
      `Only by practise every day can you make progress.`,
      `Only by practising every day you can make progress.`
    ],
    why: `only 加方式状语 by practising every day 置于句首，主句要部分倒装 can you；介词 by 后接动名词 practising。其余项或缺倒装、或动词形式错误、或用 you practise 当条件从句。`
  },
  {
    kp: 'because 原因从句与时态一致',
    source: `他昨天没来开会，因为他必须照顾生病的母亲。`,
    correct: `He did not come to the meeting yesterday because he had to look after his sick mother.`,
    wrong: [
      `He did not come to the meeting yesterday because he must look after his sick mother.`,
      `He did not come to the meeting yesterday because he had to look at his sick mother.`,
      `He did not come to the meeting yesterday, so he had to look after his sick mother.`
    ],
    why: `过去语境中“必须”用 had to，look after 是“照顾”，because 引出没来开会的原因。其余项时态不合、把 look after 误作 look at，或把因果倒置成 so。`
  },
  {
    kp: '最高级与现在完成时',
    source: `这本小说是我读过的最有趣的一本。`,
    correct: `This novel is the most interesting one I have ever read.`,
    wrong: [
      `This novel is the most interesting one that I have ever read it.`,
      `This novel is the most interesting one I have never read.`,
      `This novel is more interesting one I have ever read.`
    ],
    why: `“我读过的最有趣的一本”用最高级 the most interesting one 加现在完成时 I have ever read，先行词在从句中作 read 的宾语，不能再加 it；never 与句意相反，more 缺最高级。`
  },
  {
    kp: 'in front of 与 newly opened 的位置',
    source: `图书馆前面的那栋建筑是一家新开的医院。`,
    correct: `The building in front of the library is a newly opened hospital.`,
    wrong: [
      `The building in the front of the library is a newly opened hospital.`,
      `The building front of the library is a new opened hospital.`,
      `The building in front of the library is a newly open hospital.`
    ],
    why: `in front of 指“在……外部的前面”，in the front of 是内部前部；newly opened 是“新开的”。其余项误加 the、漏掉 in，或用 newly open 代替 newly opened。`
  },
  {
    kp: 'as long as 条件句的时态',
    source: `只要天气允许，我们就去爬山。`,
    correct: `We will go hiking as long as the weather permits.`,
    wrong: [
      `We will go hiking as long as the weather will permit.`,
      `We will go hiking as long as the weather permitting.`,
      `We go hiking as long as the weather will permit.`
    ],
    why: `as long as 引导条件状语从句，主句用将来时 will go 时从句用一般现在时 permits，不能用 will 或分词 permitting；主句也不宜用一般现在 go。`
  },
  {
    kp: '宾语从句的时态呼应',
    source: `他没告诉我他要离开。`,
    correct: `He did not tell me that he was leaving.`,
    wrong: [
      `He did not tell me that he would leaving.`,
      `He did not tell me that he leaves.`,
      `He did not tell me that he will leaving.`
    ],
    why: `主句 did not tell 是过去时，宾语从句表将来中的过去，用 was leaving；would 后须接动词原形，leaves 时态不呼应，will leaving 形式错误。`
  },
  {
    kp: 'the number of 的主谓一致与比较',
    source: `我们班的学生人数比去年多。`,
    correct: `The number of students in our class is larger than it was last year.`,
    wrong: [
      `The number of students in our class are larger than it was last year.`,
      `A number of students in our class is larger than it was last year.`,
      `The number of students in our class is more larger than it was last year.`
    ],
    why: `the number of 指“学生人数”，中心词 number 为单数，谓语用 is；比较对象是去年的人数，用 it was last year。a number of 指“许多”，more larger 重复比较级。`
  },
  {
    kp: 'spend time doing 与 take',
    source: `他每天花一小时读英语报纸。`,
    correct: `He spends an hour reading English newspapers every day.`,
    wrong: [
      `He spends an hour to read English newspapers every day.`,
      `He takes an hour reading English newspapers every day.`,
      `He costs an hour reading English newspapers every day.`
    ],
    why: `人作主语“花时间做某事”用 spend time (in) doing；takes 的主语通常是事或 it，cost 的主语通常是物且不接时间加 doing。其余项搭配不成立。`
  },
  {
    kp: '现在分词作状语与 excited',
    source: `听到这个消息，我们都很兴奋。`,
    correct: `Hearing the news, we were all excited.`,
    wrong: [
      `Heard the news, we were all excited.`,
      `Hear the news, we were all excited.`,
      `Hearing the news, all of us were exciting.`
    ],
    why: `we 与 hear 是主动关系，用现在分词 Hearing 作状语；“人感到兴奋”用 excited，exciting 描述令别人兴奋的事物。其余项误用过去分词、动词原形或 -ing 形容词。`
  },
  {
    kp: 'be used to doing 与 worry about doing',
    source: `他习惯早起，所以从不担心迟到。`,
    correct: `He is used to getting up early, so he never worries about being late.`,
    wrong: [
      `He is used to get up early, so he never worries about being late.`,
      `He used to getting up early, so he never worries about being late.`,
      `He is used to getting up early, so he never worries about be late.`
    ],
    why: `be used to 中 to 是介词，后接动名词 getting；“担心做某事”是 worry about doing，故用 being late。used to do 指过去常常，不符合“习惯”；about 后不能用 be。`
  },
  {
    kp: '与过去事实相反的虚拟语气',
    source: `如果你早点出发，就不会错过第一班公交车。`,
    correct: `If you had left earlier, you would not have missed the first bus.`,
    wrong: [
      `If you left earlier, you would not have missed the first bus.`,
      `If you had left earlier, you would not miss the first bus.`,
      `If you leave earlier, you would not have missed the first bus.`
    ],
    why: `与过去事实相反：if 从句用 had left，主句用 would not have missed，两侧都须完成式。其余项一侧用一般过去时或一般现在时，或主句用一般现在时，都破坏虚拟条件的一致。`
  },
  {
    kp: 'should be done 与 hand in',
    source: `报告应该在周五之前交。`,
    correct: `The report should be handed in before Friday.`,
    wrong: [
      `The report should hand in before Friday.`,
      `The report should be handed in until Friday.`,
      `The report should handed in before Friday.`
    ],
    why: `报告是“被上交”，should be handed in 是被动语态；deadline 前用 before Friday。其余项用主动语态、把 before 误作 until，或漏掉 be。`
  },
  {
    kp: 'would rather do...than do',
    source: `我宁愿在家看书，也不愿去参加那个聚会。`,
    correct: `I would rather read at home than go to that party.`,
    wrong: [
      `I would rather reading at home than going to that party.`,
      `I would rather to read at home than to go to that party.`,
      `I would rather read at home than going to that party.`
    ],
    why: `would rather do A than do B 是固定结构，rather 和 than 后都接动词原形 read、go。其余项误用动名词或不定式，破坏了前后平行结构。`
  },
  {
    kp: '地点状语提前的全部倒装',
    source: `桌子上放着一本翻开的地图册。`,
    correct: `On the table lies an open atlas.`,
    wrong: [
      `On the table lied an open atlas.`,
      `On the table lie an open atlas.`,
      `On the table is an open atlas lies.`
    ],
    why: `地点状语置于句首且主语为 an open atlas，常用完全倒装，谓语与单数主语一致用 lies；lied 是“说谎”的过去式，lie 与单数主语不一致，双谓语 is...lies 更不成立。`
  },
  {
    kp: 'advise sb to do 与 delay doing',
    source: `他建议我们推迟决定，等收集到更多信息再说。`,
    correct: `He advised us to delay making a decision until we had gathered more information.`,
    wrong: [
      `He advised us putting off our decision until we had gathered more information.`,
      `He suggested us to put off our decision until we had gathered more information.`,
      `He advised us to delay making a decision until we will gather more information.`
    ],
    why: `advise sb to do 是固定搭配，delay 后接动名词 making；“等收集到”是在决定之前完成，用 had gathered；suggest 不能接 sb to do，until 从句也不宜用 will。`
  },
  {
    kp: '现在分词作后置定语',
    source: `坐在窗边的那个女孩是我们新来的班长。`,
    correct: `The girl sitting by the window is our new class monitor.`,
    wrong: [
      `The girl sat by the window is our new class monitor.`,
      `The girl sits by the window is our new class monitor.`,
      `The girl who sitting by the window is our new class monitor.`
    ],
    why: `girl 与 sit 是主动关系，用现在分词 sitting 作后置定语，句子谓语是 is；其余项用过去式 sat 或限定动词 sits 造成双谓语，或定语从句缺 be 动词。`
  },
  {
    kp: 'whatever 引导让步状语从句',
    source: `无论遇到什么困难，我们都不应该放弃。`,
    correct: `Whatever difficulties we may meet, we should never give up.`,
    wrong: [
      `Whatever difficulties we meet may, we should never give up.`,
      `Whatever difficulties may we meet, we should never give up.`,
      `Whatever difficulties we may meet, we should never give up it.`
    ],
    why: `Whatever 引导让步从句时用陈述语序 we may meet，give up 是不及物短语，不接 it 指代“放弃”。其余项语序倒置成疑问式，或多余加 it。`
  },
  {
    kp: '间接引语中的过去完成时',
    source: `他告诉我，他以前从没想过自己能跑完一场马拉松。`,
    correct: `He told me that he had never thought he could finish a marathon.`,
    wrong: [
      `He told me that he has never thought he could finish a marathon.`,
      `He told me that he had never thought he can finish a marathon.`,
      `He told me that he had never thought he could finishing a marathon.`
    ],
    why: `主句 told 为过去时，“以前从没想过”在其前用过去完成时 had never thought；could 后接动词原形 finish；其余项时态不呼应、can 与过去语境不符，或 could 后误用 -ing。`
  },
  {
    kp: '非限制性定语从句 which',
    source: `这座城市的公共交通正在改善，这对居民来说是个好消息。`,
    correct: `Public transport in this city is improving, which is good news for residents.`,
    wrong: [
      `Public transport in this city is improving, that is good news for residents.`,
      `Public transport in this city is improving, it is good news for residents.`,
      `Public transport in this city is improving, which are good news for residents.`
    ],
    why: `逗号后指代整个主句内容，用非限制性定语从句 which is good news；非限制性定语从句不能用 that，也不能只用逗号连接两个句子（comma splice），且 which 指代整体作单数，is 与 are 要一致。`
  }
]

const en2zhMulti = [
  {
    kp: '图书馆规则（双句）',
    s1: `The reading room opens at nine in the morning on weekdays.`,
    s2: `Food and drink are not allowed in the reading room.`,
    r1: `阅览室工作日上午九点开放。`,
    w1: `阅览室工作日晚上九点开放。`,
    r2: `阅览室内不允许饮食。`,
    w2: `阅览室内只允许喝饮料。`,
    why: `第①句的 at nine 指上午九点而非晚上；第②句 not allowed 禁止食物和饮料，不是只允许饮料。`
  },
  {
    kp: '通知中的时间与地点（双句）',
    s1: `The talk will be held in Room 204 at 3 p.m.`,
    s2: `Please arrive ten minutes before the talk begins.`,
    r1: `讲座将于下午三点在204室举行。`,
    w1: `讲座将于上午三点在204室举行。`,
    r2: `请在讲座开始前十分钟到达。`,
    w2: `请在讲座开始后十分钟到达。`,
    why: `3 p.m. 是下午三点而非上午；before 是开始前，不是开始后。`
  },
  {
    kp: '博物馆参观规定（双句）',
    s1: `Visitors may take photographs without flash.`,
    s2: `Large bags should be left at the desk.`,
    r1: `参观者可以不用闪光灯拍照。`,
    w1: `参观者必须关闭相机，不得拍照。`,
    r2: `大包应寄存在服务台。`,
    w2: `大包应放在展览厅内。`,
    why: `without flash 是“不用闪光灯”而非禁止拍照；leave ... at the desk 是寄存在服务台，不是带进展厅。`
  },
  {
    kp: '环保提示（双句）',
    s1: `Turn off the tap while brushing your teeth.`,
    s2: `Reusable bags reduce plastic waste.`,
    r1: `刷牙时请关掉水龙头。`,
    w1: `刷牙时请把水龙头开得更大。`,
    r2: `重复使用的袋子可以减少塑料垃圾。`,
    w2: `一次性袋子能减少塑料垃圾。`,
    why: `turn off 是关掉而非开大；reusable 是“可重复使用”，不是一次性。`
  },
  {
    kp: '课程邮件（双句）',
    s1: `The first class has been moved to Wednesday.`,
    s2: `Bring the workbook to every class.`,
    r1: `第一节课已改到周三。`,
    w1: `第一节课已经被取消了。`,
    r2: `每节课都要带练习册。`,
    w2: `只有第一节课要带练习册。`,
    why: `moved to Wednesday 是改期，不是取消；every class 是每节课，不是只第一节课。`
  },
  {
    kp: '科技说明（双句）',
    s1: `The app saves your progress automatically.`,
    s2: `You can use it without an internet connection.`,
    r1: `这款应用会自动保存你的进度。`,
    w1: `这款应用会自动删除你的进度。`,
    r2: `你可以在没有网络连接的情况下使用它。`,
    w2: `你只能在有网络连接时使用它。`,
    why: `saves 是保存而非删除；without an internet connection 表示无网络也能用，不是只能在有网时用。`
  },
  {
    kp: '健康研究（双句）',
    s1: `The study may help doctors choose treatments.`,
    s2: `The participants were not paid for taking part.`,
    r1: `这项研究可能有助于医生选择治疗方案。`,
    w1: `这项研究一定能取代医生的治疗方案。`,
    r2: `参与者没有因参加研究而获得报酬。`,
    w2: `参与者参加研究必须支付费用。`,
    why: `may help 是“可能有助于”，不是“一定能取代”；were not paid 表示没有报酬，不是参与者付费。`
  },
  {
    kp: '城市交通（双句）',
    s1: `The new line will cut the journey by ten minutes.`,
    s2: `Cyclists should not ride on the pavement.`,
    r1: `新线路将把行程缩短十分钟。`,
    w1: `新线路将把行程延长十分钟。`,
    r2: `骑自行车的人不应在人行道上骑行。`,
    w2: `骑自行车的人必须使用人行道。`,
    why: `cut ... by ten minutes 是缩短十分钟而非延长；should not 是“不应”，不是必须使用。`
  },
  {
    kp: '工作通知（双句）',
    s1: `All staff must attend the safety training.`,
    s2: `The session will be repeated on Friday for those who cannot attend.`,
    r1: `所有员工都必须参加安全培训。`,
    w1: `只有部分员工可以参加安全培训。`,
    r2: `本周五将为无法参加的人再安排一次培训。`,
    w2: `本周五的活动只对已经参加过培训的人开放。`,
    why: `All staff must 是全体员工必须，不是仅部分可用；will be repeated ... for those who cannot attend 是给未能参加者补训，不是只对已参加者开放。`
  },
  {
    kp: '历史说明（双句）',
    s1: `The bridge was rebuilt after the flood of 1954.`,
    s2: `It carried only horses and carts until 1920.`,
    r1: `这座桥在1954年洪水之后被重建。`,
    w1: `这座桥在1954年洪水之前被拆除了。`,
    r2: `直到1920年，它只供马匹和马车通行。`,
    w2: `从1920年起，它只允许马匹和马车通行。`,
    why: `after 是之后、was rebuilt 是被重建，不是之前被拆；until 1920 表示这一状态持续到1920年为止，不是从1920年起。`
  },
  {
    kp: '心理健康建议（双句）',
    s1: `Breaking a large task into smaller steps can reduce worry.`,
    s2: `It is normal to feel nervous before an examination.`,
    r1: `把大任务拆成小步骤可以减轻焦虑。`,
    w1: `把大任务拖到最后一步才能减少焦虑。`,
    r2: `考试前感到紧张是正常的。`,
    w2: `考试前感到紧张是不正常的。`,
    why: `break ... into smaller steps 是拆成小步骤而非拖到最后；normal 是“正常”，不是“不正常”。`
  },
  {
    kp: '消费提示（双句）',
    s1: `The price includes breakfast and airport transport.`,
    s2: `Cancellations made within 24 hours are not refundable.`,
    r1: `价格包含早餐和机场接送。`,
    w1: `价格不包含早餐，但包含机场接送。`,
    r2: `在24小时内取消不予退款。`,
    w2: `在24小时前取消才不予退款。`,
    why: `includes breakfast 表早餐包含在内，不是不包含；within 24 hours 是在24小时之内，不是24小时之前。`
  },
  {
    kp: '天气与活动（双句）',
    s1: `The outdoor concert was called off because of the storm.`,
    s2: `Ticket holders will receive a full refund.`,
    r1: `由于暴风雨，露天音乐会取消了。`,
    w1: `由于暴风雨，露天音乐会改期到室内举行。`,
    r2: `持票者将获得全额退款。`,
    w2: `持票者需要再次购买门票。`,
    why: `called off 是取消，没有说移到室内；receive a full refund 是获得全额退款，不是再次买票。`
  },
  {
    kp: '学术写作（双句）',
    s1: `The report is based on interviews with 40 residents.`,
    s2: `Its conclusion should be read with care.`,
    r1: `这份报告基于对40位居民的访谈。`,
    w1: `这份报告采访了40位撰写报告的居民。`,
    r2: `对其结论应审慎看待。`,
    w2: `它的结论可以不加核实就接受。`,
    why: `be based on interviews with 40 residents 是依据对40位居民的访谈，不是采访写报告的居民；with care 是审慎、仔细，不是不加核实就接受。`
  },
  {
    kp: '志愿服务（双句）',
    s1: `Volunteers are asked to arrive fifteen minutes early.`,
    s2: `No experience is needed for the morning session.`,
    r1: `志愿者被要求提前十五分钟到达。`,
    w1: `志愿者被要求十五分钟后才到达。`,
    r2: `上午的活动不需要经验。`,
    w2: `上午的活动只接受有经验的人。`,
    why: `fifteen minutes early 是提前十五分钟，不是十五分钟后；No experience is needed 是不需要经验，不是只接受有经验者。`
  }
]

const zh2enMulti = [
  {
    kp: '图书馆通知（双句）',
    s1: `请将手机调成静音。`,
    s2: `阅览室内禁止大声交谈。`,
    r1: `Please set your phone to silent mode.`,
    w1: `Please set your phone to loud mode.`,
    r2: `Loud conversation is not allowed in the reading room.`,
    w2: `Loud conversation is encouraged in the reading room.`,
    why: `静音是 silent mode 而非 loud mode；禁止大声交谈是 not allowed，不是 encouraged。`
  },
  {
    kp: '饮食与健康（双句）',
    s1: `我每天早餐后吃一片药。`,
    s2: `医生建议我少吃甜食。`,
    r1: `I take one tablet after breakfast every day.`,
    w1: `I take one tablet before bed every day.`,
    r2: `The doctor advised me to eat fewer sweet foods.`,
    w2: `The doctor advised me to eat more sweet foods.`,
    why: `早餐后是 after breakfast，不是 before bed；少吃是 eat fewer，不是 eat more。`
  },
  {
    kp: '出行安排（双句）',
    s1: `会议因大雪推迟到下周举行。`,
    s2: `请在出发前检查你的护照。`,
    r1: `The meeting was put off until next week because of the heavy snow.`,
    w1: `The meeting was brought forward to next week because of the heavy snow.`,
    r2: `Please check your passport before you leave.`,
    w2: `Please check your passport after you arrive.`,
    why: `推迟是 put off，不是 brought forward（提前）；出发前是 before you leave，不是到达后 after you arrive。`
  },
  {
    kp: '校园通知（双句）',
    s1: `请于周五下午五点之前提交申请表。`,
    s2: `逾期申请将不被接受。`,
    r1: `Please submit the application form before 5 p.m. on Friday.`,
    w1: `Please submit the application form after 5 p.m. on Friday.`,
    r2: `Late applications will not be accepted.`,
    w2: `Late applications will be accepted without a penalty.`,
    why: `五点之前是 before，不是 after；逾期不接受是 will not be accepted，不是 accepted。`
  },
  {
    kp: '参观展览（双句）',
    s1: `这些画作大多创作于十九世纪。`,
    s2: `参观者不得触摸展品。`,
    r1: `Most of these paintings were created in the nineteenth century.`,
    w1: `Most of these paintings were created in the nine century.`,
    r2: `Visitors must not touch the exhibits.`,
    w2: `Visitors must touch the exhibits.`,
    why: `十九世纪是 the nineteenth century，不是 the nine century；不得触摸是 must not touch，不是 must touch。`
  },
  {
    kp: '环保行动（双句）',
    s1: `关灯可以节省大量能源。`,
    s2: `我们应尽量重复使用塑料袋。`,
    r1: `Turning off lights can save a great deal of energy.`,
    w1: `Turning off lights can waste a great deal of energy.`,
    r2: `We should reuse plastic bags as much as possible.`,
    w2: `We should throw away plastic bags as much as possible.`,
    why: `节省能源是 save，不是 waste；重复使用是 reuse，不是 throw away。`
  },
  {
    kp: '电话留言（双句）',
    s1: `他刚才给你打过电话，但你没接。`,
    s2: `他说他会在下午回电。`,
    r1: `He called you just now, but you did not answer.`,
    w1: `He called you just now, but you did not ask.`,
    r2: `He said he would call back in the afternoon.`,
    w2: `He said he would call back yesterday afternoon.`,
    why: `没接电话是 did not answer，不是 did not ask；下午回电是 in the afternoon，不是 yesterday afternoon。`
  },
  {
    kp: '技术说明（双句）',
    s1: `这个软件能把图片转换成文字。`,
    s2: `更新后，旧文件仍然可以打开。`,
    r1: `This software can turn pictures into text.`,
    w1: `This software can turn text into pictures.`,
    r2: `After the update, old files can still be opened.`,
    w2: `After the update, old files can no longer be opened.`,
    why: `图片转文字是 pictures into text，不是 text into pictures；仍然可以打开是 can still be opened，不是 can no longer be opened。`
  },
  {
    kp: '健康提示（双句）',
    s1: `每天散步半小时对心脏有益。`,
    s2: `如果你感到头晕，请立刻坐下。`,
    r1: `Walking for half an hour every day is good for the heart.`,
    w1: `Walking for half an hour every day is bad for the heart.`,
    r2: `If you feel dizzy, sit down at once.`,
    w2: `If you feel dizzy, never sit down.`,
    why: `对心脏有益是 good for，不是 bad for；立刻坐下是 sit down at once，不是 never sit down。`
  },
  {
    kp: '学术表达（双句）',
    s1: `研究人员发现了两种此前未知的昆虫。`,
    s2: `这些结果与其他城市的发现一致。`,
    r1: `The researchers discovered two previously unknown insects.`,
    w1: `The researchers discovered two insects that had been known for years.`,
    r2: `These results are consistent with findings in other cities.`,
    w2: `These results are in conflict with findings in other cities.`,
    why: `此前未知是 previously unknown，不是 known for years；一致是 consistent with，不是 in conflict with。`
  },
  {
    kp: '学习建议（双句）',
    s1: `课前预习能帮助你更好地理解讲座。`,
    s2: `你应该把新单词抄在笔记本上。`,
    r1: `Previewing the lesson can help you understand the lecture better.`,
    w1: `Previewing the lesson can prevent you from understanding the lecture.`,
    r2: `You should copy the new words into your notebook.`,
    w2: `You should copy your notebook into the new words.`,
    why: `帮助理解是 help you understand，不是 prevent ... from understanding；把新词抄进笔记本是 copy the new words into your notebook，不是反过来。`
  },
  {
    kp: '社区活动（双句）',
    s1: `这次旧书交换活动将在大厅举行。`,
    s2: `请带一本你想推荐给大家的书。`,
    r1: `The book exchange will take place in the hall.`,
    w1: `The book exchange will take place in the street.`,
    r2: `Please bring a book you would like to recommend to everyone.`,
    w2: `Please bring a book you would like to keep secret from everyone.`,
    why: `大厅是 in the hall，不是 in the street；推荐给大家是 recommend to everyone，不是 keep secret from everyone。`
  },
  {
    kp: '住宿规则（双句）',
    s1: `客人做完饭后应把厨房收拾干净。`,
    s2: `晚上十点后请保持安静。`,
    r1: `Guests should leave the kitchen clean after cooking.`,
    w1: `Guests should leave the kitchen dirty after cooking.`,
    r2: `Please keep quiet after 10 p.m.`,
    w2: `Please make noise after 10 p.m.`,
    why: `收拾干净是 leave the kitchen clean，不是 leave ... dirty；保持安静是 keep quiet，不是 make noise。`
  },
  {
    kp: '运动与安全（双句）',
    s1: `跑步前做热身运动可以降低受伤的风险。`,
    s2: `如果你受伤了，请立即停止运动。`,
    r1: `Warming up before running can reduce the risk of injury.`,
    w1: `Warming up before running can increase the risk of injury.`,
    r2: `If you are injured, stop exercising immediately.`,
    w2: `If you are injured, continue exercising immediately.`,
    why: `降低风险是 reduce the risk，不是 increase；受伤后停止运动是 stop exercising，不是 continue。`
  },
  {
    kp: '展览介绍（双句）',
    s1: `这次展览展出了二十位当地艺术家的作品。`,
    s2: `展览对十六岁以下儿童免费。`,
    r1: `The exhibition displays works by twenty local artists.`,
    w1: `The exhibition displays works by two local artists.`,
    r2: `The exhibition is free for children under sixteen.`,
    w2: `The exhibition is free only for adults over sixteen.`,
    why: `二十位是 twenty，不是 two；十六岁以下儿童免费是 children under sixteen，不是 only adults over sixteen。`
  }
]

const en2zhFills = [
  {
    kp: 'not...until 与“开门”',
    source: `The shop does not open until ten o'clock.`,
    template: `这家商店直到十点才______。`,
    bank: [`关门`, `开门`, `到达`],
    answer: `开门`,
    why: `not ... until 表示“直到……才”，open 是“开门”，整句说商店十点才开门；关门、到达都不能与“商店十点”及 open 对应。`
  },
  {
    kp: 'free 与“免费”',
    source: `The museum is free for children under twelve.`,
    template: `十二岁以下的儿童可以______参观博物馆。`,
    bank: [`付费`, `免费`, `预约`],
    answer: `免费`,
    why: `be free for sb 指对某人免费，故填“免费”；原文没有付费或必须预约的意思，付费还与 free 相反。`
  },
  {
    kp: 'turn off 与“关闭”',
    source: `Please turn off your phone during the film.`,
    template: `电影放映期间请______手机。`,
    bank: [`关闭`, `借用`, `购买`],
    answer: `关闭`,
    why: `turn off 是“关掉”，宾语是 your phone，所以“关闭手机”对应；film 是电影，不是借或买手机。`
  },
  {
    kp: 'closes 与“关门”',
    source: `The reading room closes at six on Sundays.`,
    template: `阅览室周日六点______。`,
    bank: [`开门`, `出发`, `关门`],
    answer: `关门`,
    why: `closes 在这里指阅览室结束开放、关门；主语是 reading room，不能用“出发”，“开门”与 closes 相反。`
  },
  {
    kp: 'put off 与“举行”',
    source: `The meeting has been put off until Thursday.`,
    template: `会议已推迟到周四______。`,
    bank: [`取消`, `报名`, `举行`],
    answer: `举行`,
    why: `put off 是推迟，until Thursday 表新时间，会议推迟后的动作是到周四“举行”；不能填取消，因为会议并未取消，报名也不合主谓搭配。`
  },
  {
    kp: 'continue 与“继续”',
    source: `Although it was raining, the match continued.`,
    template: `虽然下着雨，比赛仍______进行。`,
    bank: [`继续`, `停止`, `推迟`],
    answer: `继续`,
    why: `Although 表让步，continued 表“继续进行”，与“仍”呼应；若填停止或推迟，既与 continued 相反，也会与“虽然……仍”的逻辑矛盾。`
  },
  {
    kp: 'show their tickets 与“出示”',
    source: `All visitors must show their tickets at the entrance.`,
    template: `所有参观者在入口处都必须______门票。`,
    bank: [`购买`, `收藏`, `出示`],
    answer: `出示`,
    why: `must show their tickets at the entrance 是入口处必须出示门票，不是购买或收藏；all visitors 说明是入场检查，不是购物建议。`
  },
  {
    kp: 'ahead of schedule 与“完工”',
    source: `The new bridge was completed ahead of schedule.`,
    template: `新桥比原计划提前______。`,
    bank: [`开工`, `设计`, `完工`],
    answer: `完工`,
    why: `completed 是建成、完工，ahead of schedule 是比计划提前，故填“完工”；开工、设计都不是 complete 的意思。`
  },
  {
    kp: 'keep the book 与“借用”',
    source: `You can keep the book for two weeks.`,
    template: `这本书你可以______两周。`,
    bank: [`归还`, `购买`, `借用`],
    answer: `借用`,
    why: `keep the book for two weeks 指把书留在身边两周，在图书馆语境中是“借用两周”；不是归还、更不是购买，若填归还则与 keep 相反。`
  },
  {
    kp: 'cancelled 与“取消”',
    source: `The concert was cancelled because of the storm.`,
    template: `由于暴风雨，音乐会______了。`,
    bank: [`举行`, `取消`, `延期`],
    answer: `取消`,
    why: `was cancelled 是“被取消”，不是举行或延期；暴风雨是取消的原因，若填举行或延期就与 cancelled 直接矛盾。`
  }
]

const zh2enFills = [
  {
    kp: '祈使句 hand 与原形',
    source: `请把这份表格交给前台。`,
    template: `Please ______ this form to the front desk.`,
    bank: [`hand`, `hands`, `handing`],
    answer: `hand`,
    why: `Please 后接祈使句，用动词原形 hand；hands 是第三人称单数，handing 不能单独作祈使句谓语。“交给”对应 hand ... to。`
  },
  {
    kp: '被动语态 closed 与闭馆',
    source: `图书馆周一闭馆。`,
    template: `The library is ______ on Mondays.`,
    bank: [`close`, `closed`, `closing`],
    answer: `closed`,
    why: `主语 library 是“被关闭/处于闭馆状态”，用 is closed；close 是动词原形，closing 表正在关闭的动作，都不符合 be + 过去分词表状态的规则。`
  },
  {
    kp: 'not...until 的连词选择',
    source: `他直到雨停才离开。`,
    template: `He did not leave ______ the rain stopped.`,
    bank: [`since`, `until`, `while`],
    answer: `until`,
    why: `“not ... until ...”是“直到……才”，这里 leave 发生在雨停之后，用 until；since 表自从，while 表当……时，都不能与 did not leave 构成这一固定含义。`
  },
  {
    kp: 'look forward to doing',
    source: `我期待收到你的回信。`,
    template: `I look forward to ______ from you.`,
    bank: [`hear`, `heard`, `hearing`],
    answer: `hearing`,
    why: `look forward to 中 to 是介词，后接动名词 hearing；hear 为原形，heard 为过去式/过去分词，都不能直接作介词宾语。`
  },
  {
    kp: '过去被动 was built',
    source: `这座桥建于1990年。`,
    template: `The bridge was ______ in 1990.`,
    bank: [`build`, `building`, `built`],
    answer: `built`,
    why: `桥是“被建造”，was 后须接过去分词 built 构成被动；build 是原形，building 是现在分词，都不能与 was 构成一般过去时被动。`
  },
  {
    kp: 'if 条件句与情态动词 can',
    source: `如果你早点出发，就能赶上第一班公交车。`,
    template: `If you leave earlier, you ______ catch the first bus.`,
    bank: [`could have`, `will can`, `can`],
    answer: `can`,
    why: `if 从句用一般现在时 leave 表将来条件，主句用 can catch 表“就能赶上”；will can 情态动词不能叠用，could have 后须接过去分词且表与过去相反。`
  },
  {
    kp: 'be allowed 与禁止吸烟',
    source: `阅览室内禁止吸烟。`,
    template: `Smoking is not ______ in the reading room.`,
    bank: [`allow`, `allowed`, `allowing`],
    answer: `allowed`,
    why: `Smoking 是“被允许”，用 is not allowed；allow 是原形，allowing 是现在分词，均不能构成“be + 过去分词”的被动结构。`
  },
  {
    kp: '现在进行时 preparing',
    source: `她正在为明天的考试做准备。`,
    template: `She is ______ for tomorrow's exam.`,
    bank: [`prepare`, `prepared`, `preparing`],
    answer: `preparing`,
    why: `is 后接现在分词 preparing 构成现在进行时，与“正在”对应；prepare 是原形，prepared 作过去式或形容词，不符合 is doing 结构。`
  },
  {
    kp: 'there be 的主谓一致',
    source: `我们班有四十名学生。`,
    template: `There ______ forty students in our class.`,
    bank: [`is`, `be`, `are`],
    answer: `are`,
    why: `there be 的谓语与后面的 forty students 保持一致，学生是复数，用 are；is 只配单数，be 是原形，不能作陈述句谓语。`
  },
  {
    kp: '过去时 left 与“把钥匙忘在”',
    source: `他把钥匙忘在办公室里了。`,
    template: `He ______ his keys in the office.`,
    bank: [`leaving`, `leaves`, `left`],
    answer: `left`,
    why: `“忘在办公室里了”指过去发生并留下结果，用过去式 left；leaves 是第三人称单数现在时，leaving 不能单独作谓语。`
  }
]

const ROLE_INFO = {
  detail: {
    label: '细节理解',
    difficulty: 2,
    tag: '同义转述',
    mistake: '只凭题干中的关键词回原文寻找相同单词，没有确认主语、时间、数量或条件是否一致。',
    exclude: '其余选项常在时间、地点、数量或动作主体上偷换信息，或删去原文限定。作答时不能只看词语是否眼熟，要核对整个陈述。',
    advice: '先圈出题干的时间、地点、主体和动作，再回原文定位对应句；把选项逐项代回原文核对，不能凭常识补全。'
  },
  main: {
    label: '主旨大意',
    difficulty: 3,
    tag: '篇章主旨',
    mistake: '把某一段的细节或首句的一个词当成全文主旨，没有检查它是否覆盖全文的论述重点。',
    exclude: '主旨项应覆盖全文讨论重点；只对应某一段的细节、文中未提的建议，或把作者态度说得过满，都不能代替主旨。',
    advice: '先看首尾段和各段主题句，用一句话概括“全文在谈什么”；再排除只覆盖局部或夸大、绝对化的选项。'
  },
  inference: {
    label: '推理判断',
    difficulty: 3,
    tag: '逻辑推断',
    mistake: '把自己的生活常识或主观猜测当成原文依据，或把“可能”的推断说成“必然”。',
    exclude: '推理必须以原文为依据，不能加入文中没有的身份、动机或结果。把原文直接复述成“推断”、或把可能性说成必然，都是常见错误。',
    advice: '先找到原文的两条线索，再判断哪个结论是它们必然或合理支持的；凡是需要额外假设、扩大范围或改变程度的选项都应排除。'
  },
  vocab: {
    label: '词义猜测',
    difficulty: 2,
    tag: '语境线索',
    mistake: '只背单词表里的第一个义项，不利用上下文中的并列、转折、解释或因果关系。',
    exclude: '词义题要回到上下文，用并列、转折、解释或因果线索判断；只背单词表里的第一个义项容易误选。',
    advice: '先用画线词前后的词句替代一个近义说法，再代入原句检查句意和逻辑是否通顺；确认所选词义能解释上下文线索。'
  },
  attitude: {
    label: '态度观点',
    difficulty: 3,
    tag: '作者措辞',
    mistake: '只凭题材或个别情绪词判断，没有区分有保留的支持、审慎的怀疑和完全反对。',
    exclude: '态度题要紧扣作者的措辞和论证方向，既不能把谨慎的支持读成盲目热情，也不能把有保留的批评读成完全反对。',
    advice: '圈出作者评价性的形容词、副词、转折和结论句，判断态度的方向与强度；不要把自己的立场或文中人物的情绪当成作者态度。'
  }
}

function invariant(condition, message) {
  if (!condition) throw new Error(`生成器内部校验失败：${message}`)
}

function normalizeText(value) {
  return String(value).replace(/\s+/g, ' ').trim()
}

function hasCjk(value) {
  return /[\u3400-\u9fff]/.test(value)
}

function makeChoiceOptions(correct, wrong, answerIndex, label) {
  invariant(typeof correct === 'string' && correct.trim(), `${label} 缺少正确项`)
  invariant(Array.isArray(wrong) && wrong.length === 3, `${label} 的干扰项必须为 3 个`)
  invariant(Number.isInteger(answerIndex) && answerIndex >= 0 && answerIndex < 4, `${label} 答案下标非法`)
  const remaining = [...wrong]
  invariant(new Set([correct, ...wrong]).size === 4, `${label} 选项文本必须互不相同`)
  const options = Array.from({ length: 4 }, (_, index) => {
    const text = index === answerIndex ? correct : remaining.shift()
    return { key: 'ABCD'[index], text }
  })
  invariant(options.every((option) => typeof option.text === 'string' && option.text.trim()), `${label} 存在空选项`)
  return options
}

function buildReadingQuestions() {
  const questions = []
  const evidenceChecks = []
  for (let passageIndex = 0; passageIndex < readingPassages.length; passageIndex += 1) {
    const passage = readingPassages[passageIndex]
    const material = Array.isArray(passage.text) ? passage.text.join('\n\n') : passage.text
    invariant(typeof material === 'string' && material.length > 100, `阅读短文 ${passageIndex + 1} 缺少正文`)
    invariant([4, 5].includes(passage.questions.length), `阅读短文 ${passageIndex + 1} 题量应为 4 或 5`)
    const roles = passage.questions.map((q) => q.role)
    invariant(new Set(roles).size === roles.length, `阅读短文 ${passageIndex + 1} 角色重复`)
    for (const q of passage.questions) {
      const info = ROLE_INFO[q.role]
      invariant(info, `未知阅读角色 ${q.role}`)
      const questionId = `english-${26 + questions.length}`
      invariant(material.includes(q.evidence), `${questionId} 证据不是对应短文的原文子串：“${q.evidence}”`)
      invariant(!hasCjk(q.stem), `${questionId} 阅读题干应使用英文`)
      invariant(q.correct && q.wrong.length === 3, `${questionId} 选项不完整`)
      const answerIndex = (questions.length * 3 + 1) % 4
      const options = makeChoiceOptions(q.correct, q.wrong, answerIndex, questionId)
      const answer = 'ABCD'[answerIndex]
      const knowledgePoint = `阅读理解·${passage.genre}·${passage.topic}·${info.label}`
      invariant(knowledgePoint.length <= 80, `${questionId} knowledgePoint 超过 80 字符`)
      const commonMistakes = [...new Set([info.mistake, q.mistake])]
      invariant(commonMistakes.length >= 2, `${questionId} 常见错误不足两条`)
      const errorTags = [info.label, `${passage.genre}阅读`, info.tag]
      invariant(new Set(errorTags).size === errorTags.length && errorTags.every((tag) => tag.length <= 40), `${questionId} errorTags 非法`)
      const question = {
        id: questionId,
        subject: 'english',
        chapter: '阅读理解',
        knowledgePoint,
        type: 'single_choice',
        difficulty: info.difficulty,
        stem: q.stem,
        material,
        options,
        answer,
        answerAliases: [],
        explanationSteps: [
          { title: '定位原文', content: `原文依据：“${q.evidence}”` },
          { title: '核对正确项', content: `${q.explain} 因此正确选项是 ${answer}（${q.correct}）。` },
          { title: '排除干扰项', content: info.exclude }
        ],
        commonMistakes,
        errorTags,
        correctionAdvice: `做“${passage.topic}”的${info.label}题时，${info.advice}`
      }
      questions.push(question)
      evidenceChecks.push({ id: questionId, material, evidence: q.evidence, answer, correct: q.correct, stem: q.stem })
    }
  }
  return { questions, evidenceChecks }
}

const DIRECTION_INFO = {
  en2zh: {
    label: '英译汉',
    sourceLanguage: '英语',
    targetLanguage: '汉语',
    wrongLanguage: '汉语',
    mistake: '只按英文词序逐字拼接中文，忽略汉语表达习惯和主谓、否定、转折等逻辑关系。',
    choiceMistake: '只看到几个认识的单词就选定译文，没有核对整句的否定、时态、条件或动作方向。'
  },
  zh2en: {
    label: '汉译英',
    sourceLanguage: '汉语',
    targetLanguage: '英语',
    wrongLanguage: '英语',
    mistake: '按汉语逐字替换成英文，忽略英语的固定搭配、介词、时态和语序。',
    choiceMistake: '只检查词义是否接近，没有核对句子结构、主谓一致、时态或谓语形式是否成立。'
  }
}

function buildTranslationSingle(item, direction, id, sequence) {
  const info = DIRECTION_INFO[direction]
  const answerIndex = (sequence * 3 + 1) % 4
  const options = makeChoiceOptions(item.correct, item.wrong, answerIndex, id)
  const answer = 'ABCD'[answerIndex]
  return {
    id,
    subject: 'english',
    chapter: '翻译',
    knowledgePoint: `${info.label}：${item.kp}`,
    type: 'single_choice',
    difficulty: direction === 'en2zh' ? 2 : 3,
    stem: `把下面的句子翻译成${info.targetLanguage}，选出最恰当的一项：${item.source}`,
    material: null,
    options,
    answer,
    answerAliases: [],
    explanationSteps: [
      { title: '分析原句', content: item.why },
      { title: '确认译文', content: `最恰当的译文是 ${answer}（${item.correct}）。它忠实保留了原句的主干、逻辑与语气，没有增译、漏译或改变动作方向。` },
      { title: '排除干扰', content: `其余选项在关键词、否定、时态、语态、搭配、指代或动作方向上偏离原句。应逐项与原文核对，不能只凭个别熟悉的词判断。` }
    ],
    commonMistakes: [info.mistake, info.choiceMistake],
    errorTags: [info.label, '单句选择', direction === 'en2zh' ? '英汉语序' : '英语搭配'],
    correctionAdvice: '先划出原句的主干与逻辑词，再逐项核对译文的主语、动作方向、否定、时态和程度；遇到固定搭配先整体理解，不要逐字硬译。'
  }
}

function buildTranslationMulti(item, direction, id, sequence) {
  const info = DIRECTION_INFO[direction]
  let pair1 = [
    { label: '①', text: item.r1, correct: true },
    { label: '①', text: item.w1, correct: false }
  ]
  let pair2 = [
    { label: '②', text: item.r2, correct: true },
    { label: '②', text: item.w2, correct: false }
  ]
  if (sequence % 2 === 1) pair1 = [...pair1].reverse()
  if (Math.floor(sequence / 2) % 2 === 1) pair2 = [...pair2].reverse()
  const raw = [...pair1, ...pair2]
  invariant(new Set(raw.map((entry) => `${entry.label}${entry.text}`)).size === 4, `${id} 多选选项重复`)
  const options = raw.map((entry, index) => ({ key: 'ABCD'[index], text: `${entry.label} ${entry.text}` }))
  const answer = raw.map((entry, index) => (entry.correct ? 'ABCD'[index] : null)).filter(Boolean)
  invariant(answer.length === 2, `${id} 多选必须恰有两个正确项`)
  invariant(answer.join('') === [...answer].sort().join(''), `${id} 多选答案必须升序`)
  const correctDisplay = raw
    .map((entry, index) => (entry.correct ? `${'ABCD'[index]}（${entry.label} ${entry.text}）` : null))
    .filter(Boolean)
    .join('；')
  return {
    id,
    subject: 'english',
    chapter: '翻译',
    knowledgePoint: `${info.label}：双句辨析·${item.kp.replace(/（双句）$/, '')}`,
    type: 'multiple_choice',
    difficulty: 3,
    stem: `下面两句${info.sourceLanguage}各有一个正确译文和一个错误译文。选出正确的两项：① ${item.s1} ② ${item.s2}`,
    material: null,
    options,
    answer,
    answerAliases: [],
    explanationSteps: [
      { title: '逐句核对原意', content: item.why },
      { title: '锁定两个正确项', content: `正确选项是 ${answer.join('、')}：${correctDisplay}。这两个选项分别准确对应第①句和第②句，合起来才是完整答案。` },
      { title: '排除错误译文', content: '每个编号下都有一个与原文意思相反、时间错位或搭配错误的干扰项。多选题必须按句核对并选全两项，不能找到一个正确项后就停止。' }
    ],
    commonMistakes: [
      info.mistake,
      '只找到一句的正确译文就停笔，另一句误选成相反或错位的干扰项；多选题要逐句核对并选全两项。'
    ],
    errorTags: [info.label, '双句多选', '逐句核对'],
    correctionAdvice: '先把两句分别译成草稿，再逐项检查每句的两个候选：时间、地点、否定、动作方向是否一致。确认两句各有一项正确，最后按字母升序选全两项。'
  }
}

function buildTranslationFill(item, direction, id) {
  const info = DIRECTION_INFO[direction]
  invariant(Array.isArray(item.bank) && item.bank.length === 3 && new Set(item.bank).size === 3, `${id} 填空词库必须为三个不同词语`)
  invariant(item.bank.includes(item.answer), `${id} 填空答案必须来自词库`)
  invariant(item.template.includes('______'), `${id} 填空题干缺少空格`)
  invariant(!hasCjk(item.template.replaceAll('______', '')) === (direction === 'zh2en'), `${id} 填空模板语言与翻译方向不符`)
  const stem = direction === 'en2zh'
    ? `根据英文句意，从括号中选择最恰当的译词填入空白处（只填一个词语）：${item.source} ${item.template}（${item.bank.join(' / ')}）`
    : `根据汉语意思，从括号中选择最恰当的词补全英文译文（只填所选词形）：${item.source} ${item.template}（${item.bank.join(' / ')}）`
  const resolved = item.template.replace('______', item.answer)
  return {
    id,
    subject: 'english',
    chapter: '翻译',
    knowledgePoint: `${info.label}：${item.kp}`,
    type: 'fill_blank',
    difficulty: 2,
    stem,
    material: null,
    options: [],
    answer: item.answer,
    answerAliases: [],
    explanationSteps: [
      { title: '分析原句', content: item.why },
      { title: '代入核对', content: `把“${item.answer}”代回空白，得到：${resolved} 句意完整，搭配与逻辑均能成立。` },
      { title: '排除词库干扰', content: '词库中的其余词语填入后会使句意相反、偏离原文或搭配不成立，不能因为词形熟悉就选择；本题答案只取词库中的一个词形。' }
    ],
    commonMistakes: [
      info.mistake,
      '没有先读完整译文，只按词语在词库中的出现顺序猜；填空后应把整句读一遍，检查搭配、词形和逻辑是否通顺。'
    ],
    errorTags: [info.label, '语境填空', '词义匹配'],
    correctionAdvice: '先通读原句与译文，确定空格所需的语义和词性；把词库词语逐个代入，检查主谓、时态、搭配与全句逻辑，不要只凭词形作答。'
  }
}

function buildTranslationQuestions(startId) {
  const questions = []
  let sequence = 0
  for (const item of en2zhSingles) {
    questions.push(buildTranslationSingle(item, 'en2zh', `english-${startId + questions.length}`, sequence++))
  }
  sequence = 0
  for (const item of zh2enSingles) {
    questions.push(buildTranslationSingle(item, 'zh2en', `english-${startId + questions.length}`, sequence++))
  }
  sequence = 0
  for (const item of en2zhMulti) {
    questions.push(buildTranslationMulti(item, 'en2zh', `english-${startId + questions.length}`, sequence++))
  }
  sequence = 0
  for (const item of zh2enMulti) {
    questions.push(buildTranslationMulti(item, 'zh2en', `english-${startId + questions.length}`, sequence++))
  }
  sequence = 0
  for (const item of en2zhFills) {
    questions.push(buildTranslationFill(item, 'en2zh', `english-${startId + questions.length}`))
  }
  sequence = 0
  for (const item of zh2enFills) {
    questions.push(buildTranslationFill(item, 'zh2en', `english-${startId + questions.length}`))
  }
  return questions
}

const readingResult = buildReadingQuestions()
const readingQuestions = readingResult.questions
const translationQuestions = buildTranslationQuestions(26 + readingQuestions.length)
const questions = [...readingQuestions, ...translationQuestions]

const expectedIds = Array.from({ length: 240 }, (_, index) => `english-${26 + index}`)
const validationErrors = []
const check = (condition, message) => {
  if (!condition) validationErrors.push(message)
}

check(questions.length === 240, `总题数应为 240，实际为 ${questions.length}`)
check(readingQuestions.length === 140, `阅读题应为 140，实际为 ${readingQuestions.length}`)
check(translationQuestions.length === 100, `翻译题应为 100，实际为 ${translationQuestions.length}`)
check(JSON.stringify(questions.map((q) => q.id)) === JSON.stringify(expectedIds), 'ID 必须为 english-26 … english-265 的连续序列')
check(questions.every((q, index) => q.id === `english-${26 + index}`), 'ID 顺序错误')

for (const question of questions) {
  const keys = Object.keys(question)
  check(keys.length === CORE_KEYS.length && CORE_KEYS.every((key, index) => keys[index] === key), `${question.id} 字段数量或字段名/顺序与 15 字段模板不一致`)
  check(question.subject === 'english', `${question.id} subject 不是 english`)
  check(['阅读理解', '翻译'].includes(question.chapter), `${question.id} chapter 非法：${question.chapter}`)
  check(['single_choice', 'multiple_choice', 'fill_blank'].includes(question.type), `${question.id} 使用了不允许的题型`)
  check(Number.isInteger(question.difficulty) && question.difficulty >= 1 && question.difficulty <= 5, `${question.id} difficulty 非法`)
  check(typeof question.stem === 'string' && question.stem.trim().length > 0, `${question.id} stem 为空`)
  check(typeof question.knowledgePoint === 'string' && question.knowledgePoint.trim().length > 0, `${question.id} knowledgePoint 为空`)
  check(question.knowledgePoint.length <= 80, `${question.id} knowledgePoint 过长`)
  check(Array.isArray(question.options), `${question.id} options 不是数组`)
  check(Array.isArray(question.answerAliases), `${question.id} answerAliases 不是数组`)
  check(question.answerAliases.length === 0, `${question.id} choice/fill 使用词库时不应设置 answerAliases`)
  const optionKeys = question.options.map((option) => option.key)
  const optionTexts = question.options.map((option) => option.text)
  if (question.type === 'single_choice' || question.type === 'multiple_choice') {
    check(question.options.length === 4, `${question.id} 选择题应为 A–D 四项`)
    check(JSON.stringify(optionKeys) === JSON.stringify(['A', 'B', 'C', 'D']), `${question.id} 选项字母不是连续 A–D`)
    check(new Set(optionTexts).size === optionTexts.length, `${question.id} 选项文本重复`)
    check(optionTexts.every((text) => typeof text === 'string' && text.trim().length > 0), `${question.id} 存在空选项`)
  } else {
    check(question.options.length === 0, `${question.id} 填空题 options 必须为空数组`)
  }
  if (question.type === 'single_choice') {
    check(typeof question.answer === 'string' && /^[A-D]$/.test(question.answer), `${question.id} 单选答案必须是一个 A–D 字母`)
    check(optionKeys.includes(question.answer), `${question.id} 单选答案不在对应选项中`)
    check(optionTexts.filter((text) => text === question.options.find((option) => option.key === question.answer)?.text).length === 1, `${question.id} 正确选项文本在选项中不唯一`)
  } else if (question.type === 'multiple_choice') {
    check(Array.isArray(question.answer) && question.answer.length >= 2, `${question.id} 多选答案必须为至少两项的数组`)
    check(Array.isArray(question.answer) && new Set(question.answer).size === question.answer.length, `${question.id} 多选答案重复`)
    check(Array.isArray(question.answer) && question.answer.every((letter) => optionKeys.includes(letter)), `${question.id} 多选答案不在选项中`)
    check(Array.isArray(question.answer) && question.answer.join('') === [...(question.answer ?? [])].sort().join(''), `${question.id} 多选答案未按升序排列`)
  } else {
    check(typeof question.answer === 'string' && question.answer.length > 0, `${question.id} 填空答案为非空字符串`)
    check(typeof question.answer === 'string' && question.stem.includes(question.answer), `${question.id} 填空答案未在题干词库中出现`)
  }
  check(Array.isArray(question.explanationSteps) && question.explanationSteps.length >= 2, `${question.id} 解析步骤不足两步`)
  for (const step of question.explanationSteps ?? []) {
    check(step && Object.keys(step).length === 2 && typeof step.title === 'string' && step.title.trim() && typeof step.content === 'string' && step.content.trim(), `${question.id} 解析步骤字段或内容不完整`)
  }
  check(Array.isArray(question.commonMistakes) && question.commonMistakes.length >= 2 && new Set(question.commonMistakes).size === question.commonMistakes.length, `${question.id} commonMistakes 不足两条或重复`)
  check(Array.isArray(question.errorTags) && question.errorTags.length >= 2 && new Set(question.errorTags).size === question.errorTags.length, `${question.id} errorTags 不足两个或重复`)
  check((question.errorTags ?? []).every((tag) => typeof tag === 'string' && tag.length > 0 && tag.length <= 40), `${question.id} errorTags 单项长度非法`)
  check(typeof question.correctionAdvice === 'string' && question.correctionAdvice.trim().length > 0, `${question.id} correctionAdvice 为空`)

  if (question.chapter === '阅读理解') {
    check(question.type === 'single_choice', `${question.id} 阅读题必须为单选`)
    check(typeof question.material === 'string' && question.material.length > 0, `${question.id} 阅读题缺少 material`)
    check(!hasCjk(question.stem), `${question.id} 阅读题干不是英文`)
  } else {
    check(question.material === null, `${question.id} 翻译题 material 应为 null`)
    check(/^(英译汉|汉译英)：/.test(question.knowledgePoint), `${question.id} 翻译 knowledgePoint 缺少英译汉/汉译英标签`)
  }
}

const normalizedStems = new Map()
const normalizedKnowledgePoints = new Map()
const canonicalContents = new Map()
for (const question of questions) {
  const stemKey = normalizeText(question.stem).toLowerCase()
  check(!normalizedStems.has(stemKey), `题干重复：${question.id} 与 ${normalizedStems.get(stemKey)}`)
  normalizedStems.set(stemKey, question.id)
  check(!normalizedKnowledgePoints.has(question.knowledgePoint), `知识点重复：${question.id} 与 ${normalizedKnowledgePoints.get(question.knowledgePoint)}`)
  normalizedKnowledgePoints.set(question.knowledgePoint, question.id)
  const canonical = JSON.stringify([
    question.subject, question.chapter, question.knowledgePoint, question.type,
    normalizeText(question.stem).toLowerCase(), question.material ?? '',
    question.options.map((option) => [option.key, option.text]),
    question.answer, question.explanationSteps, question.commonMistakes,
    question.errorTags, question.correctionAdvice
  ])
  check(!canonicalContents.has(canonical), `规范化内容重复：${question.id} 与 ${canonicalContents.get(canonical)}`)
  canonicalContents.set(canonical, question.id)
}

const questionById = new Map(questions.map((question) => [question.id, question]))
for (const evidenceCheck of readingResult.evidenceChecks) {
  const question = questionById.get(evidenceCheck.id)
  check(Boolean(question), `找不到阅读证据对应题 ${evidenceCheck.id}`)
  if (!question) continue
  check(question.material === evidenceCheck.material, `${question.id} 证据来自其他短文`)
  check(question.material.includes(evidenceCheck.evidence), `${question.id} 设定的原文证据不在 material 中`)
  check(question.options.length === 4, `${question.id} 阅读选项不是四项`)
  check(question.options.some((option) => option.key === question.answer && option.text === evidenceCheck.correct), `${question.id} 答案字母未指向设定正确项`)
  check(question.options.filter((option) => option.text === evidenceCheck.correct).length === 1, `${question.id} 正确项文本不唯一`)
}
check(readingResult.evidenceChecks.length === readingQuestions.length, '阅读证据检查未覆盖全部阅读题')
check(new Set(readingQuestions.map((question) => question.material)).size === 30, '阅读短文应为 30 篇')

const fillQuestions = questions.filter((question) => question.type === 'fill_blank')
check(fillQuestions.length === 20, `填空题应为 20，实际为 ${fillQuestions.length}`)
for (const question of fillQuestions) {
  check(question.options.length === 0, `${question.id} 填空题 options 非空`)
  check(question.stem.includes(question.answer), `${question.id} 填空答案不在题干词库中`)
}

check(questions.filter((question) => question.chapter === '阅读理解').length === 140, '阅读理解章节计数应为 140')
check(questions.filter((question) => question.chapter === '翻译').length === 100, '翻译章节计数应为 100')
check(questions.filter((question) => question.knowledgePoint.startsWith('英译汉：')).length === 50, '英译汉应为 50 题')
check(questions.filter((question) => question.knowledgePoint.startsWith('汉译英：')).length === 50, '汉译英应为 50 题')

if (validationErrors.length > 0) {
  console.error(`机械校验失败（${validationErrors.length} 项）：`)
  for (const error of validationErrors.slice(0, 50)) console.error(`- ${error}`)
  if (validationErrors.length > 50) console.error(`- 其余 ${validationErrors.length - 50} 项从略`)
  process.exit(1)
}

const baselineRows = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))
const baselineKeySets = [...new Set(baselineRows.map((row) => JSON.stringify(Object.keys(row))))]
check(baselineKeySets.length === 1 && baselineKeySets[0] === JSON.stringify(CORE_KEYS), '新题字段顺序/名称与现有英语种子不一致')
if (validationErrors.length > 0) throw new Error(validationErrors.join('; '))

// 仅作只读保护性哈希记录；绝不调用 build-qbank.mjs，也绝不写正式题库。
const protectedFiles = [
  'data/seed/english.json',
  'data/question-bank.json',
  'schemas/question.schema.json',
  'scripts/build-qbank.mjs'
]
const hashProtectedFiles = () => Object.fromEntries(
  protectedFiles.map((relativePath) => [relativePath, sha256(readFileSync(resolve(ROOT, relativePath), 'utf8'))])
)
const protectedHashesBefore = hashProtectedFiles()

const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'))
const ajv = new Ajv2020({ allErrors: true, strict: false })
const validateSchema = ajv.compile(schema)
const augmentedForSchema = questions.map((question) => ({
  ...question,
  version: 1,
  source: {
    type: 'original',
    title: '项目原创英语批量题 A（范围参考山东省 2027 年专升本公共基础课考试要求）',
    url: 'https://www.sdzk.cn/NewsInfo.aspx?NewsID=7445',
    locator: '仅用于核对山东省 2027 年考试要求范围；短文、题干、选项与解析均为本次原创自编，非官方真题',
    accessedAt: '2026-12-23'
  },
  copyright: {
    status: 'original',
    license: '原创题目与解析；仅授权本项目使用',
    attribution: null,
    note: '未复制任何未授权真题、教辅、付费题库或图片；短文与句子为本次批量原创自编。'
  },
  review: {
    status: 'pending',
    reviewedBy: null,
    reviewedAt: null,
    note: '批量生成的原创初稿；已做生成器机械校验，尚未经过逐题人工内容审核，不应按 approved 直接入库。'
  }
}))
const schemaErrors = []
for (const item of augmentedForSchema) {
  if (!validateSchema(item)) {
    for (const error of validateSchema.errors ?? []) {
      schemaErrors.push(`${item.id} ${error.instancePath || '/'} ${error.message}`)
    }
  }
}
check(schemaErrors.length === 0, `Ajv 校验失败：${schemaErrors.slice(0, 10).join(' | ')}`)
if (schemaErrors.length > 0) {
  console.error(`Ajv 校验失败（${schemaErrors.length} 项）：`)
  for (const error of schemaErrors.slice(0, 50)) console.error(`- ${error}`)
  process.exit(1)
}

// 第二次仅在内存中模拟“现有 build-qbank 原样补齐”的结果，验证 schema 兼容性。
// 这里保留 approved/“非 AI 生成”的已有文案只用于结构兼容测试，不代表本批真实审核状态。
const buildQbankStyleSchemaRows = augmentedForSchema.map((item) => ({
  ...item,
  source: {
    ...item.source,
    title: '项目原创基础题（范围参考山东省 2027 年专升本公共基础课考试要求）',
    locator: '仅用于核对山东省 2027 年考试要求范围；题干、选项与解析均为原创'
  },
  copyright: {
    ...item.copyright,
    note: '未复制任何未授权真题、教辅、付费题库或图片。'
  },
  review: {
    status: 'approved',
    reviewedBy: 'authoring-qa-pipeline',
    reviewedAt: '2026-12-23',
    note: '来源与结构已校验；英语语法依据逐项核对；非官方真题，非 AI 生成。'
  }
}))
const buildQbankStyleSchemaErrors = []
for (const item of buildQbankStyleSchemaRows) {
  if (!validateSchema(item)) {
    for (const error of validateSchema.errors ?? []) {
      buildQbankStyleSchemaErrors.push(`${item.id} ${error.instancePath || '/'} ${error.message}`)
    }
  }
}
check(buildQbankStyleSchemaErrors.length === 0, `Ajv（build-qbank 同款元数据）校验失败：${buildQbankStyleSchemaErrors.slice(0, 10).join(' | ')}`)
if (buildQbankStyleSchemaErrors.length > 0) {
  console.error(`Ajv（build-qbank 同款元数据）校验失败（${buildQbankStyleSchemaErrors.length} 项）：`)
  for (const error of buildQbankStyleSchemaErrors.slice(0, 50)) console.error(`- ${error}`)
  process.exit(1)
}

const groupCount = (rows, keySelector) => Object.fromEntries(
  [...new Set(rows.map(keySelector))].sort().map((key) => [key, rows.filter((row) => keySelector(row) === key).length])
)
const typeLabels = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  fill_blank: '填空题'
}
const roleLabelByLabel = Object.fromEntries(Object.values(ROLE_INFO).map((info) => [info.label, info]))
const readingRoleCounts = groupCount(
  readingQuestions,
  (question) => Object.values(ROLE_INFO).find((info) => question.knowledgePoint.endsWith(`·${info.label}`))?.label ?? '未知'
)
const genreCounts = groupCount(readingQuestions, (question) => question.knowledgePoint.split('·')[1])
const difficultyCounts = groupCount(questions, (question) => String(question.difficulty))
const typeCounts = groupCount(questions, (question) => question.type)
const chapterCounts = groupCount(questions, (question) => question.chapter)
const chapterAndTypes = Object.fromEntries(
  ['阅读理解', '翻译'].map((chapter) => [
    chapter,
    Object.fromEntries(
      Object.entries(groupCount(questions.filter((question) => question.chapter === chapter), (question) => question.type))
        .map(([type, count]) => [typeLabels[type], count])
    )
  ])
)
const translationTypeDirection = {}
for (const direction of ['英译汉', '汉译英']) {
  for (const type of Object.keys(typeLabels)) {
    translationTypeDirection[`${direction}/${typeLabels[type]}`] = translationQuestions.filter((question) =>
      question.knowledgePoint.startsWith(`${direction}：`) && question.type === type
    ).length
  }
}
const readingTypeCounts = groupCount(readingQuestions, (question) => question.type)
const sourceQuestionIds = [...readingQuestions, ...translationQuestions].map((question) => question.id)
const schemaPassedIds = augmentedForSchema.filter((item) => validateSchema(item)).map((item) => item.id)
check(JSON.stringify(schemaPassedIds) === JSON.stringify(sourceQuestionIds), 'Ajv 通过题号与源题号并非完全一致')

const outputText = JSON.stringify(questions, null, 2) + '\n'
const outputHash = sha256(outputText)
const reportGeneratedAt = new Date().toISOString()
check(questions.every((question) => !Object.hasOwn(question, 'reviewNote')), '种子题不应含 reviewNote')
check(questions.every((question) => !Object.hasOwn(question, 'copyrightAttribution')), '种子题不应含 copyrightAttribution')
check(questions.every((question) => !['source', 'copyright', 'review', 'version'].some((key) => Object.hasOwn(question, key))), '15 字段种子不应含 source/copyright/review/version')
check(questions.every((question) => !['true_false', 'judge', 'judgement'].includes(question.type)), '不得出现判断题')

const protectedHashesAfter = hashProtectedFiles()
const protectedFilesUnchanged = JSON.stringify(protectedHashesBefore) === JSON.stringify(protectedHashesAfter)
check(protectedFilesUnchanged, '同次运行中受保护文件哈希改变')

if (validationErrors.length > 0) throw new Error(validationErrors.join('; '))

mkdirSync(resolve(ROOT, 'data', 'seed'), { recursive: true })
mkdirSync(resolve(ROOT, 'artifacts'), { recursive: true })
writeFileSync(OUTPUT_PATH, outputText, 'utf8')

const report = {
  generatedAt: reportGeneratedAt,
  generator: 'scripts/generate-english-bulk-a.mjs',
  output: {
    seedFile: 'data/seed/english-bulk-a.json',
    reportFile: 'artifacts/english-bulk-a-report.json',
    seedSha256: outputHash,
    seedBytes: Buffer.byteLength(outputText, 'utf8'),
    total: questions.length,
    firstId: questions[0].id,
    lastId: questions[questions.length - 1].id,
    orderIsIdSequence: JSON.stringify(questions.map((question) => question.id)) === JSON.stringify(expectedIds)
  },
  scope: {
    subject: 'english',
    chapters: ['阅读理解', '翻译'],
    originNote: '30 篇英文短文与 100 道翻译题均为本次原创自编；未复制真题、教材或网络文章。',
    fieldContract: {
      coreKeys: CORE_KEYS,
      coreKeyCount: CORE_KEYS.length,
      baselineEnglishKeySetMatches: baselineKeySets[0] === JSON.stringify(CORE_KEYS),
      forbiddenTopLevelFieldsAbsent: ['source', 'copyright', 'review', 'version'],
      typeWhitelist: Object.keys(typeLabels)
    }
  },
  distributions: {
    chapters: { 阅读理解: 140, 翻译: 100 },
    types: {
      单选题: typeCounts.single_choice,
      多选题: typeCounts.multiple_choice,
      填空题: typeCounts.fill_blank
    },
    chapterAndTypes,
    difficulty: difficultyCounts,
    reading: {
      passages: 30,
      questions: 140,
      genres: genreCounts,
      roles: readingRoleCounts,
      types: { 单选题: readingTypeCounts.single_choice }
    },
    translation: {
      questions: 100,
      directions: {
        英译汉: questions.filter((question) => question.knowledgePoint.startsWith('英译汉：')).length,
        汉译英: questions.filter((question) => question.knowledgePoint.startsWith('汉译英：')).length
      },
      typeAndDirection: translationTypeDirection
    }
  },
  checks: {
    passed: true,
    totalIs240: questions.length === 240,
    idsContinuousFrom26To265: true,
    idsUnique: new Set(questions.map((question) => question.id)).size === 240,
    fieldsExactly15AndBaselineMatched: true,
    allowedTypesOnly: questions.every((question) => Object.hasOwn(typeLabels, question.type)),
    choiceOptionsAThroughD: questions.filter((question) => question.options.length > 0).every((question) => JSON.stringify(question.options.map((option) => option.key)) === JSON.stringify(['A', 'B', 'C', 'D'])),
    choiceAnswersWithinOptions: true,
    multipleAnswersAscendingAndAtLeastTwo: questions.filter((question) => question.type === 'multiple_choice').every((question) => question.answer.length >= 2 && question.answer.join('') === [...question.answer].sort().join('')),
    fillOptionsEmpty: fillQuestions.every((question) => question.options.length === 0),
    uniqueStems: normalizedStems.size === questions.length,
    uniqueKnowledgePoints: normalizedKnowledgePoints.size === questions.length,
    canonicalContentDuplicates: canonicalContents.size === questions.length,
    readingEvidenceChecks: {
      checked: readingResult.evidenceChecks.length,
      allEvidenceStringsInOwnMaterial: readingResult.evidenceChecks.every((entry) => entry.material.includes(entry.evidence)),
      allAnswerLettersPointToIntendedCorrectOption: readingResult.evidenceChecks.every((entry) => {
        const question = questionById.get(entry.id)
        return question.options.some((option) => option.key === question.answer && option.text === entry.correct)
      }),
      readingStemsEnglishOnly: readingQuestions.every((question) => !hasCjk(question.stem)),
      distinctPassages: 30
    },
    fillAnswerChecks: {
      checked: fillQuestions.length,
      allAnswersPresentInStemWordBank: fillQuestions.every((question) => question.stem.includes(question.answer)),
      allUseEmptyOptions: fillQuestions.every((question) => question.options.length === 0),
      note: '20 道填空均为题干内显式三选一词库；生成器另断言答案属于词库、空位可被答案替换成完整译文。'
    },
    explanationsAtLeast2Steps: questions.every((question) => question.explanationSteps.length >= 2),
    commonMistakesAtLeast2: questions.every((question) => question.commonMistakes.length >= 2),
    errorTagsAtLeast2: questions.every((question) => question.errorTags.length >= 2),
    correctionAdviceNonempty: questions.every((question) => question.correctionAdvice.trim().length > 0)
  },
  schemaValidation: {
    validator: 'Ajv 2020-12 (ajv 8.20.0) compiled from schemas/question.schema.json',
    valid: true,
    checkedCount: 240,
    errors: [],
    mode: '仅内存中补齐 version/source/copyright/review 后逐题校验；未调用 scripts/build-qbank.mjs，未写 data/question-bank.json 或正式库。',
    augmentationFieldShapesFollowBuildQbank: true,
    reviewStatusUsedInMemory: 'pending',
    buildQbankStyleMetadataAlsoValidInMemory: true,
    buildQbankStyleMetadataNote: '另一次纯内存校验使用现有 build-qbank 的 source/copyright/review 原样元数据（含 approved 与“非 AI 生成”旧文案），240/240 通过 schema；仅证明结构兼容，绝不表示本批已人工审核或应沿用该旧文案。',
    reviewPolicyNote: '本批为批量生成初稿，严格按项目 AI 审核政策保留 pending；未伪称 approved。scripts/build-qbank.mjs 的非 AI、已审核文案若未经调整直接用于本批，会与事实和项目审核闸门不符。'
  },
  protectedFiles: {
    checkedAtStartAndEndOfRun: true,
    filesAndSha256Unchanged: protectedHashesAfter,
    unchanged: protectedFilesUnchanged,
    buildScriptExecuted: false,
    writesMadeByThisRun: ['data/seed/english-bulk-a.json', 'artifacts/english-bulk-a-report.json']
  },
  limitations: [
    '机械校验、Ajv 和原文证据检查只能证明结构、字段、答案锚点与数据一致性，不能替代独立专家对全部 240 题的语言质量、难度、考纲覆盖与政治/事实敏感性的逐题审核。',
    '本批为 AI 辅助批量生成的原创初稿；review 在内存校验中保持 pending，不应直接以 approved 进入正式练习或对外宣称已经人工审核。',
    '原创性按“未引用外部文章、无外部 URL、原创自编短文与句子”控制，未做外部数据库查重；建议合入前独立复核与既有题目的相似度。',
    '30 篇短文承载 140 道阅读题，部分短文共用同一 material 是设计需要；所有阅读题干、知识点与规范化整题内容均通过唯一性检查。',
    '20 道填空采用题干括号内的显式三选一词库以保证客观可判，考查英汉/汉英对应词义与词形，不等同于开放式翻译或整句写作能力。',
    '未运行 scripts/build-qbank.mjs，未修改 data/question-bank.json、数据库、src、tests、docs 或其他队友文件；合入与审核元数据调整由 lead 决定。'
  ]
}

writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8')
console.log(JSON.stringify({
  output: 'data/seed/english-bulk-a.json',
  report: 'artifacts/english-bulk-a-report.json',
  total: questions.length,
  firstId: questions[0].id,
  lastId: questions[questions.length - 1].id,
  distributions: report.distributions,
  schemaValid: true,
  validationErrors: 0,
  sha256: outputHash
}, null, 2))
