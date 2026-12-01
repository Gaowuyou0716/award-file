# 获奖档案 · Award File

> 你的比赛和证书，记一次，到处能用。

一个**纯本地运行**的个人获奖记录工具：录入竞赛、证书、荣誉，自动生成统计图表，并一键导出简历条目、A4 成果清单和申报表格。

不联网、不注册、不上传，所有数据保存在你自己的电脑上。

---

## 功能

### 记录

- **一句话录入**：输入 `蓝桥杯 省一 2025.4`，自动拆出竞赛 / 级别 / 等次 / 时间
- 新增、编辑、删除（删除后 6 秒内可撤销）
- 类型、级别、年份筛选 + 关键词搜索
- **上传证书原件**：图片单独存储，列表不加载，按需「查看原图」

### 概览

- 问候语 + 每日励志句（可手动换一句）
- 核心指标、类型 × 级别矩阵、年度分布、成长时间轴

### 统计

- 年度趋势、类型占比、级别分布、竞赛分布、年度 × 月份热力图
- 图表为手写 SVG，**零第三方图表库**

### 输出

- **简历条目**：按「级别 → 等次 → 时间」排序，一键复制
- **成果清单 A4**：打印或存 PDF，按类型分组，断页不切断条目
- **申报表格**：导出 CSV，Excel 直接打开不乱码

### 外观

- 浅色 / 深色 / 跟随系统
- 字体：Segoe UI（拉丁与数字）+ Noto Sans SC（中文，含 Medium 500）

---

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 界面 | 原生 HTML / CSS / JavaScript | 无框架、无构建步骤，改一行刷新即可 |
| 存储 | IndexedDB（记录 + 原图分表） | 降级到 localStorage 兜底 |
| 桌面壳 | Electron + electron-builder | 通过自定义协议 `app://award/` 加载页面 |
| 图表 | 手写 SVG | 颜色走 CSS 变量，自动跟随深色模式 |

> 为什么用自定义协议而不是 `file://` 或本地端口：
> `file://` 下 IndexedDB 受限；`http://127.0.0.1:随机端口` 每次启动源都会变，用户数据会丢失。
> `app://` 是一个稳定且被浏览器视为安全来源的协议，数据才能长期保存。

---

## 目录结构

```
award-file/
├── app/                  纯前端应用（可直接用浏览器打开）
│   ├── index.html
│   ├── css/app.css
│   ├── js/
│   │   ├── db.js         数据层（IndexedDB + 降级）
│   │   ├── parse.js      一句话录入解析
│   │   ├── charts.js     SVG 图表
│   │   ├── output.js     简历 / 打印 / CSV
│   │   └── app.js        界面与逻辑
│   ├── serve.ps1         本地预览服务（零依赖）
│   └── 启动.bat
├── build/                图标、NSIS 安装脚本片段
├── docs/                 使用说明、策划案
├── main.js               Electron 主进程
└── package.json          electron-builder 配置
```

---

## 本地开发

### 只跑网页版（推荐，最快）

双击 `app/启动.bat`，或手动起一个静态服务：

```powershell
cd app
powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1
```

浏览器打开 `http://127.0.0.1:8791`。

### 跑桌面版

```powershell
npm install
npm start
```

> 若打包时提示找不到 Electron 运行时（部分 npm 版本的脚本执行策略会跳过安装脚本），补一步：
>
> ```powershell
> node node_modules/electron/install.js
> ```

### 打包

```powershell
npm run dist
```

产物在 `dist/`：NSIS 安装包 + 免安装 ZIP。

> 国内网络建议设置镜像：
> `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`
> `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`

---

## 数据与隐私

- 所有数据保存在本机，程序不发任何网络请求
- 数据目录：`%APPDATA%\获奖档案`
- 备份这个目录 = 备份全部数据（含证书原图）

---

## 已知问题

**个别 Windows 机器上双击 exe 无反应**：Chromium 沙箱初始化失败（事件日志 `0x80000003`）。
安装包已通过带 `--no-sandbox` 参数的快捷方式规避；免安装版请用 `启动.bat` 启动，不要直接双击 exe。

**安装包不能在 OneDrive 等同步目录里运行**：会报 `Error writing temporary file`。复制到本地目录再装。

更多见 [docs/使用说明.md](docs/使用说明.md)。

---

## License

[MIT](LICENSE)
