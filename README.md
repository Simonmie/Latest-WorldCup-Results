# World Cup Live for VS Code

一个尽量轻量的 VS Code 插件，用来在编辑器内查看世界杯最新比赛动态。

## 功能

- 在底部状态栏显示最近结束或正在进行中的比赛比分。
- 在状态栏悬浮提示中展示今日或昨日的比赛结果。
- 在左侧活动栏固定后，展示更详细的比赛动态面板。
- 支持手动刷新和自动定时刷新。
- 数据源使用公开可读接口：`https://worldcup26.ir/get/games` 与 `https://worldcup26.ir/get/teams`。

## 界面说明

- 状态栏：显示一场焦点比赛，优先级为 `进行中 > 最近结束 > 最近即将开始`。
- 悬浮提示：展示今日比赛；若今日没有比赛，则退回展示昨日赛果或最近赛程。
- 侧边栏：提供焦点比赛、进行中、今日比赛、昨日赛果和后续赛程等更完整信息。

## 配置项

插件支持以下设置：

- `worldCupLive.refreshIntervalSeconds`: 自动刷新间隔，默认 `60` 秒，最小 `30` 秒。
- `worldCupLive.language`: 队名语言，默认 `en`，可选 `en` 或 `fa`。

## 本地开发

```bash
npm install
npm run compile
```

然后在 VS Code 中执行：

1. 打开本项目目录。
2. 按 `F5` 启动 Extension Development Host。
3. 在新窗口中观察底部状态栏与左侧 `世界杯` 视图。

## 打包

```bash
npm run package
```

打包前请先确认 `package.json` 中这些字段已经替换成你自己的信息：

- `publisher`
- `repository`
- `bugs`
- `homepage`

执行后会生成 `.vsix` 文件，可用于本地安装或上传到 VS Code Marketplace。

## 发布到 VS Code Marketplace

1. 到 [Visual Studio Marketplace Publisher Management](https://marketplace.visualstudio.com/manage) 创建你的发布者。
2. 将 `package.json` 里的 `publisher` 改成你创建的发布者 ID。
3. 安装并登录发布工具：

```bash
npx vsce login <your-publisher-id>
```

4. 发布：

```bash
npx vsce publish
```

如果你只想先手动上传，也可以先执行：

```bash
npx vsce package
```

## 数据源说明

- 当前实现默认接入 `worldcup26.ir` 的公开读接口。
- 该接口为开源项目提供的免费 REST API，读请求无需 API Key。
- 如果未来接口结构变动，可在 `src/dataService.ts` 中替换为其他公开足球赛事 API。
