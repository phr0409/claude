---
name: nano-banana
description: 使用阿里云百炼万相 API (wanx2.1-t2i-turbo) 自动生成图片。当用户想要生成图片、创建图像、画图、AI绘图、生成海报时使用。
argument-hint: "[图片描述]"
allowed-tools: ["Bash(node:*)"]
---

# 万相文生图技能

## 安装

```bash
# 克隆仓库并安装技能到用户全局目录（所有项目通用）
git clone https://github.com/phr0409/claude.git /tmp/claude-skills
mkdir -p ~/.claude/skills
cp -r /tmp/claude-skills/skills/nano-banana ~/.claude/skills/
rm -rf /tmp/claude-skills
```

## 前置条件

阿里云百炼 API Key（新用户免费 500 张）：

1. 访问 **https://bailian.console.aliyun.com/#/api-key**
2. 创建 API Key 并复制
3. 创建 `~/.claude/skills/nano-banana/.env`，写入:
   ```
   DASHSCOPE_API_KEY=你的Key
   ```

## 参数

| 参数 | 说明 | 默认值 | 可选值 |
|------|------|--------|--------|
| 描述文本 | 图片内容（支持中文） | 必填 | 任意文字 |
| 宽高比 | 图片比例 | 1:1 | 1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3 |
| 数量 | 一次生成几张 | 1 | 1-4 |
| 种子 | 随机种子（可复现） | 随机 | 任意数字 |
| 负向词 | 不希望出现的内容 | 无 | 任意文字 |

## 生成结果

图片保存到当前项目 `output/` 目录，文件名：`wanx_日期时间.png`

## 调用命令

```bash
node ~/.claude/skills/nano-banana/scripts/generate.js "提示词" --aspect-ratio "16:9"
```
