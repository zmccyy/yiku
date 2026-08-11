# 忆库

一个人的小说库房。只存放已完成的小说,无账号体系。

网址:https://zmccyy.github.io/yiku/

术语见 [`CONTEXT.md`](CONTEXT.md),决策见 [`docs/adr/`](docs/adr/),范围见 [`PLAN.md`](PLAN.md)。

## 入库(把一部小说存进来)

在 GitHub 网页上就能完成,不用装任何东西:

1. 打开仓库的 [`novels/`](novels) 目录 → **Add file** → **Create new file**
2. 文件名填 `<标题>.md`(例:`夜行电车.md`)
3. 粘贴内容,格式如下:

```md
---
title: 夜行电车
date: 2026-08-11
tags: [噩梦, 飞行]
---

正文从这里开始。
```

4. **Commit changes** → 1-2 分钟后自动上线

`tags` 可以留空写 `tags: []`。预置标签:噩梦 / 飞行 / 校园 / 重复梦,想加新的直接写。
`novels/_模板.md` 是模板,下划线开头的文件不会出现在网站上。

正文段落之间空一行。如果粘贴稿整篇没有空行,生成时会把每个换行当作分段。

## 站点

- **首页**:全部小说(标题、日期、标签、字数),按标签筛选,「去 DeepSeek 写」按钮
- **阅读页**:每部小说一页,衬线字体、宽行距、首行缩进
- **昼夜模式**:跟随系统,右上角可手动切换,选择记在本地

## 本地预览

```bash
npm install
npm run preview     # 生成到 _site/ 并起一个本地服务器
```

`npm run build` 只生成,默认网址前缀 `/yiku`;`node build.mjs --base=` 生成无前缀版本,`--base=xxx` 换前缀(开头别加斜杠)。

## 结构

```
novels/            小说 Markdown —— 唯一事实来源
build.mjs          生成器:novels/*.md → _site/
assets/            样式与脚本(原样拷贝)
.github/workflows/ 推送到 main 即自动部署到 GitHub Pages
```

托管在 GitHub Pages(免费)。大陆访问太慢时可换 EdgeOne 国际版 + 域名,只换部署目标,内容零迁移(见 ADR 0001)。
