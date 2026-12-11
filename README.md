# Simplified X

Simplified X 是一款 Chrome 扩展，为 X 提供紧凑的左对齐布局，并支持将推文和文章翻译成中文。

## 功能

- 将桌面端左侧导航收窄为图标栏，时间线紧贴导航栏，隐藏右侧推荐区。
- 在推文和文章的 Grok 按钮前添加翻译按钮。空间充足时，译文显示在原文右侧。窗口较窄时，译文显示在原文下方。再次点击可隐藏译文。
- 在右下角 Grok 按钮上方提供「翻译整页」，翻译当前页面已加载的推文和文章。点击「还原整页」可隐藏这些译文。

## 本地安装

1. 克隆仓库，或从 GitHub 下载源代码并解压。

   ```sh
   git clone https://github.com/leavingme/simplified-x.git
   ```

2. 在 Chrome 打开 `chrome://extensions`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择仓库中的 [`chrome` 目录](chrome/)。
4. 打开或刷新 X。更新代码后，在扩展管理页点击「重新加载」，再刷新 X。

## 翻译设置

在 Chrome 的扩展程序选项中打开「Simplified X 设置」，可填写 DeepL API Free 或 Pro 密钥。密钥存储在 Chrome 的本地扩展存储中，并发送给 DeepL 进行身份验证。

未配置 DeepL 密钥，或 DeepL 返回配额已用完时，扩展会使用 Google Translate。翻译请求会将待翻译文本发送给当前使用的翻译服务。服务限流时，扩展会在页面上显示提示。

## 开发说明

本分支的改动位于 [`chrome/`](chrome/)。日期版本号见[扩展清单](chrome/manifest.json)，布局要求和验证步骤见[开发说明](chrome/.agents/AGENTS.md)。

## 致谢

本项目基于 Bruno Lemos 的 [Simplified Twitter](https://github.com/brunolemos/simplified-twitter)。上游项目提供其浏览器商店版本的下载链接。

[MIT 许可证](LICENSE)
