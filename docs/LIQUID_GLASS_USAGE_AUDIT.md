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

## 生产站点接入

共享 CSS 材质保留 navigation、regular、clear、control、floating、panel、overlay 七种语义变体；普通 DOM 使用真实浏览器 backdrop blur 和装饰边缘（不是位移折射），嵌套/inset 控件默认 overlay，不重复模糊父材质，移动导航独立 stack。显式 composition 可选择 overlay / stack / merge；merge 必须由同组控件显式启用。普通页面不创建 GPU context。

首页 HeroSection 的公式板、LaTeX/Typst/OMML 标签与 FinalCta 的粒子背景面板接入 `useSiteGlassScene` / `public/js/site-glass.js`；每个可见场景复用一个光学 renderer。GPU 参数读取实际 CSS 圆角及 --lg-* 材质变量，不修改 DOM 布局。公式板与标签为 stack，独立保留各自的半径、模糊、厚度、色散及染色；CTA 面板单独配置。轴对齐的圆角矩形/胶囊支持 GPU，非均匀/椭圆圆角或超出场景边界保留 CSS。GPU 成功首帧后隐藏对应 CSS backdrop/optics，失败立即恢复；前景内容、原生交互和层级不变。

背景提供器只绘制已知装饰层：首屏 Three.js 渲染完成时的 canvas、主题颜色及渐变近似、同源 mascot 图片的 contain 与底部 mask；CTA 使用现有粒子 Canvas 2D、主题底色与径向遮罩。CSS 的所有伪元素、滤镜与其他 DOM 并未被完整捕获，因此不是对整页的像素级复制。无每帧 DOM 截图或 CPU 像素读回；动态背景更新上限约 30 FPS，源纹理分辨率及面积有限，离屏/隐藏释放 GPU 资源，移动设备 medium 画质，省流量及减少透明度偏好保留 CSS。GPU SDF 已支持实时读取元素 CSS 2D 旋转矩阵（`shapeRect` + `angle`），首屏公式板恢复倾斜浮动（`-2.5deg` ↔ `-1.6deg`）并与 GPU 折射边界精确对齐。

`data-lg-gpu-state` 和 `data-glass-backend` 用于浏览器诊断，主站 root `data-liquid-engine` 只报告实际 CSS 路径，不再以 URL filter 解析能力冒充 SVG 位移。浏览器/WebView 真机渲染与对比仍需验证。

## 生产材质视觉回归修复

修复用户反馈的首屏公式板和格式标签白板化、面板四角直角暗块以及下载主按钮缺乏对比度。Hero 公式板默认采用低染色（.16）、1.5px 低模糊与独立边缘折射；标签采用 .20 染色与 0.8px 低模糊，浅色模式下进一步降低染色（.065 / .09）并结合折射背景微提亮、2.2px 边缘高光与斜向晶面光泽呈现通透质感；CTA 采用 .34 染色。实际观感仍取决于背景和浏览器。两种 GPU Shader 使用相同的方向性明暗边缘模型：将边缘 Fresnel 反射严格衰减到平坦内部（消除 SDF 中轴线在暗色面板上的明暗断层）、将模糊采样升级为 9-tap 圆形核并加入物理轮廓高光与 2D 旋转 SDF 支持。移除面板宿主矩形 clip-path 与外部阴影，保留原生圆角溢出裁剪；GPU 活跃表面不叠加 DOM 阴影。下载推荐卡采用单独低模糊材质，主操作按钮保持可读的实体品牌色底与对应主题前景色，禁用重复 backdrop filter，不改变下载链接逻辑。源场景缓存限于既有区域与分辨率预算；普通布局刷新不会主动丢弃最近的 Three.js 背景。

### 页面控件接入扩展
- **首页**：Hero 主次 CTA、Transform 分段格式切换条与复制按钮、Workspace / Ecosystem / FinalCta 嵌套操作按钮、MathPlayground 展开/重置按钮、`BackToTop` 悬浮返回顶部按钮统一接入 `LiquidGlassSurface`（嵌套控件全部标记 `data-lg-inset` 与 `composition="overlay"`，避免重复 backdrop 模糊）。
- **下载页**：版本选择器触发器（`control`）与下拉面板（`floating`）迁入统一玻璃引擎，移除原先独立的手动 `backdrop-filter`。
- **OCR / 远程连接页**：主操作按钮统一启用 `data-lg-action="primary"` 语义材质，远程页输入方式按钮组与表单控制按钮接入 `control` + `data-lg-inset`。
- **`js/product-shell.js`**：`decorateLiquidSurface` 对 `<button>`、`<a>`、`<summary>`、`<span>` 宿主自动使用 `<span class="lg-content">`，保持合法短语内容结构与内联居中对齐。
