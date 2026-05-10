# Codex-Local-Bridge-ccSwitch

> Version: `v2.1`

一个给新手用的本地桥接工具。  
它把 `Codex GUI`、`ccSwitch` 和第三方模型接口连起来，让你可以在本机把 `DeepSeek` 或 `MiMo` 接进 Codex GUI。

## 这个项目能做什么

- 在本机启动一个本地代理接口
- 从网页里填写，或自动读取桌面上的 `deepseek.txt` / `mimo.txt`
- 把真实请求转发到 `DeepSeek` 或 `MiMo`
- 生成可直接粘贴到 `ccSwitch` 的 `auth.json` 和 `config.toml`
- 兼容 `Codex Responses API`，让 Codex GUI 能直接走本地桥接

---

## 新手快速开始

### 1. 先准备什么

你需要：

- Windows
- Node.js 20+
- 能正常访问你要用的模型接口
- `ccSwitch`
- `Codex GUI`

如果你想自动读取参数，请把模型信息放到桌面文件里：

- `deepseek.txt`
- `mimo.txt`

支持的常见写法例如：

```text
model: deepseek-v4-flash
api key: sk-xxxx
url: https://api.deepseek.com
```

```text
model: mimo-v2.5
key: tp-xxxx
url: https://token-plan-cn.xiaomimimo.com/v1
```

### 2. 安装依赖

在项目根目录执行：

```powershell
npm install
```

### 3. 启动本地桥接

双击：

```text
launchers\windows\win-start.bat
```

或者在终端执行：

```powershell
.\launchers\windows\win-start.bat
```

启动后会做这些事：

- 检查 Node / npm
- 自动安装生产依赖（如果缺失）
- 启动本地服务
- 打开管理页面

默认地址：

```text
http://127.0.0.1:15721
```

### 4. 在网页里确认模型配置

打开管理页后，检查：

- 当前 Provider 是 `DeepSeek` 或 `MiMo`
- `API Key` 正确
- `Base URL` 正确
- `Model` 正确

如果桌面 txt 文件内容正确，页面通常已经自动带出。

然后点击页面里的连接测试按钮，确认接口可用。

### 5. 导出给 ccSwitch

在管理页里找到导出区域，复制两段内容：

- `auth.json`
- `config.toml`

把它们粘贴到 `ccSwitch` 对应位置。

如果你当前选的是：

- `DeepSeek`，导出会是 `LocalProxy DeepSeek`
- `MiMo`，导出会是 `LocalProxy MiMo`

### 6. 在 Codex GUI 里使用

在 `ccSwitch` 保存后，打开 `Codex GUI`，选择通过 `ccSwitch` 配置好的模型提供方即可。

项目的核心目标是：

`Codex GUI -> ccSwitch -> Local Bridge -> DeepSeek / MiMo`

### 7. 常用脚本

查看状态：

```powershell
.\launchers\windows\win-status.bat
```

查看日志：

```powershell
.\launchers\windows\win-logs.bat
```

基础诊断：

```powershell
.\launchers\windows\win-doctor.bat
```

基础冒烟测试：

```powershell
.\launchers\windows\win-smoke-test.bat
```

收集日志：

```powershell
.\launchers\windows\win-collect-logs.bat
```

停止服务：

```powershell
.\launchers\windows\win-stop.bat
```

清理运行产物：

```powershell
.\launchers\windows\win-uninstall.bat
```

---

## 常见问题

### 1. 页面能打开，但连接测试失败

优先检查：

- `API Key` 是否完整
- `Base URL` 是否写对
- `Model` 是否存在
- 当前网络是否能访问目标接口

### 2. Codex GUI 里看到的是 Codex，自我介绍不是 DeepSeek / MiMo

这是正常现象。  
模型“真实后端是谁”和“它回答时自称什么”不是一回事。  
这个项目负责把请求转发出去，不负责强制改掉模型的人设回答。

### 3. DeepSeek 以前报过 `developer role` 错误

这个项目已经做了兼容处理。  
对于上游不支持的 `developer` 角色，会先归一化，再转发，避免 DeepSeek 直接拒绝请求。

---

## 技术说明

### 技术栈

- Node.js
- TypeScript
- Express
- PowerShell / Batch

### 主要接口

- `POST /v1/responses`
- `POST /v1/chat/completions`
- `GET /v1/models`
- `GET /admin/export/cc-switch`
- `POST /admin/test-connection`

### 实现原理

整体链路是：

`Codex GUI -> ccSwitch -> LocalProxy -> DeepSeek / MiMo`

本项目主要做了 4 件事：

1. 管理本地配置  
   包括 `Provider`、`API Key`、`Base URL`、`Model`

2. 兼容 Codex 请求格式  
   把 `responses` / `chat.completions` 请求整理成上游模型能接受的格式

3. 转发到真实模型接口  
   当前支持 `DeepSeek` 和 `MiMo`

4. 导出 `ccSwitch` 配置  
   自动生成可以直接粘贴的 `auth.json` 与 `config.toml`

### 为什么要做 role 归一化

Codex GUI 发出的请求里，可能会出现 `developer` 角色。  
但部分上游模型接口不接受这个角色，尤其是 `DeepSeek`。

所以这里会在转发前做归一化：

- `developer -> system`
- 未知角色 -> `user`

这样可以减少上游报错，保证 Codex GUI 更稳定地接入第三方模型。

### 目录结构

```text
src/                 核心源码
public/              Web 管理页
scripts/             打包、验证、VM 自动化
launchers/windows/   Windows 启动与维护脚本
launchers/linux/     Linux 脚本（保留代码结构，但当前不作为主使用路径）
docs/quickstart/     快速说明
```

### 参考开源仓库

本项目参考了这些思路：

- [7as0nch/mimo2codex](https://github.com/7as0nch/mimo2codex)
- [CAZAMA1/Codex-app-with-deepseek-perfectly](https://github.com/CAZAMA1/Codex-app-with-deepseek-perfectly)

重点参考点包括：

- 第三方模型接入 Codex 的桥接方式
- 不兼容角色的归一化处理
- 请求转发格式适配

---

## 当前版本

- Project name: `Codex-Local-Bridge-ccSwitch`
- Version: `v2.1`

## 后续开发说明

从现在开始，此项目后续开发将以 GitHub 仓库为主：

- [zpis666/Codex-Local-Bridge-ccSwitch](https://github.com/zpis666/Codex-Local-Bridge-ccSwitch)
