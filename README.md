# save-web-html

将网页保存为可离线预览的 HTML 文件。默认导出的电脑端随浏览器窗口自适应，缩放时按原站布局实时重排；手机端保持 400px 宽度预览。需要对照设计稿时，可以单独指定固定尺寸。

## 安装到 Codex

需要 Node.js 22+ 和 npm。以下命令适用于 macOS 或 Linux，需要有仓库读取权限。若已安装同名 Skill，请先检查本地版本，避免覆盖修改。

```sh
git clone https://github.com/aidenduan-growth/save-web-html.git ~/.codex/skills/save-web-html
cd ~/.codex/skills/save-web-html
npm install --no-save playwright
npx playwright install chromium --only-shell
```

在 Codex 新对话中输入「用 $save-web-html 保存 https://example.com/ 的电脑端和手机端页面」。电脑端默认自适应窗口。若要固定宽度做设计对比，说明具体尺寸，例如 1440×900。

## 命令行

在仓库目录运行以下任一命令。输出文件按域名和设备命名，固定尺寸会写入文件名，重名时自动追加编号。

```sh
node scripts/save.cjs https://example.com/ ./outputs both
node scripts/save.cjs https://example.com/ ./outputs pc
node scripts/save.cjs https://example.com/ ./outputs pc 1920x1080
node scripts/save.cjs https://example.com/ ./outputs mobile 390x844
```

`both` 和单独的 `pc` 在不写尺寸时，电脑端为自适应。写出 `WIDTHxHEIGHT` 时，该端预览宽度锁定为指定宽度，高度仍跟随窗口；指定高度只作为抓取视口。手机端默认宽 400px。`pc auto` 与省略尺寸相同。

## 离线预览范围

脚本滚动加载单页，尝试嵌入样式、图片、字体与直连音视频，并恢复部分动画、标签、折叠和轮播。样式表里的媒体查询会保留，因此自适应电脑端会随当前窗口使用原站断点。依赖原站脚本计算的尺寸，以及抓取当下选中的响应式图片，打开后不会再变。音视频默认每页合计 80 MiB，可通过环境变量 MEDIA_MB 调整。超限或下载失败的资源可能仍需联网。离线检查中的 metadataLoaded 表示已加载媒体元数据，不能证明完整播放。

仅保存可信且有权存档的网页。快照移除原站脚本，登录、提交、直播和复杂应用交互依赖原站。分享前请检查外链和临时资源地址。

## 项目来源

导出核心改编自 [pumi-hub/stunning-sniffle](https://github.com/pumi-hub/stunning-sniffle/blob/d15bc645412199102e9f089592566c182027ec13/scripts/export.cjs)，增加电脑端自适应导出、固定尺寸对比、双端批量导出和重名保护。
