# Claude Skills

个人 Claude Code 技能合集。

## 技能列表

### nano-banana — 万相文生图

调用阿里云百炼万相 API (`wanx2.1-t2i-turbo`) 自动生成图片。新用户免费 500 张。

**快速安装：**

```bash
mkdir -p ~/.claude/skills
cp -r skills/nano-banana ~/.claude/skills/
```

然后配置 API Key：

```bash
cp skills/nano-banana/.env.example ~/.claude/skills/nano-banana/.env
# 编辑 ~/.claude/skills/nano-banana/.env 填入 DASHSCOPE_API_KEY
```

**使用：**

在 Claude Code 对话中描述你想要的图片即可，Claude 会自动调用技能生成。
