# Dots 协作改善插件

这套技能帮助 ChatGPT Dots 澄清目的、核查事实、交接工作和审阅交付。从 [SKILL.md](skills/dots-collaboration-improvement/SKILL.md) 进入；用法、参考文档和脚本见[技能 README](skills/dots-collaboration-improvement/README.md)。仓库名称包含 Codex，不改变技能仅用于 ChatGPT Dots 的范围。

## 基线与检查

`v1.1.4` 对应插件 1.1.4 的公开源码基线，技能版本为 3。两份清单省略了作者联系邮箱，其余发布包文件原样保留。仓库根 README 只用于维护，不随插件打包。

在仓库根目录用 Node.js 运行：

```sh
node skills/dots-collaboration-improvement/tests/check-package.js
node skills/dots-collaboration-improvement/tests/run-tests.js
```

## 维护与发布

从 `main` 新建工作分支。提交 PR，检查通过后合入，并删除已合并的远程工作分支。这里是后续维护的源码来源，资料空间里的旧稿仅保留为历史参考。

Git 提交、PR 合入和标签都不会自动更新 ChatGPT 插件。需要发布时，从审定的提交取 `plugin.json`、`.codex-plugin/`、`assets/` 和 `skills/` 打包，通过 Plugin Creator 更新原私有插件，并记录对应提交与发布版本。
