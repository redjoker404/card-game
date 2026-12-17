# card game

一个可通过局域网来实现简单对战的卡牌游戏。

## 玩法

详见 [玩法.txt](玩法.txt)。

## 项目结构

- `desktop/`：Windows 桌面客户端（.NET 8 + WebView2 + 前端页面）
- `installer/`：安装器源码与发布打包脚本
- `玩法.txt`：卡牌规则与玩法说明

> 构建产物（`bin/`、`obj/`、`dist/`、`release/`）已通过 `.gitignore` 排除，可在本地构建生成。
