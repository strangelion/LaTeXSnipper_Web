# Liquid Glass Usage Audit — V2.1

**范围**：`src/` 首页、下载页、用户手册、OCR 页面、材质 Lab。  
**基线**：`styles/liquid-glass.css` 统一普通 DOM 材质与 GPU 合成层的 CSS 回退；`public/js/liquid-glass-renderer.js` 提供可控背景的光学渲染。

## 统一材质映射

| 场景 | 变体 | Blur | 设计目的 |
| --- | --- | ---: | --- |
| Header / regular navigation | `lg-surface--navigation` | 6px | 高透射、稳定的导航材质 |
| 标签 / 轻量控件 | `lg-surface--clear` | 2px | 保留背景细节与轻边缘 |
| 按钮 / segmented control | `lg-surface--control` | 3px | 可交互的紧凑表面 |
| 浮动动作组 / 悬浮提示 | `lg-surface--floating` | 4px | 轻阴影与稍强边缘 |
| 内容面板 / 侧栏 / OCR 工作区 | `lg-surface--panel` | 8px | 维持可读性但不变成毛玻璃 |
| Modal scrim | overlay treatment | 10px | 仅用于焦点隔离，不当作内容卡片 |

## 使用审计

| 文件 | 组件 | 当前材质 | 结论 |
| --- | --- | --- | --- |
| `src/components/LandingPage.jsx` | Header、公式卡、转换台、生态卡、下载 CTA | `navigation` / `panel` | 已迁移到统一引擎 |
| `download.html` | Header、主题/菜单按钮、推荐下载卡 | `navigation` / `control` / `panel` | 已统一；普通平台卡保持内容卡，不滥用玻璃 |
| `user_manual.html` | Header、双侧栏、浮动箭头、卷标 | `navigation` / `panel` / `floating` / `clear` | 已迁移到统一引擎 |
| `public/ocr.html` | OCR 工作区、结果面板、工具栏与控件 | `panel` / `floating` / `control` | 已迁移到统一引擎 |
| `styles/ocr.css` | 相机 Modal scrim | 10px overlay | 有意保留为遮罩层；不是独立 Glass Engine |
| `design/liquid-glass-lab.html` | 动态透镜、胶囊、面板 | WebGL 2 / WebGPU / CSS | 新光学测试页；原路径不变 |
| `public/error.html` | 独立错误页 | legacy blur | 未迁移；独立故障降级页面，不加载产品壳层 |

## V2.1 材质规则

- 不使用固定的 pointer radial 白色光斑。指针只轻微改变 edge 与线性 specular 的位置。
- tint 是低强度线性透射层，不再使用深色实心背景模拟玻璃。
- 所有常规材质的 blur 限制在 2–8px；仅 modal scrim 使用 10px。
- `lg-rim` 采用低不透明度的亮→暗→蓝色边缘过渡，而非白色 border。
- 在 Lab 关闭 Blur 后，仍可见透射、rim 与线性 specular；这用于检查材质不是单靠模糊成立。

## 后续守则

新增产品页面时只选择上述 `lg-surface--*` 变体；不要新建 `glass-panel`、`frosted-*` 或带独立 `backdrop-filter` 的内容表面。若必须新增例外，应先更新本审计表并说明其是否为遮罩层。

## GPU 光学测试页

访问 `/design/liquid-glass-lab.html`。支持后端与质量切换、拖拽、键盘移动、弹簧展开、动态背景、SDF 曲面、色散和边缘反射。自动模式先尝试 WebGL 2，再尝试 WebGPU，失败后显示 CSS 回退及诊断信息。

复用 `public/js/liquid-glass-renderer.js` 的 `GlassRenderer`：传入一个无边框、无内边距、未变换且已定位的 host，以及覆盖它的 origin-clean 不透明 sRGB Canvas。使用 `register(element, material)` 注册，背景改变后调用 `invalidate(true)`，元素移动后调用 `invalidate()`，销毁时调用 `destroy()`。普通 DOM 内容无法直接作为 GPU 背景纹理，现有 `lg-surface` 不强制启用 GPU；CSS 回退不具备真实折射。

`npm test` 验证参数、裁剪、布局和资源引用；真实浏览器 Shader 编译、图像一致性及性能仍需要实机验证，不能以静态测试通过替代。

## 多玻璃合成

`register(el, {...material, mode, zIndex, mergeGroup, mergeSmoothness})` 和 `update()` 支持三个模式。默认 stack（按显式 zIndex、再按 DOM 顺序叠层），overlay 独立采样原始背景，merge 对连续同组、同平滑参数且邻近的形状构造平滑并集。融合使用首个成员的光学材质及每个成员自己的圆角；每组最多 8 个形状，超出拆组并记录 splitGroups。不跨越中间无关玻璃层融合。

WebGL 2 和 WebGPU 在叠层有采样依赖时，把已绘制的预乘 Alpha 光学层的局部扩展区域复制到独立采样纹理，和原始背景合成后再折射。无依赖不复制；退出叠层释放快照纹理。默认 maxOpticalLayers=16（可设 1–64，按依赖深度限制），超限采用独立采样并记录 degraded。快照纹理覆盖视口，但只复制所需区域；不声称实现严格多界面光线追踪。DOM 前景仍清晰显示在光学层之上，不作为光学采样源。CSS 回退遵循排序，merge 采用稳定无重复模糊的独立轮廓，不能模拟真实融合。

Lab 新增模式、融合半径、置顶与重叠演示，透镜及面板均支持拖动与键盘移动。onFrame 提供 surfaces、snapshots、degraded、splitGroups、CPU 提交耗时等诊断值。真实 GPU 图像与性能需要浏览器验证。
