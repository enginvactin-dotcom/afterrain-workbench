# TokyoThree · 一条命令渲染自己的模型

[制作路线](../guide/README.md)　·　[Three.js 如何计算一帧](../guide/threejs.md)　·　[与 Cycles 同机位对照](../comparison/README.md)　·　[两机位网页起步](../guide/web-start.md)　·　[完整街景](../street/README.md)

给一份模型，自动取景、布光、计算阴影和地面反射。静态模型生成 **PNG**，有动画的模型同时生成 **MP4**。全部在本机运行。

**把下面这段和模型一起交给能访问文件、执行命令的 AI。**

> 请读取 https://github.com/enginvactin-dotcom/afterrain-workbench/tree/main/tokyo-three ，用其中的 TokyoThree 在本机直接渲染我提供的模型。按 README 获取代码，运行 run.mjs。保留原文件，优先用已有相机和动画，缺少镜头就自动取景。完成后检查主体是否入画、阴影是否贴地、动画能否播放，给我输出路径。没有模型时先跑自带示例。若环境不能执行，请说明缺少哪一步。

![用仓库中的出租车 GLB 自动取景，黄昏城市、阴影与路面积水由渲染器生成](preview.png)

*默认命令的实际输出。输入只有 [taxi.glb](../models/taxi.glb)，图中的车身、车窗和车轮来自模型。*

## 直接运行

准备 Node.js 22 或更高版本。第一次需要联网安装依赖。优先使用本机 Chrome、Edge 或 Chromium，找不到时由 Playwright 下载 Chromium。只有读取 `.blend` 才需要 Blender。

**已有仓库**时，在仓库根目录执行一条命令，把引号内的路径换成你的模型。

```sh
node tokyo-three/run.mjs "my-model.glb"
```

**还没有仓库**时，可以只取渲染器和示例模型，跳过完整街景和影片。以下命令供 AI 或终端使用。

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/enginvactin-dotcom/afterrain-workbench.git
cd afterrain-workbench
git sparse-checkout set tokyo-three models
node tokyo-three/run.mjs
```

自带模型时也可以只取 `tokyo-three` 目录，向命令传入模型的绝对路径。默认在当前目录新建 `TokyoThree-随机字符` 文件夹，结束时打印完整路径。源模型不会被覆盖。

| 想做什么 | 在仓库根目录运行 |
| --- | --- |
| 试跑上面的出租车 | `node tokyo-three/run.mjs` |
| 用自己的动画直接出片 | `node tokyo-three/run.mjs "scene.glb"` |
| 让静态模型旋转展示 6 秒 | `node tokyo-three/run.mjs "model.glb" --turntable` |
| 换成干净的棚拍背景 | `node tokyo-three/run.mjs "model.glb" --look studio` |
| 直接读 Blender 场景 | `node tokyo-three/run.mjs "scene.blend"` |
| 只检查动画的第 0 帧 | `node tokyo-three/run.mjs "scene.glb" --frame 0` |

## 模型和输出

- 推荐自带贴图的 **GLB**。也能读 glTF、OBJ、FBX 和 Blender。外置贴图、BIN、MTL 请保留在模型所在目录或子目录，维持相对路径。OBJ 使用静态几何，FBX 的相机和材质可能随导出器而异。
- 先试文件里的相机。没有相机，或采样时镜头里看不到主体，会根据模型范围自动取景。雨后模式给自动镜头增加远景，棚拍模式提供中性背景。已有地面时可加 `--no-floor`。
- 默认宽 960 像素、24 fps，自动机位为 16:9。Blender 会读取场景帧率与帧范围。多条动画默认用第一条，可加 `--clip 1` 选择第二条。
- `preview.png` 是实际渲染帧。动画另有无声 H.264 视频 `render.mp4`。`render.json` 保存参数、图形设备和帧数。Blender 输入会额外保留导出的 `scene.glb` 和 `scene.json`。
- 自动灯光能照亮已有几何，阴影会随运动更新。模型本身缺少细节、贴图或绑定时，渲染器无法还原缺失的内容。复杂程序材质建议先烘焙，物理模拟建议先缓存。

## 更多做法

[渲染原理、验证命令与排错](METHOD.md)　·　[模型读取和取景](src/model.js)　·　[渲染器](src/renderer.js)　·　[阴影与反射 GLSL](shaders/compose.frag)

TokyoThree 延续《雨上がり、18時40分》三路对比片中的固定机位渲染方法，使用 Three.js、WebGL 2 和 GLSL。示例面向自己的模型，原片的完整工程、专用场景缓存和音轨保留在原项目。素材和代码的使用范围见[仓库说明](../README.md)。
