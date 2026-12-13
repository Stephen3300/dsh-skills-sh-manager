# 功能演示视频分镜脚本（建议 3~5 分钟）

## 0:00 - 0:40 | 1. 插件安装与设置页入口
1. 在终端展示仓库首页 README 的一键安装命令并执行：
   ```sh
   dsh plugin --profile web add github:Splash-savage/dsh-skills-sh-manager
   ```
2. 启动 DSH WebUI（`dsh --profile web`），打开 **设置** 弹窗，展示左侧独立入口 **Skills.sh 技能管理**（含自定义图标）以及顶部显示的本机 DSH 技能目录路径（`~/.dsh/skills`）。

## 0:40 - 1:30 | 2. 搜索 Skills.sh 与异常态展示
1. 在「探索与安装」页输入关键词 `find-skills` 并搜索，展示加载态及结果卡片：
   - 技能名称（`find-skills`）
   - 技能简介（从 Skills.sh `SKILL.md` 提取）
   - 来源（`vercel-labs/skills`）
   - 安装量（格式化展示）
   - 可点击跳转的 `https://www.skills.sh/vercel-labs/skills/find-skills` 链接
2. 输入无结果关键词（如 `zzzz-nonexistent-skill`），展示空结果提示。

## 1:30 - 2:30 | 3. 安装技能、DSH 自动发现与重复覆盖确认
1. 点击 `find-skills` 的 **安装**，展示成功提示；在终端或文件管理器展示 `~/.dsh/skills/find-skills/SKILL.md` 及 `~/.dsh/skills/.skills-sh-manager.json`（证明所有写入严格局限在 DSH 技能目录内）。
2. 在 DSH 会话输入框输入 `/`（或查看「已安装技能」标签页的 **DSH 已发现** 标签），证明 DSH 无需修改源码即已自动发现该技能。
3. 返回「探索与安装」页再次点击 **覆盖安装**，展示 **确认覆盖安装** 弹窗，演示取消不落盘、确认后才覆盖安装。

## 2:30 - 3:30 | 4. 受管列表、检查更新、更新确认与卸载确认
1. 切换到「已安装技能」标签页，点击 **检查全部更新**，展示状态标签（最新 / 有更新 / 来源失效）与版本号哈希。
2. 若有新版本（或演示修改本地记录哈希模拟更新），点击 **更新**，展示 **确认更新技能** 弹窗（含版本哈希对比与失败自动回滚说明），确认后完成更新。
3. 点击 **卸载**，展示 **确认卸载技能** 弹窗（列出将删除的精确目录路径），确认后完成卸载并验证 `~/.dsh/skills/find-skills` 已移除。

## 3:30 - 4:30 | 5. 构建、类型检查与自动化测试结果
1. 在终端依次执行：
   ```sh
   npm run typecheck
   npm run build
   npm test
   ```
2. 展示 9 个测试文件、30 条自动化测试全部通过，重点口播：
   - 路径穿越 / Windows 保留名 / 符号链接逃逸拦截（`src/path-guard.test.ts`）
   - 安装 / 重复覆盖确认 / 更新失败回滚 / 来源失效 / 卸载（`src/skill-manager.test.ts`）
   - WebUI 确认弹窗门禁与 `lib/client.js` 加载验证（`src/client/SkillsManagerPanel.test.tsx`、`src/bundle-artifact.test.ts`）
