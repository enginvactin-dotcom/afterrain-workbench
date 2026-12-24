# TokyoThree 的渲染方法

[一条命令开始](README.md)　·　[光影实验](../guide/threejs.md)　·　[命令入口](run.mjs)　·　[同帧验证](src/verify.mjs)

## 适用范围

原来的三路对比片采用固定机位，分别计算 Three.js、Cycles 和白模画面。TokyoThree 保留了当时最有用的做法。先算静止部分，保存颜色和深度，再用确定的帧号绘制运动物体、反射和后期。这里把依赖原片材质编号、街道尺寸和专有网格缓存的代码换成通用模型读取和自动布光。

输入模型决定几何、材质和动作。示例采用栅格化渲染，间接光、软阴影、接触暗部和积水都含近似项。原片的测速结果只适用于当时的机位与工作量。切换到新模型后需要重新测量。

## 从模型到一帧

1. [在本机加载](src/browser.mjs)。Playwright 启动独立的无头浏览器。模块、着色器、模型和相对路径贴图均从本地文件提供。模型依赖的远程网址不会自动下载。安装依赖与下载浏览器需要网络。
2. [自动分组和取景](src/model.js)。在动画上等距取 17 个姿势估计三维范围。统一缩放一次，把包围盒底部移到 y=0。相机按整个范围取景，避免每帧自动放大缩小。模型自带相机优先。加背景前先用纯色网格检查取景，抽样均未看到主体时再启用自动镜头。
3. [主画面与反射](src/renderer.js)。根据动作轨道识别变化的层级。骨骼网格和透明物体保守地逐帧计算。主相机与镜像相机各自保存静态颜色和深度。复用时，[恢复着色器](shaders/restore.frag)按像素取样并写回 `gl_FragDepth`，运动物体才会被前景挡住。视图投影矩阵改变会重建缓存，二次开发时改了静态几何、灯或材质须调用 `invalidate()`。
4. [光影与湿地](shaders/compose.frag)。主光源方向的深度图决定投影，遮挡物距离用于估算阴影软硬。第二张深度图从地面下方向上取样，估算模型与地面的接近程度。屏幕空间邻近深度补充局部遮蔽。动画期间重新计算投影，静态墙面的受影可以随物体移动。镜像主要用于地面，粗糙度、积水和波纹改变取样范围。
5. [远景](src/horizon.js)。雨后自动取景会用固定种子创建楼房、窗户和路灯，分别从主相机和镜像相机绘制。模型自带相机、棚拍或关闭地面时跳过。反光材质另用预过滤的环境照明。
6. [时间与输出](run.mjs)。时间取 `i / fps`，跳帧不依赖墙钟。色调映射后转换到 sRGB，经过 FXAA 后读取 PNG。动画按相同帧率送进 FFmpeg，输出 BT.709、H.264、yuv420p 的无声 MP4。`--frames` 额外保留连续 PNG，便于替换后期或接入自己的声音。

## 接入已有场景

[Blender 导出器](export_blender.py)关闭工程脚本自动执行，仅读取当前场景可见且参与渲染的对象。通过 glTF 的场景动画采样导出一份 GLB。无需改集合名。默认使用场景相机、起止帧和帧率，输出目录里的 `scene.glb` 可以单独复用。通用灯光会重新布置，Blender 节点树、体积、毛发、镜头特效及任意驱动无法保证等价转换。贴图丢失或程序材质异常时，先在副本中烘焙。

以下命令从仓库根目录执行。路径相对于运行命令的目录。输出目录默认每次新建，指定 `--out` 时请使用空目录或新路径。

```sh
node tokyo-three/run.mjs "model.glb" --look studio --turntable --seconds 6
node tokyo-three/run.mjs "model.glb" --auto-camera --yaw=-35 --elevation 12 --exposure 0.9
node tokyo-three/run.mjs "shot.blend" --no-floor --frame 0
node tokyo-three/run.mjs "clip.glb" --clip 0 --fps 24 --width 960 --frames
node tokyo-three/run.mjs --help
```

| 现象 | 建议 |
| --- | --- |
| 已有地板，出现多余的地平线 | 加 `--no-floor`。这会关闭附加地面和自动远景，模型本身的地板保留。 |
| 镜头拍到空处或角度不合适 | 加 `--auto-camera` 或调整 `--yaw=-48 --elevation 14`。默认取景抽查少量帧，快速运动可能超出取样范围。 |
| 建筑很大，主体显得很小 | 保留原摄影机或在模型副本中排除无关的远处几何。自动取景包围所有可见网格。 |
| 透明材质排序、镂空叶片投影有偏差 | 透明材质按近似方法参与投影。用 `--no-shadows` 做对照，复杂透光材质需要自定义深度着色器。 |
| 显存紧张 | 先试 `--samples 1 --width 640`。默认主画面按宽高各 2 倍取样。 |
| 极端镜头、动画灯光或整车旋转 | 用 `--no-cache` 直接重画，与复用路径核对。当画面大部分在变化时，缓存收益可能很小。 |
| 程序找不到浏览器、Blender 或 FFmpeg | 通过环境变量 `CHROME_PATH`、`BLENDER_PATH`、`FFMPEG_PATH` 指向可执行文件。也可将 `BPY_PYTHON` 指向已安装 bpy 的 Python。替换 FFmpeg 时需要 zscale 与 libx264。 |
| 缺少模型贴图 | 检查相对路径和扩展名。优先用自带纹理的 GLB，避免依赖模型目录外的文件。 |

## 验证

```sh
node tokyo-three/run.mjs --check
node tokyo-three/run.mjs --turntable --seconds 1 --check --all
node tokyo-three/run.mjs "animation.glb" --check --all
```

`--check` 检查代表帧、乱序跳帧、重建缓存和直接重画。加 `--all` 后逐帧比对，不输出影片。`maxMAE` 是对照帧中最大的 RGB 平均绝对差，`maxDelta` 是单通道最大差，范围为 0 至 255。`maxChanged` 统计最大单通道差超过 2 的像素数，取各帧最大值。测试同时限制平均差和明显差异像素比例，详见 [verify.mjs](src/verify.mjs)。

本机用 Windows、Node.js 24、Chrome 159、WebGL 2 和 Three.js r187 验证了仓库中的出租车和通勤列车。另用立柱与横向运动方块测试遮挡，在 Blender 输入的 49 帧和 FBX 输入的 48 帧中，缓存路径和直接重画的最大像素差均为 0。Blender 场景范围包含首尾两帧，独立动画片段按时长取样，避免重复循环终点。

同帧一致只能验证缓存。还需看首、中、尾帧的主体轮廓、透视、阴影、镜像和遮挡，检查运动路径是否穿模。绘制调用和三角面数不能直接换算成速度。`render.json` 中的耗时含 GPU 读回、PNG 传输和可选编码，不含首次安装、模型转换和浏览器启动。
