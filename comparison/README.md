# 同一辆出租车的三张画面

[制作路线](../guide/README.md)　·　[白模](../guide/clay.md)　·　[Cycles](../guide/cycles.md)　·　[Three.js](../guide/threejs.md)　·　[继续做成网页](../street/README.md)

可以先把下面三张图分别点开。看后视镜的位置和两个轮心，它们应当保持不动。然后看前轮下的暗部、车顶反光、挡风玻璃里的座椅。光影对细节的影响在这些位置最明显。

| 白模 · 统一哑光 | Cycles · 原材质 | Three.js · 原材质 |
| :---: | :---: | :---: |
| [![白模](clay.png)](clay.png) | [![Cycles](cycles.png)](cycles.png) | [![Three.js](three.png)](three.png) |

## 直接运行

在工作副本的根目录执行。完整实验需要 Python 3.10+、带 glTF 导入、Cycles、AgX 和 OpenImageDenoise 的 Blender、Node.js 22+ 及 WebGL 2。实测用 Python 3.13、Blender 5.3.1 的 bpy、Node.js 24 和 Chrome。Three.js 路线首次运行自动安装锁定依赖，找不到本机浏览器时尝试下载 Chromium。

```sh
python comparison/run.py
```

默认输出到新的系统临时目录，控制台会打印路径。打算保留结果可以用 `python comparison/run.py --out ../taxi-study`，指定的目录必须尚未创建。程序只写静帧，不改原始 GLB。

仅学习两种渲染时，可以用 Git 只取实验、技术手册、模型和通用渲染器，跳过街区数据与视频。已有完整仓库就跳过下面这一步。精简副本不适用完整分发清单校验。

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/enginvactin-dotcom/afterrain-workbench.git
cd afterrain-workbench
git sparse-checkout set comparison guide models tokyo-three
python comparison/run.py
```

| 只想做一步 | 从仓库根目录运行 | 所需软件 |
| --- | --- | --- |
| 白模 | `python comparison/run.py --only clay` | Python 与 Blender |
| Cycles | `python comparison/run.py --only cycles` | Python 与 Blender |
| Three.js 棚拍 | `python comparison/run.py --only three` | Python、Node.js 与浏览器 |
| 直接渲染自己的模型，自动构图 | `node tokyo-three/run.mjs "car.glb" --frame 0` | Node.js 与浏览器，读 .blend 时另需 Blender |

加 `--study` 可以做两次控制变量实验。`python comparison/run.py --study` 一次生成五张图。想分开试，运行 `python comparison/run.py --only cycles --study` 观察主灯缩小后的投影，或运行 `python comparison/run.py --only three --study` 观察关闭附加阴影后的接地感。两组对照图分别是 `cycles-small-key.png` 与 `three-no-shadow.png`。

找不到程序时，令环境变量 `BLENDER_PATH` 指向 Blender 可执行文件，`CHROME_PATH` 指向浏览器。已配置独立 bpy 的环境可用 `BPY_PYTHON` 指向能 `import bpy` 的 Python，优先级高于 `BLENDER_PATH`。Blender 在独立后台空场景中执行，避免清空正在编辑的场景。

## 怎样保证是同一个镜头

1. [shot.json](shot.json) 固定模型、眼点、目标、垂直视场角、画幅、种子和采样。模型文件相对这份 JSON 定位。静态实验使用第 0 帧。
2. [run.py](run.py) 把一个透视相机写进 GLB 副本，只变动 JSON 描述，原来的二进制网格与贴图块逐字节保留。两边读取同一份 `scene.glb`。
3. [blender_studio.py](blender_studio.py) 先用视图层材质覆盖输出 `clay.png`，再解除覆盖输出 `cycles.png`。地面也参与覆盖。灯位与曝光不动。
4. [TokyoThree](../tokyo-three/src/model.js) 将相机与模型一起平移、统一缩放，使用 `--look studio --frame 0`。它的地面、环境光、阴影与显色独立计算，输出 `three.png`。
5. 程序从相机参数独立计算世界原点、X、Y、Z 三个单位轴端点的屏幕坐标，左上角为原点。两端各自用实际相机投影这四点，逐点误差须低于 0.05 像素。自动取景替换了指定相机、尺寸不符或校验失败都会报错。这个检查只验证投影，模型变形、材质和遮挡仍要看图。

### 这次实测

960 × 540，垂直视场角 25°，水平传感器宽 36 mm，对应焦距约 45.67 mm。样图生成时两端对参考投影的最大误差均小于 0.001 像素。不同显卡与降噪器、PNG 中的渲染时间等元数据都可能影响最终文件哈希。

| 查什么 | 打开结果目录里的文件 |
| --- | --- |
| 这次实际输入和样图指纹 | `run.json` 含模型 SHA-256、镜头参数、参考像素、投影误差与图片 SHA-256 |
| Blender 怎样理解镜头 | `blender.json` 含版本、传感器、焦距、地面高度和四点坐标 |
| Three.js 是否偷偷改了取景 | `three/render.json` 里的 `camera` 应为 `CompareCamera`，还可读显卡、浏览器和四点坐标 |
| 在其他软件重看 | `scene.glb` 含相机与模型。棚灯和地面由各脚本创建，配置快照在 `settings.json` |

## 换自己的静态 GLB

尺寸接近汽车时，先试 `python comparison/run.py --model "car.glb"`。`--model` 接受从当前命令目录出发的路径，优先于配置里的模型。输出设置会记录该路径，对外分享报告前检查个人目录名。

可选的 `--hide-node "完整节点名"` 只解除副本中一个唯一叶子节点的网格引用，重复参数可以指定多个分件。原网格数据仍在文件内部，不能用它清除私密数据。见[单侧指示块的实例](../guide/clay.md)。

把 [shot.json](shot.json) 复制到工作目录，修改 `model`，文件名相对于新配置。例如仓库旁的 `my-test` 里有 `car.glb` 和 `shot.json`，将 `model` 写成 `"car.glb"`。在仓库根目录执行 `python comparison/run.py --shot ../my-test/shot.json --out ../my-test/take-01`。

- 这里的棚灯按几米长的物体布置。使用米制、Y 向上、底部居中的普通 glTF 2.0 静态 GLB，几何和贴图内嵌，不带相机、灯、骨骼和动画。模型太大时先按比例调整机距与灯箱位置。纯顶视需要另定义上方向。
- 先跑 `--only clay`。切掉车头就后移 `eye`，主体偏边就改 `target`。改动后再跑全套，保留相机报告。投影一致并不保证主体入画。
- 动画、压缩扩展、复杂节点或已有布景建议按[源工程路线](../guide/cycles.md)或[通用加载路线](../tokyo-three/README.md)处理。这个实验便于控制变量，不能自动把任意模型变成完整的雨后街区。

## 与原片对比的关系

原对比片把同一街口和同一时间轴放到三路画面中。白模由专用 CPU 栅格化程序生成，Cycles 保存线性底片后再显色，Three.js 对固定机位使用专用几何、运动数据与静态颜色和深度缓存。

这里选出一辆能独立使用的车，白模改用 Blender 材质覆盖，Cycles 直接用 AgX 显示，Three.js 使用可换模型的通用渲染器。它保留了比较的方法，适合检查几何、光影和镜头。照明、玻璃模型和后期都不同，不能从这三张图推出引擎速度排名或画质上限。
