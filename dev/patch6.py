p='server.js'; s=open(p).read()
start = s.index("app.post('/api/shark/pitch'")
end = s.index("app.post('/api/shark/accept'")
new_block = """const ASK_TYPES = {
  cash:        { name: 'تمويل كاش',        cash: 1,    eq: 1,    note: 'فلوس على طول مقابل حصة.' },
  partnership: { name: 'شراكة',            cash: 1,    eq: 0.8,  note: 'شريك بيشتغل معاك، وحصته أقل من فلوسه.' },
  expertise:   { name: 'خبرة إدارة',       cash: 0.5,  eq: 0.85, note: 'فلوس أقل، بس إدارة بتشتغل معاك 48 ساعة.' },
  expansion:   { name: 'توسع',             cash: 0.6,  eq: 0.8,  note: 'فلوس أقل، وقنوات توسع بترفع إيرادك دايم.' },
  connections: { name: 'علاقات تجارية',    cash: 0.5,  eq: 0.7,  note: 'فلوس أقل، وموردين بيقللوا تكلفتك دايم.' }
};

function sharkOffers(u, k, ask, eq, askType, quality) {
  const fair = Math.max(0, Number(k.value) + 24 * Math.max(0, Number(k.last_profit)));
  const V = ask / (eq / 100), r = fair > 0 ? V / fair : Infinity;
  const trust = Number(u.trust), offers = [];
  const at = ASK_TYPES[askType] || ASK_TYPES.cash;
  const answerBoost = 0.85 + 0.3 * quality;          // how well he handled the questions
  for (const sh of SHARKS) {
    const focus = sh.focus.includes(k.sector);
    const L = (0.55 + trust / 100 * 0.5) * (focus ? 1 : 0.75) * sh.greed * answerBoost * (0.9 + Math.random() * 0.2);
    let o = { id: sh.id, name: sh.name, title: sh.title, askType };
    if (fair < 10000 || Number(k.last_profit) <= 0) {
      o = { ...o, decision: 'out', line: 'أنا خارج. الشركة لسه مش بتكسب.' };
    } else if (r <= L) {
      o = { ...o, decision: 'accept', amount: Math.round(ask * at.cash), equity: Math.round(eq * at.eq * 10) / 10, line: `تمام يا باشا، ${Math.round(ask * at.cash)} جنيه مقابل ${Math.round(eq * at.eq * 10) / 10}%. أنا معاك.` };
    } else {
      const eq2 = Math.round(ask * at.cash / (L * fair) * 1000) / 100;
      if (eq2 <= 45 && Number(k.equity_sold) + eq2 <= 70) o = { ...o, decision: 'counter', amount: Math.round(ask * at.cash), equity: eq2, line: `الرقم كبير شوية. هديك ${Math.round(ask * at.cash)} بس مقابل ${eq2}%.` };
      else o = { ...o, decision: 'out', line: 'التقييم اللي طالبه عالي أوي. أنا خارج.' };
    }
    offers.push(o);
  }
  return offers;
}

app.post('/api/shark/pitch', auth, act(async (c, u, b) => {
  if (u.last_shark && Date.now() - new Date(u.last_shark) < SHARK_COOLDOWN_MS) {
    const left = Math.ceil((SHARK_COOLDOWN_MS - (Date.now() - new Date(u.last_shark))) / 3600000);
    throw E(403, `شارك تانك مقفول، باقي حوالي ${left} ساعة`);
  }
  const k = await myCompany(c, u, b.company_id);
  const ask = num(b.ask, 1000, 1e10), eq = num(b.equity, 1, 49);
  if (ask === null || eq === null) throw E(400, 'المبلغ أو النسبة غير صحيحة (النسبة من 1 إلى 49)');
  if (Number(k.equity_sold) + eq > 70) throw E(403, 'مينفعش تبيع أكتر من 70% من الشركة');
  const askType = ASK_TYPES[b.ask_type] ? b.ask_type : 'cash';
  // Three questions from the panel, picked deterministically for this player.
  const pick = mulberry32((u.id * 104729 + Math.floor(Date.now() / 60000)) >>> 0);
  const pool = SHARK_QUESTIONS.slice();
  const questions = [];
  while (questions.length < 3 && pool.length) questions.push(pool.splice(Math.floor(pick() * pool.length), 1)[0]);
  await c.query('update users set last_shark=now() where id=$1', [u.id]);
  const ins = await c.query(`insert into shark_sessions(user_id,company_id,pitch,offers,status,stage,questions,ask_type)
    values($1,$2,$3,'[]','open','questions',$4,$5) returning id`,
    [u.id, k.id, JSON.stringify({ ask, equity: eq, message: String(b.message || '').slice(0, 500), ask_type: askType }),
      JSON.stringify(questions.map(q => ({ q: q.q, opts: q.opts.map(o => o.t) }))), askType]);
  return `دخلت الأوضة. المستثمرين عندهم ${questions.length} أسئلة قبل ما يحطوا فلوس. جاوب بصراحة، الإجابات بتتحسب. (جلسة ${ins.rows[0].id})`;
}));

app.post('/api/shark/answer', auth, act(async (c, u, b) => {
  const sess = (await c.query('select * from shark_sessions where id=$1 and user_id=$2 for update', [Number(b.session_id), u.id])).rows[0];
  if (!sess) throw E(404, 'الجلسة مش موجودة');
  if (sess.stage !== 'questions') throw E(409, 'الأسئلة دي اتجاوبت خلاص');
  const qs = sess.questions || [];
  const answers = Array.isArray(b.answers) ? b.answers.map(Number) : [];
  if (answers.length !== qs.length || answers.some((a, i) => !(a >= 0 && a < qs[i].opts.length))) throw E(400, 'لازم تجاوب على كل الأسئلة');
  const replies = [];
  let total = 0;
  qs.forEach((q, i) => {
    const chosen = SHARK_QUESTIONS.find(x => x.q === q.q);
    const opt = chosen ? chosen.opts[answers[i]] : null;
    total += opt ? opt.q : 0.5;
    if (opt) replies.push(opt.reply);
  });
  const quality = Math.round((total / qs.length) * 1000) / 1000;
  const pitch = sess.pitch || {};
  const k = (await c.query('select * from companies where id=$1 and user_id=$2', [sess.company_id, u.id])).rows[0];
  if (!k) throw E(404, 'الشركة اتباعت');
  const offers = sharkOffers(u, k, Number(pitch.ask), Number(pitch.equity), sess.ask_type || 'cash', quality);
  const won = offers.some(o => o.decision !== 'out');
  const tips = won ? null : [
    quality < 0.6 ? 'إجاباتك في الأسئلة كانت ضعيفة. المستثمر بيسمع الكلام قبل الأرقام.' : 'الإجابات كانت كويسة، بس الأرقام لسه مش مقنعة.',
    Number(k.last_profit) <= 0 ? 'خلّي الشركة تكسب الأول قبل ما تدخل شارك تانك.' : 'قلّل النسبة اللي بتطلبها أو اطلب مبلغ أقل.',
    'الثقة بتفرق: كل ما تلتزم أكتر، العروض تبقى أحسن.'
  ];
  await c.query("update shark_sessions set stage='offers',offers=$1,answers=$2,quality=$3,status=$4,tips=$5 where id=$6",
    [JSON.stringify(offers), JSON.stringify(answers), quality, won ? 'open' : 'lost', tips && JSON.stringify(tips), sess.id]);
  if (!won) { await bump(c, u, 30, -0.5); return `مفيش عروض المرة دي. ${replies.join(' ')} شوف النصايح.`; }
  return `فيه عروض. ${replies.join(' ')} اختار واحد قبل ما تخرج.`;
}));

"""
s = s[:start] + new_block + s[end:]

