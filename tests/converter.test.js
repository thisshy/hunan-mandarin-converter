"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

global.window = globalThis;
require("../hunan-dialect-app-prototype/data/default-lexicon.js");
require("../assets/sources.js");
require("../assets/converter.js");

const { snapshot, createConverter, scenes, regions } = Xiang;
const engine = createConverter(snapshot);
const translate = (source, scene = "daily", mode = "m2h", region = "changsha") =>
  engine.convert(source, region, scene, mode);

test("网页和 App 的内置词库一致，每个词都可正查和反查", () => {
  assert.deepEqual(snapshot, require("../server/data/default-lexicon.json"));
  assert.deepEqual(snapshot, require("../hunan-dialect-app-prototype/data/default-lexicon.json"));
  for (const [word, dialect] of Object.entries(snapshot)) {
    assert.equal(translate(word).primary, dialect, word);
    const result = translate(dialect, "daily", "h2m");
    assert.ok(result.candidates.some(c => c.text === word), dialect);
  }
});

test("问路保留地名、标点和句子边界，不输出占位符", () => {
  const source = "请问橘子洲在哪里？五一广场怎么走？";
  const dialect = "请问橘子洲在哪凯？五一广场啷个走？";
  assert.equal(translate(source, "travel").primary, dialect);
  assert.equal(translate(dialect, "travel", "h2m").primary, source);
  assert.equal(translate("请问长沙南站在哪里？").primary, "请问长沙南站在哪凯？");
});

test("重复释义的顺序不受线上词库的返回顺序影响", () => {
  const reversed = createConverter(Object.fromEntries(Object.entries(snapshot).reverse()));
  const result = reversed.convert("娭毑", "changsha", "daily", "h2m");
  assert.deepEqual(result.candidates.map(c => c.text), ["奶奶", "外婆", "阿姨"]);
  assert.equal(translate("喜欢就点赞。", "video").primary, "喜欢就点个赞咯。");
});

test("只在对应地区使用长沙例句，通用词与地区词分开显示", () => {
  const text = "我已经买书了";
  assert.equal(translate(text, "campus").primary, "我买哒书哒");
  assert.equal(translate("朋友", "daily", "m2h", "xiangtan").primary, "伙计");
  assert.equal(translate("吃饭", "daily", "m2h", "zhuzhou").primary, "呷饭");
  for (const region of ["xiangtan", "zhuzhou"]) {
    const result = translate(text, "campus", "m2h", region);
    assert.equal(result.primary, text);
    assert.ok(result.otherRegion);
    assert.equal(result.hits.length, 0);
  }
});

test("所有地区与场景的示例都能互译", () => {
  for (const region of Object.keys(regions)) {
    for (const scene of Object.keys(scenes)) {
      const words = engine.samples(region, scene, "m2h");
      const dialect = engine.samples(region, scene, "h2m");
      for (const [index, text] of words.entries()) {
        const result = translate(text, scene, "m2h", region);
        assert.ok(!result.otherRegion && result.hits.length, region + " " + text);
        assert.equal(result.primary, dialect[index]);
        assert.equal(translate(dialect[index], scene, "h2m", region).primary, text);
      }
    }
  }
});

test("在线词条被修改或移除后，不沿用原出处或恢复旧词", () => {
  const changed = createConverter({ 台阶: "新说法" });
  assert.equal(changed.records.length, 1);
  assert.equal(changed.records[0].url, "");
  assert.equal(changed.records[0].example, "");
  assert.equal(changed.convert("蜻蜓", "changsha", "daily", "m2h").hits.length, 0);
  assert.equal(translate("台阶").hits[0].entry.hunan, "阶基");
});
