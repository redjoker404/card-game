# card game

**烬域 · 出刀对决** —— 一款支持人机对战与局域网联机的 Windows 卡牌游戏。

![card game 主界面](docs/preview.png)

十滴血、同时出牌、每回合三十秒。围绕 **出刀、蓄力、振刀、回血、洗牌** 五种卡牌展开攻防：是攒满蓄力一刀定胜负，还是用振刀反制对手的致命一击？既可以挑战 AI，也可以和同一局域网内的朋友开房对决。

## 特性

- **快节奏对战**：双方同时出牌，每回合限时 30 秒，时间到未确认视为跳过。
- **五种卡牌**：出刀、蓄力、振刀、回血、洗牌，规则简单但包含读牌与博弈。
- **人机对战**：内置 AI 对手，离线即可游玩。
- **局域网联机**：房主创建房间并生成房间码，对方输入房间码即可加入，无需账号或外部服务器。
- **个性化角色**：6 套默认头像，支持上传 PNG / JPG / WEBP 自定义头像与角色名，配置自动保存。
- **完整的游戏内说明**：内置卡牌图鉴与规则说明，随时查看。

## 玩法规则

- 双方各有 **10 点生命**，开局各拿 **4 张手牌**（其中一张为常驻的「出刀」）。
- 每回合双方 **同时选择一张牌**，限时 **30 秒**；双方确认或倒计时结束后同时亮牌结算。
- 从第 **2 回合** 起，每回合开始时双方各抽 1 张牌。
- 时间到仍未确认则本回合不出牌。
- 先将对手生命降至 0 的一方获胜。

| 卡牌 | 效果 |
| --- | --- |
| **出刀** | 常驻于玩家手牌中，每人各一张。造成等同于当前蓄力的伤害，结算后蓄力重置为 1。 |
| **蓄力** | 出刀蓄力 +1。 |
| **振刀** | 仅本回合有效。若对手本回合打出「出刀」，你不受此次伤害，并反弹一半伤害（四舍五入）；对手未出刀则失效。 |
| **回血** | 回复 2 点生命，上限 10 点。 |
| **洗牌** | 双方弃掉除「出刀」外的手牌，并各自重新凑满 5 张手牌。 |

> 完整说明见 [`玩法.txt`](玩法.txt) 以及游戏内的「规则说明」。

## 局域网联机

1. 双方连接到同一 Wi‑Fi / 局域网，并都打开桌面版游戏。
2. 房主选择「多人联机」→「创建房间」，把生成的房间码（格式如 `AB12-CD34`）发给对方。
3. 对方选择「多人联机」→「加入房间」，输入房间码后加入对决。
4. 若无法连接，请检查 Windows 防火墙是否为游戏放行，或确认双方确实处于同一网络。

联机为点对点局域网模式，不依赖外部服务器；每个房间支持 1 名房主和 1 名挑战者。

## 快速开始

本仓库仅包含源码与打包脚本，按以下步骤即可在本地运行或生成安装包。

### 环境要求

- Windows 10 / 11 x64
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)（Windows 11 通常已预装）

### 从源码运行

```powershell
dotnet run --project desktop/EmberDuel.csproj -c Release
```

### 发布与打包

生成自包含的桌面端程序到 `dist/`：

```powershell
dotnet publish desktop/EmberDuel.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o dist
```

再执行打包脚本，生成安装器和离线安装包：

```powershell
powershell -ExecutionPolicy Bypass -File .\installer\pack-release.ps1
```

可分享的产物位于 `release\distribute\`，包含：

- `EmberSetup.exe` — 安装器
- `ember-release.zip` — 离线游戏包
- `install-config.json` — 安装配置

安装器默认使用同目录下的离线包，安装到 `%LocalAppData%\EmberDuel`；也可以把 `ember-release.zip` 上传到支持直链下载的位置，并在 `install-config.json` 中设置 `downloadUrl`，改为在线下载安装。

## 项目结构

| 路径 | 说明 |
| --- | --- |
| `desktop/` | Windows 桌面客户端（.NET 8 + WinForms + WebView2） |
| `desktop/Program.cs` | WebView2 窗口与前后端消息桥接 |
| `desktop/GameHub.cs` | 局域网房间、房间码与 WebSocket 消息转发 |
| `desktop/RoomCode.cs` | 房间码编解码（IPv4 + 端口） |
| `desktop/wwwroot/` | 前端界面、卡牌规则、头像资源与交互逻辑 |
| `installer/` | 安装器源码与发布打包脚本 |
| `docs/preview.png` | README 主界面预览图 |
| `玩法.txt` | 原始规则文档 |

构建产物目录（`bin/`、`obj/`、`dist/`、`release/`）已通过 `.gitignore` 排除，不会提交到仓库。

## 技术栈

- **桌面端**：C# / .NET 8 / WinForms / WebView2
- **界面**：HTML / CSS / JavaScript
- **局域网联机**：HttpListener + WebSocket
