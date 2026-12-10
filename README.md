# 股票收益智能计算器 | Stock Profit Calculator

面向个人交易复核的轻量化金融计算工具。无需注册，即可在浏览器中计算股票净收益、管理分批交易、识别交易凭证，并对历史记录进行统计与备份。

[在线使用](https://mzhan9470-png.github.io/HHH.github.io/) · [源代码](https://github.com/mzhan9470-png/HHH.github.io)

## 核心功能

| 模块 | 功能 |
| --- | --- |
| 收益计算 | 买卖费用、净收益、收益率、最低保本卖价、小数股数 |
| 分批交易 | FIFO 成本分摊、成交明细、已实现收益 |
| 凭证识别 | 浏览器内 PDF / 图片 OCR，人工核对后录入 |
| 汇率转换 | 美元与人民币折算，自动汇率和手动汇率 |
| 数据管理 | 本地历史、搜索筛选、JSON / CSV 导入导出与备份 |
| 离线使用 | PWA 基础缓存与设备安装 |

## 技术架构

- HTML5 / CSS3 / JavaScript：响应式前端与交互。
- BigInt：固定精度金额计算。
- Tesseract.js / PDF.js：图片和 PDF 凭证处理。
- LocalStorage / Service Worker：本地记录与基础离线缓存。
- Node.js / GitHub Actions / GitHub Pages：测试、构建、部署；另有独立服务器部署示例。

## 项目定位与边界

本项目用于交易计算与复核，不提供证券交易、行情预测或投资建议。记录默认保存在当前浏览器，不提供云同步。

## 原始项目与维护说明

纯静态应用，无服务器、无登录要求。原项目复制自 [pitt39633-create/HHH.github.io](https://github.com/pitt39633-create/HHH.github.io)，保留原 Git 提交历史；当前维护仓库为 [mzhan9470-png/HHH.github.io](https://github.com/mzhan9470-png/HHH.github.io)。

## 使用

- 单笔买卖支持 5 位小数股数，计入两侧手续费、收益率与最低保本卖价。
- 默认手动填写每笔费用；在“设置与备份”保存自己的买卖收费规则后，可选用自动计算。公式为固定费 + 每股费 × 股数 + 成交金额 × 费率，再应用最低和最高费用。这是用户配置的估算规则，复杂的按成交笔数、税种或阶梯收费请按实际账单手填。
- 分批账本一次跟踪一个标的，按录入顺序使用 FIFO 分摊买入成本及费用，禁止超卖。与单笔历史分别备份。
- PDF/图片在浏览器内处理。提取结果可编辑，勾选人工核对后才能填入。PDF 每页分别显示结果，同一页有多笔交易时请人工区分。
- 历史可搜索、筛选、统计、导出 JSON/CSV，并支持旧版 JSON 导入。CSV 文本增加公式转义。
- 首次打开后启用 PWA 基础缓存，支持离线计算与查看本地记录。OCR 语言包、PDF 字体资源及实时汇率需要网络。

## 旧数据迁移

1. 在 [旧站](https://pitt39633-create.github.io/HHH.github.io/) 点击导出 JSON。
2. 在新站“历史记录”导入 JSON，可选择追加去重、追加全部、替换或取消。
3. 核对记录总数、美元金额与保存时汇率。旧记录不会按当前汇率重新计算。

继续使用 `stock_ocr_records_v1`、`stock_rate_cache_v1` 和 `stock_manual_rate_v1` 键名。不同 GitHub Pages 主机名之间不会共享 localStorage，需要通过导出/导入迁移。存储无效时保留原始值并报告错误；“导出全部本地原始备份”可用于排查。导入/删除前建立本地快照，分批账本保留最近一次快照。清理浏览器会移除本机数据，请定期导出到文件。

## 汇率与计算边界

汇率来自 [ExchangeRate-API Open Access](https://www.exchangerate-api.com/docs/free)，每天更新。网络请求有超时、HTTP/业务状态及数据时间校验。失败时不使用硬编码 7.1 或过期缓存，仍可计算 USD；CNY 留空，或由用户明确应用手动汇率。已保存记录保留原始汇率。

单笔金额使用 BigInt 固定精度中间计算，显示四舍五入到 5 位；最低保本价格向上取到 5 位，并重新计算该价格对应的卖出费用。人民币是美元净收益的简单折算，未计入汇兑费用、税费和买卖时点的汇率差。分批账本按比例分摊买入费用。

## 安全与依赖

- PDF.js 6.5.438（主模块与 worker 同版本）固定并随站部署，显式禁用 `isEvalSupported` 和 XFA。主模块存于仓库；worker 在构建时从固定版本下载并通过 SHA-256 校验后打包，避免将大型生成文件直接存入源码。缺少网络、校验失败或文件被改动时构建中止。原版 2.16.105 落在 [CVE-2024-4367](https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq) 影响范围（<=4.1.392，4.2.67 修复）。
- Tesseract.js 7.0.0 主模块、worker 固定并随站部署；核心按 7.0.0 从 jsDelivr 下载，语言包由项目官方训练数据站点提供。PDF CMaps、字体与 WASM 从相同 PDF.js 版本的 jsDelivr 路径按需加载。不会将上传文件或识别文本发送给这些服务。
- 每批最多 10 个文件，总计 50 MB，单个 15 MB；PDF 最多 30 页；图片最多 2000 万像素；扫描页渲染最多 1000 万像素。
- `vendor/` 包含上游许可证。更新固定依赖：`node scripts/vendor.mjs`，随后重新执行 PDF/图片识别验证。

## 测试、构建与发布

需 Node.js 24，无须安装运行依赖。首次构建需联网下载经过完整性校验的 PDF worker；之后本地构建会重新校验已下载文件。

```sh
node --test tests/*.test.js
node scripts/build.mjs
node scripts/serve.mjs
```

本地预览地址为 `http://127.0.0.1:4173/HHH.github.io/`。`dist/` 只包含前端发布文件，不包含测试、说明文件或本地凭证。

Fork 仓库首次发布时，先在 Actions 页面启用工作流；启用后的 main 提交会触发自动测试与部署。也可在 Test and deploy calculator 页面手动 Run workflow。

仓库 Settings → Pages → Build and deployment → Source 必须选为 **GitHub Actions**。提交到 main 后，工作流先测试、构建，再发布 dist；PR 只测试、构建。默认访问地址为 `https://mzhan9470-png.github.io/HHH.github.io/`，以成功部署的工作流输出为准。

## 独立服务器部署

`server/index.mjs` 提供独立 Node.js 服务，仅监听 `127.0.0.1:8796`，前端文件由 `STOCK_PUBLIC_DIR` 指定。`/api/health` 报告服务状态；本次不开放账户、记录写入或同步接口，历史记录继续保存在浏览器。后续同步功能可在该服务中独立增加。

阿里云部署示例位于 `deploy/`：使用独立账户、`/opt/stock-calculator` 程序目录和 `/var/lib/stock-calculator` 数据目录，Nginx 仅新增 `/stocks/` 路由。服务模板限制内存、CPU 和文件写入范围，并阻止访问现有 `/opt/yiyu-library`。此模板中的 Node 路径和目录须与实际服务器核对，禁止直接覆盖现有图书服务配置。

## 回滚

原版备份分支：`backup/original-2026-11-29`（原提交 `6367ae4023d2ceea5298351774d6543ca2e83da0`）。需要回滚时用新提交恢复对应版本再部署，避免覆盖提交历史。数据位于访问者的浏览器，回滚代码不会自动删除记录。
