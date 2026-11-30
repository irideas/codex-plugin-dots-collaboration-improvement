# 回复辅助程序与发送结果

每条回复的格式和普通发送动作见 SKILL.md。只有需要程序辅助接口或处理实际发送异常时，读本页。

## 先固定内容与授权

先核消息事实、具体主题、目标会话和已获授权的动作。发送接口与文本之外的参数由调用方固定；草稿只提供完整文字。程序负责确定性格式、时间与同文本条件，主题含义、事实核证、必要批准和回执解释由执行者完成。

读取当前机器参数 `assets/reply-format.json`和实际脚本版本。用可信当前 UTC 时钟，保留草稿原样；检查期间改字或跨分钟，取得当前时间重新检查。

## checkReply

标准 JavaScript 函数位于`scripts/check-reply.js`：

```js
const result = checkReply({ text, rule, nowIso });
```

输入为完整文字、机器参数对象和可信 UTC ISO 字符串（例如由当前运行环境时钟取得的值）。返回：
- `ok`、`errors`、`warnings`；
- 原样 `text`；
- `rule_version`、`checked_at_utc`、`expected_beijing`。

`ok: false` 时按具体错处修正再核。日期、时分、空主题、正文等明确错误在 errors；短数字串可能是日期、范围或比例时给 `DATE_LIKE_REVIEW` 提示，由人或执行者按含义判断。主题确实含日期则改写；第1—3章、方案1/2等有明确业务含义时按实际含义处理。程序保留原文，不自动改写。

在技能根目录可作纯检查：
```sh
node scripts/check-reply.js < input.json
```
输入 JSON 包含 text、rule、nowIso。退出码0表示纯检查通过，1表示检查未通过，2表示输入解析或命令行错误。固定时间的样例 `tests/fixtures/reply-input.json`只供回放；真实发送换成当前可信时钟。

## sendCheckedReply 与同文本条件

调用方先对完整文字作内容核证并处理含义提示，再将已授权的发送函数和可信时钟注入：

```js
const result = await sendCheckedReply(
  { text: reviewedText, rule },
  {
    clock: async () => trustedUtcNow(),
    send: async exactText => authorizedSendToFixedConversation(exactText)
  }
);
```

这里两个函数名表示调用方已有端口，需接入实际可用工具；这个示意本身不会发送。发送函数中固定收件范围及其他参数，只将 exactText 原样传入。接线时以替身收集参数，核收到的字符串与检查返回的 text 完全相同，再用于已获授权的实际工作。

程序在调用发送前两次取时核对。跨分钟或时钟失败在调用前停住；当前时分下复核后再走已批准动作。调用发出后到实际服务接收的网络延迟属于服务路径，按真实回执说明。

结果分别处理：
- `blocked`：未调用发送。查看缺端口、时钟或格式错误，修正受影响处。
- `send-result`：发送回调已经返回。继续读取真实回执，确认成功、失败或仍待处理；函数返回本身不声明送达。
- `send-uncertain`：回调已被调用，可能已经生效后才报错。先查实际消息或服务状态，确定哪些已发生再决定后续。

发送前报告通过的文字就是交给回调的文字。需要改字就重新核整条消息；回执不明先查，避免重复发送。

## 可用运行方式

Node 可通过 require 导出两个函数。支持标准 JavaScript 的宿主也可按其允许方式读取已核脚本并在局部作用域载入函数；脚本核心不依赖文件系统和网络。Node CLI 的 stdin、stdout 只属于命令行适配。

需要命令行时由调用方提供技能根目录；相对文件关系随整包保留。缺脚本运行能力时，按 SKILL.md 直接检查并用授权工具发送普通消息；本次确实依赖该辅助路径的部分受阻时，报告具体限制。

## 验证范围

程序测试 `tests/run-tests.js`使用固定时钟、假发送和本地 CLI，验证纯函数、同文本传递及返回分支。它不测文稿质量、事实真伪、用户授权、自动加载或真实送达。方法行为验证在 tests 的工作用例中另作观察。真实消息路径仅在正常已授权工作中核验。
