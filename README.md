# 产品洞察收集器

Chrome 浏览器插件，随手记录产品洞察和待办项，AI 分析辅助梳理思路，为产品迭代提供信息输入。

## 功能

- **快速捕获**：选中网页文字右键「记录到洞察」，或快捷键 `Alt+N` 快速唤起记录弹窗
- **标签分类**：内置 需求 / Bug / 灵感 / 竞品 / 反馈 / 待办 标签，支持自定义标签
- **管理面板**：标签筛选、记录排序、完成状态管理、批量删除已完成
- **内联新建**：在面板直接输入文字创建记录，支持指定标签
- **标签编辑**：已有记录可随时新增或修改标签分类
- **AI 分析**：基于记录内容进行主题归类、优先级排序、盲区发现、迭代建议（支持选中部分记录分析）
- **导出**：一键导出 Markdown 格式报告
- **多厂商大模型**：支持 DeepSeek、通义千问、Kimi、Mimo、文心一言，API Key 独立配置

## 安装

### 1. 下载插件

点击页面右上角 **Code → Download ZIP**，下载后解压。

### 2. 加载到 Chrome

1. 打开 Chrome 浏览器，地址栏输入 `chrome://extensions/` 回车
2. 打开右上角 **开发者模式** 开关
3. 点击 **加载已解压的扩展程序**
4. 选择解压后文件夹中的 `product-insight-capture` 目录（包含 `manifest.json` 的那一层）
5. 工具栏出现灯泡图标即安装成功

> 如果工具栏没看到图标，点击拼图按钮（扩展程序）找到「产品洞察收集器」，钉选到工具栏。

## 使用

| 操作 | 快捷键 |
|------|--------|
| 快速记录 | `Alt + N` |
| 选中文字右键 | 右键菜单 → 记录到洞察 |
| 打开管理面板 | 点击插件图标 → 打开管理面板 |

### AI 分析配置

1. 点击插件图标打开 Popup
2. 选择模型厂商，填入 API Key
3. 模型和 Base URL 可留空使用默认值

## 项目结构

```
product-insight-capture/
├── manifest.json           # MV3 插件配置
├── background/
│   └── background.js       # Service Worker：上下文菜单、CRUD、标签管理、AI 分析
├── content/
│   ├── capture.js          # 记录弹窗源码
│   ├── capture.css         # 记录弹窗样式
│   └── content.js          # 合并后的 Content Script（由 build.js 生成）
├── panel/
│   ├── panel.html          # 管理面板页面
│   ├── panel.css           # 面板样式
│   └── panel.js            # 面板逻辑：记录列表、标签筛选、AI 分析、导出
├── popup/
│   ├── popup.html          # 弹窗设置页面
│   ├── popup.css           # 弹窗样式
│   └── popup.js            # 弹窗逻辑：API 配置
├── icons/                  # 插件图标 16/48/128px
└── build.js                # 构建脚本：合并 capture.js + 内联 CSS
```

### 构建

修改 `content/capture.js` 或 `content/capture.css` 后需要重新构建：

```bash
cd product-insight-capture
node build.js
```

## 技术栈

- Chrome Manifest V3
- Vanilla JS / CSS（无框架依赖）
- Shadow DOM（内容脚本样式隔离）
- chrome.storage.local（数据持久化）
- OpenAI 兼容 API（支持多家大模型厂商）
