// One dictionary and one conversion path for the website and the App preview.
window.Xiang = (() => {
  const regions = {
    changsha: { name: "长沙", words: { 朋友: "老倌", 小孩子: "伢子" } },
    xiangtan: { name: "湘潭", words: { 什么: "么里子", 快点: "快点子", 朋友: "伙计" } },
    zhuzhou: { name: "株洲", words: { 吃饭: "呷饭", 小孩子: "小伢子", 厉害: "蛮扎实" } }
  };
  const common = {
    你在干嘛: "你在搞么子", 你在干吗: "你在搞么子", 你在干什么: "你在搞么子",
    真的假的: "港真啵", 别着急: "莫急莫慌", 快一点: "搞快点", 怎么办: "啷个搞",
    没关系: "冒关系"
  };
  const scenes = {
    daily: { name: "日常交流", words: {}, samples: ["朋友", "吃饭", "小孩子"] },
    campus: {
      name: "校园沟通",
      words: { 上课: "上堂", 下课: "下堂", 食堂: "堂子", 作业: "作业", 考试: "赶考",
        老师您好: "老师好咯", 去上课: "克上堂" },
      samples: ["我去上课", "老师您好", "下课后去食堂"]
    },
    travel: {
      name: "文旅问路",
      words: { 景区: "景点", 地铁: "地铁", 公交车: "公交", 导航: "导航", 怎么走: "啷个走", 哪里: "哪凯" },
      samples: ["请问橘子洲在哪里？", "地铁站怎么走？", "公交车"]
    },
    video: {
      name: "短视频文案",
      words: { 点赞: "点个赞", 评论: "留言", 直播: "开播", 马上: "立马",
        大家好: "各位老铁好咯", 点个赞: "点个赞咯", "喜欢就点赞": "喜欢就点个赞咯" },
      samples: ["马上直播，记得点赞。", "评论", "喜欢就点赞。"]
    }
  };
  const changshaSamples = {
    daily: ["下雨了", "我吃完饭了", "小孩子"],
    campus: ["我已经买书了", "依次排队", "我去上课"],
    travel: ["请问橘子洲在哪里？", "台阶", "请停一下，我在这儿下车"],
    video: ["无所事事到处闲逛", "马上直播，记得点赞。", "喜欢就点赞。"]
  };
  const examples = {
    蜻蜓: "雨过天晴，池塘边飞来了几只洋咪咪。",
    台阶: "刚下过雨，走阶基的时候慢一点。",
    小船儿: "江面上停着一只划子。",
    滑梯: "小朋友们排着队玩梭梭板。",
    依次排队: "买票的时候，大家要挨排。",
    无所事事到处闲逛: "在街上打流",
    蚯蚓: "雨后翻开湿土，能看到蛐蟮子。",
    奶奶: "说起家里的长辈时，娭毑可以指奶奶。",
    外婆: "说起妈妈的母亲时，娭毑可以指外婆。",
    阿姨: "称呼年长女性时，也会用到娭毑。",
    大后天: "今天是星期一，外后天就是星期四。"
  };
  const supplementalSource = {
    title: "界面新闻《citywalk：反叛于旅游，流俗于打卡》",
    url: "https://www.jiemian.com/article/9914066.html"
  };
  const { entries: notes, references } = window.XiangSources;
  const snapshot = window.DEFAULT_LEXICON;
  const order = new Map(Object.keys(snapshot).map((word, index) => [word, index]));
  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  function describe(mandarin, hunan) {
    const known = has(snapshot, mandarin) && snapshot[mandarin] === hunan;
    const note = known && has(notes, mandarin) ? notes[mandarin] : null;
    const isStreetTerm = known && hunan === "打流";
    const source = note ? references[note.source] : isStreetTerm ? supplementalSource : null;
    return {
      mandarin, hunan,
      kind: note?.kind || (mandarin.length > 3 ? "词组" : "词汇"),
      region: source ? "长沙" : "通用词库",
      title: source?.title || (known ? "湘言通项目词表" : "湘言通共建词库"),
      url: source?.url || "",
      original: note?.original || "",
      example: known && has(examples, mandarin) ? examples[mandarin] : ""
    };
  }

  function entriesOf(words) {
    return Object.entries(words)
      .sort(([a], [b]) => (order.get(a) ?? order.size) - (order.get(b) ?? order.size))
      .map(([mandarin, hunan]) => describe(mandarin, hunan));
  }

  async function loadPublished() {
    const base = (window.APP_CONFIG?.API_BASE_URL || "/api").replace(/\/+$/, "");
    const response = await fetch(base + "/lexicon", { cache: "no-store", signal: AbortSignal.timeout(45000) });
    if (!response.ok) throw new Error("词库暂时无法连接");
    const { lexicon } = await response.json();
    if (!lexicon || typeof lexicon !== "object" || Array.isArray(lexicon) ||
        !Object.entries(lexicon).every(([key, word]) => key.trim() && typeof word === "string" && word.trim())) {
      throw new Error("词库数据无法读取");
    }
    return lexicon;
  }

  // A reverse key can have several senses. Keep all of them, including when
  // the online database returns its rows in a different order.
  function makeIndex(records, region, scene, reverse) {
    const mappings = new Map();
    function add(mandarin, hunan, origin, entry) {
      const key = reverse ? hunan : mandarin;
      const to = reverse ? mandarin : hunan;
      const item = mappings.get(key);
      if (!item) {
        mappings.set(key, { key, values: [to], origin, entry });
      } else if (!item.values.includes(to)) {
        item.values.push(to);
      }
    }
    const regionWords = regions[region].words;
    const sceneWords = scenes[scene].words;
    const addTerms = (words, origin) => {
      for (const [mandarin, hunan] of Object.entries(words)) add(mandarin, hunan, origin);
    };
    addTerms(regionWords, "地区词表");
    for (const entry of records) {
      const { mandarin, hunan } = entry;
      if (entry.region === "长沙" && region !== "changsha") {
        // Reserve the full expression so it cannot turn into a collage of shorter words.
        const key = reverse ? hunan : mandarin;
        if (!mappings.has(key) && !has(regionWords, mandarin) && !has(sceneWords, mandarin)) {
          mappings.set(key, { key, values: [key], origin: "仅收录长沙话", unavailable: true });
        }
      } else if (!has(regionWords, mandarin) || reverse) {
        add(mandarin, hunan, entry.region === "长沙" ? "长沙词条" : "通用词表", entry);
      }
    }
    addTerms(sceneWords, "场景词表");
    addTerms(common, "口语句式");
    if (reverse) {
      const preferred = { 娭毑: "奶奶", 嗲嗲: "爷爷", 伢子: "小孩子", 你在搞么子: "你在干什么", 莫急莫慌: "别着急" };
      for (const [key, meaning] of Object.entries(preferred)) {
        const item = mappings.get(key);
        if (item?.values.includes(meaning)) item.values = [meaning, ...item.values.filter(x => x !== meaning)];
      }
    }
    const byInitial = new Map();
    for (const item of mappings.values()) {
      const first = item.key[0];
      if (!byInitial.has(first)) byInitial.set(first, []);
      byInitial.get(first).push(item);
    }
    for (const list of byInitial.values()) list.sort((a, b) => b.key.length - a.key.length);
    return { byInitial, mappings };
  }

  // Preserve the destination as a single span. Never run replacements on
  // the generated wording or on the protected place name.
  function routeAt(text, offset, reverse) {
    const expression = reverse
      ? /(请问)?([^，。！？、,!?；;\n]{1,40}?)(在哪凯|啷个走)/y
      : /(请问)?([^，。！？、,!?；;\n]{1,40}?)(在哪里|在哪儿|怎么走)/y;
    expression.lastIndex = offset;
    const match = expression.exec(text);
    if (!match) return null;
    const [, prefix = "", destination, suffix] = match;
    const endings = { 在哪里: "在哪凯", 在哪儿: "在哪凯", 在哪凯: "在哪里", 怎么走: "啷个走", 啷个走: "怎么走" };
    return { key: match[0], values: [prefix + destination + endings[suffix]], origin: "问路句式" };
  }

  function soundsLike(text) {
    if (!window.pinyinPro) return "";
    return window.pinyinPro.pinyin(text, { toneType: "none", type: "array" })
      .map(value => value.replace(/^(z|c|s)h/, "$1").replace(/(in|en)g$/, "$1")).join(" ");
  }

  function suggestions(source, index) {
    if (!window.pinyinPro || !/^[\u3400-\u9fff]{2,8}$/.test(source)) return [];
    const sound = soundsLike(source);
    if (!index.bySound) {
      index.bySound = new Map();
      for (const entry of index.mappings.values()) {
        if (entry.unavailable || entry.key.length < 2 || entry.key.length > 8) continue;
        const key = soundsLike(entry.key);
        const prior = index.bySound.get(key) || [];
        prior.push(entry);
        index.bySound.set(key, prior);
      }
    }
    return (index.bySound.get(sound) || []).slice(0, 3).map(item => ({
      text: item.values[0], label: "近音词「" + item.key + "」"
    }));
  }

  function createConverter(words) {
    const records = entriesOf(words);
    const indexes = new Map();
    function convert(source, region, scene, mode) {
      const reverse = mode === "h2m";
      const id = region + "/" + scene + "/" + mode;
      if (!indexes.has(id)) indexes.set(id, makeIndex(records, region, scene, reverse));
      const index = indexes.get(id);
      const parts = [];
      const hits = [];
      const alternatives = [];
      let otherRegion = false;
      let offset = 0;
      while (offset < source.length) {
        const matches = index.byInitial.get(source[offset]) || [];
        const term = matches.find(entry => source.startsWith(entry.key, offset));
        const atBoundary = offset === 0 || /[\s，。！？、,!?；;]/.test(source[offset - 1]);
        const route = atBoundary && (scene === "travel" || source.startsWith("请问", offset))
          ? routeAt(source, offset, reverse) : null;
        const item = route && (!term || term.key.length < route.key.length) ? route : term;
        if (!item) {
          parts.push(source[offset++]);
          continue;
        }
        if (item.unavailable) {
          otherRegion = true;
        } else {
          hits.push(item);
          for (const next of item.values.slice(1)) {
            if (alternatives.length < 8) alternatives.push({ index: parts.length, text: next, key: item.key });
          }
        }
        parts.push(item.values[0]);
        offset += item.key.length;
      }
      const primary = parts.join("");
      const candidates = [{ text: primary, label: hits.length ? "推荐表达" : "原文" }];
      for (const alternative of alternatives) {
        const variant = parts.slice();
        variant[alternative.index] = alternative.text;
        const text = variant.join("");
        if (!candidates.some(c => c.text === text)) candidates.push({ text, label: "「" + alternative.key + "」的其他说法" });
      }
      if (!hits.length && !otherRegion) candidates.push(...suggestions(source, index));
      const hasLocal = hits.some(hit => hit.origin === "地区词表" || hit.origin === "长沙词条");
      let note = "";
      if (otherRegion) note = "仅有长沙话记录，" + regions[region].name + "说法待补充";
      else if (!hits.length && source) note = "暂未收录，已保留原文";
      else if (hits.length && !hasLocal) note = "采用通用词表或场景表达";
      return { primary, candidates, hits, note, otherRegion, hasLocal };
    }

    function samples(region, scene, mode) {
      const phrases = region === "changsha" ? changshaSamples[scene] : scenes[scene].samples;
      return mode === "m2h" ? phrases : phrases.map(p => convert(p, region, scene, "m2h").primary);
    }
    return { records, convert, samples };
  }

  return { createConverter, loadPublished, regions, scenes, snapshot };
})();
