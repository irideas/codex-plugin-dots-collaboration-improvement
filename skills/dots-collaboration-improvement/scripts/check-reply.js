"use strict";

function checkReply(input) {
  const errors = [], warnings = [];
  const add = (code, message) => errors.push({ code, message });
  const hasVisible = value => value.replace(/[\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Mark}\p{Cc}\u2800]/gu, "").length > 0;
  if (!input || typeof input !== "object") {
    return { ok: false, errors: [{ code: "INPUT_INVALID", message: "输入须为对象" }], warnings, text: null };
  }
  const { text, rule, nowIso } = input;
  const expectedRule = {
    schema_version: 1,
    first_line: "【{theme}｜{time}】",
    time_zone: "Asia/Shanghai",
    date_in_header: false,
    require_body: true,
    clock_source: "trusted-utc-iso",
    time_match: "same-minute-at-send-invocation"
  };
  if (!rule || typeof rule !== "object" ||
      typeof rule.rule_version !== "string" || !rule.rule_version.trim() ||
      Object.entries(expectedRule).some(([k, v]) => rule[k] !== v)) {
    add("RULE_INVALID", "缺少现行规则或规则版本不受本检查器支持");
  }
  let expectedTime = null;
  const utcPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
  let nowMs = typeof nowIso === "string" && utcPattern.test(nowIso) ? Date.parse(nowIso) : NaN;
  if (Number.isFinite(nowMs)) {
    const normalized = nowIso.includes(".")
      ? nowIso.replace(/\.(\d+)Z$/, (_, digits) => "." + digits.padEnd(3, "0") + "Z")
      : nowIso.replace(/Z$/, ".000Z");
    if (new Date(nowMs).toISOString() !== normalized) nowMs = NaN;
  }
  if (!Number.isFinite(nowMs)) {
    add("CLOCK_INVALID", "须提供可信时钟取得的UTC ISO时间，不能用草稿自报时间");
  } else {
    const d = new Date(nowMs + 8 * 60 * 60 * 1000);
    expectedTime = String(d.getUTCHours()).padStart(2, "0") + ":" +
      String(d.getUTCMinutes()).padStart(2, "0");
  }
  if (typeof text !== "string") {
    add("TEXT_INVALID", "完整草稿须为字符串");
  } else {
    const lines = text.split(/\r?\n/);
    const match = /^【([^【】｜\r\n\u2028\u2029]+)｜(\d{2}):(\d{2})】$/u.exec(lines[0]);
    if (!match) {
      add("HEADER_FORMAT", "首行必须只写【具体主题｜HH:mm】，正文另起一行");
    } else {
      const theme = match[1];
      const hh = Number(match[2]), mm = Number(match[3]);
      if (!hasVisible(theme) || theme.trim() !== theme ||
          /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069\ufeff]/u.test(theme)) {
        add("THEME_INVALID", "主题不能为空、首尾留白或含不可见控制符");
      }
      if (hh > 23 || mm > 59) add("TIME_INVALID", "时分须为24小时制有效数值");
      else if (expectedTime && match[2] + ":" + match[3] !== expectedTime) {
        add("TIME_MISMATCH", "首行时间与本次发送时的北京时间不符");
      }
      if (/\d{4}([-/.])\d{1,2}\1\d{1,2}|\d{4}年\d{1,2}月(?:\d{1,2}日)?|\d{1,2}月\d{1,2}日/u.test(theme)) {
        add("DATE_IN_HEADER", "首行不带日期；正文可按工作需要写日期");
      } else if (/\d{1,4}[-/]\d{1,2}/u.test(theme)) {
        warnings.push({ code: "DATE_LIKE_REVIEW", message: "短数字串可能是日期、范围或比例，须核含义；不自动判日期" });
      }
    }
    if (!hasVisible(lines.slice(1).join("\n"))) add("BODY_MISSING", "正文须从下一行开始且有可见内容");
  }
  return {
    ok: errors.length === 0, errors, warnings,
    text: typeof text === "string" ? text : null,
    rule_version: rule && typeof rule.rule_version === "string" ? rule.rule_version : null,
    checked_at_utc: Number.isFinite(nowMs) ? new Date(nowMs).toISOString() : null,
    expected_beijing: expectedTime
  };
}

/* Caller injects a trusted clock and an already-authorized sender. No discovery or retry. */
async function sendCheckedReply(input, ports) {
  if (!ports || typeof ports.clock !== "function" || typeof ports.send !== "function") {
    return { status: "blocked", sendInvoked: false,
      errors: [{ code: "PORTS_MISSING", message: "缺可信时钟或已获授权发送接口" }] };
  }
  let checked;
  try {
    checked = checkReply({ ...input, nowIso: await ports.clock() });
    if (!checked.ok) return { status: "blocked", sendInvoked: false, check: checked };
    checked = checkReply({ text: checked.text, rule: input.rule, nowIso: await ports.clock() });
    if (!checked.ok) return { status: "blocked", sendInvoked: false, check: checked };
  } catch (error) {
    return { status: "blocked", sendInvoked: false,
      errors: [{ code: "PRECHECK_ERROR", message: String(error.message || error) }] };
  }
  const checkedText = checked.text;
  try {
    const receipt = await ports.send(checkedText);
    return { status: "send-result", sendInvoked: true, check: checked, receipt };
  } catch (error) {
    // Send may have taken effect before throwing. Never automatically retry.
    return { status: "send-uncertain", sendInvoked: true, check: checked,
      error: String(error.message || error) };
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { checkReply, sendCheckedReply };
  if (typeof require !== "undefined" && require.main === module) {
    try {
      const input = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
      const result = checkReply(input);
      process.stdout.write(JSON.stringify(result, null, 2) + "\n");
      process.exitCode = result.ok ? 0 : 1;
    } catch (error) {
      process.stdout.write(JSON.stringify({ ok: false, errors: [{ code: "CLI_INPUT", message: String(error.message || error) }] }) + "\n");
      process.exitCode = 2;
    }
  }
}