def rep(old,new):
    global s
    assert old in s, 'MISSING: '+old[:90]
    s = s.replace(old,new,1)

# accept: apply the ask type perks and the trust the spec asks for
rep("""  await c.query('update companies set equity_sold=equity_sold+$1 where id=$2', [o.equity, k.id]);
  await c.query("update shark_sessions set status='accepted' where id=$1", [s.id]);
  await money(c, u, o.amount, 'shark_funding', `${o.name} - ${o.equity}% من ${k.name}`);
  await bump(c, u, 250, 2);
  return 'مبروك، الصفقة اتمت والمبلغ دخل رصيدك. المستثمر بقى ليه نصيب في أرباح الشركة.';""",
"""  await c.query('update companies set equity_sold=equity_sold+$1 where id=$2', [o.equity, k.id]);
  const at = s.ask_type || 'cash';
  if (at === 'expertise') await c.query("update companies set expertise_boost=1.15, expertise_until=now() + interval '48 hours' where id=$1", [k.id]);
  if (at === 'expansion') await c.query('update companies set expansion_boost=expansion_boost*1.10 where id=$1', [k.id]);
  if (at === 'connections') await c.query('update companies set cogs_bonus=cogs_bonus+0.015 where id=$1', [k.id]);
  await c.query("update shark_sessions set status='accepted' where id=$1", [s.id]);
  await money(c, u, o.amount, 'shark_funding', `${o.name} - ${o.equity}% من ${k.name}`);
  await bump(c, u, 250, 0);
  await moveTrust(c, u, TRUST.shark_deal, `صفقة شارك تانك مع ${o.name}`,
    `وقّعت مع ${o.name} قدام كل المستثمرين. ده مش فلوس بس: السوق شافك، والثقة زادت ${TRUST.shark_deal} نقطة.`, 'celebrate');
  return 'مبروك، الصفقة اتمت والمبلغ دخل رصيدك. المستثمر بقى ليه نصيب في أرباح الشركة.';""")
open(p,'w').write(s)
print('phase3 patch C ok')
