# Afterrain · 从白模到两种渲染，再到实时街景

《雨上がり、18時40分》从一个雨后的街口开始。列车掠过高架，车灯倒映在湿路面上。从这段固定镜头到可以四处张望的网页，制作中有三个关键问题。**怎样用白模确定构图？两种渲染方式怎样算出光影？观众可以走动以后，场景要怎样搭？**

[制作路线](guide/README.md)　·　[交给 AI 执行](AGENTS.md)　·　[同机位实验](comparison/README.md)　·　[进入实时街景 ↗](https://enginvactin-dotcom.github.io/afterrain-workbench/street/)　·　[下载离线街景 ↓](https://github.com/enginvactin-dotcom/afterrain-workbench/releases/download/street-v6/Afterrain-Offline.zip)

## 一辆车，一个镜头

| ① 白模 | ② A · Blender Cycles | ② B · Three.js + WebGL 2 + GLSL |
| :---: | :---: | :---: |
| [![白模，先看轮胎和地面的接触](comparison/clay.png)](comparison/clay.png) | [![Cycles，观察车漆高光和柔和投影](comparison/cycles.png)](comparison/cycles.png) | [![Three.js，观察灯光、车窗和接触阴影](comparison/three.png)](comparison/three.png) |
| [先看车身比例、轮子和阴影](guide/clay.md) | [用光线追踪计算亮部和反射](guide/cycles.md) | [分层画出几何、阴影、反射与后期](guide/threejs.md) |

三张图用同一辆[夜班出租车](models/taxi.glb)、同一机位和同一画幅。白模用来检查几何和构图。接下来有两条渲染路线，做项目时可以任选一条。两套灯光与显色各有设计，图中差别也包含这些影响。点图可看原尺寸。

**一次跑出三张图**　从仓库根目录运行。需要 Python 3.10+、支持 Cycles 的 Blender、Node.js 22+ 和支持 WebGL 2 的浏览器。首次运行会安装锁定的 Node 依赖。[分开运行、换模型和查看相机校验](comparison/README.md)

```sh
python comparison/run.py
```

想看影子从哪里来，运行 `python comparison/run.py --study`。它会多拍两张对照图，分别[缩小 Cycles 主灯](guide/cycles.md)和[关掉 Three.js 附加阴影](guide/threejs.md)。

| 要做什么 | 选择方法 | 最先检查 |
| --- | --- | --- |
| 想知道构图是否成立 | [白模与镜头](guide/clay.md) · [8 个可下载的 GLB](models/README.md) | 尺度、遮挡、接地和动作范围 |
| 想细调玻璃、车漆与湿路的光 | [A · Cycles 离线渲染](guide/cycles.md) · [可运行脚本](comparison/blender_studio.py) | 先调灯和材质，再用连续帧检查噪点与倒影 |
| 想迅速给自己的模型拍一幅图或一段动画 | [B · Three.js 固定镜头](guide/threejs.md) · [TokyoThree 一条命令](tokyo-three/README.md) | 自动取景、实时计算的阴影、缓存与直接重画是否一致 |
| 想让观众走动、停雨或发车 | [③ 镜头调度与搭建](street/README.md) · [从一个 GLB 起步](guide/web-start.md) · [④ 性能优化](guide/performance.md) | 镜头可以到达的区域、动态遮挡、移动时的帧间隔 |

## 从固定镜头走进街景

[![《雨上がり、18時40分》实时三维街景，点击进入](street/cover.jpg)](https://enginvactin-dotcom.github.io/afterrain-workbench/street/)

**想在自己的电脑上看雨？** [下载离线版 ZIP，约 96 MiB](https://github.com/enginvactin-dotcom/afterrain-workbench/releases/download/street-v6/Afterrain-Offline.zip)，解压后双击 `index.html`，推荐使用 Chrome 或 Edge。模型、纹理、列车动画、环境声和配乐都在文件里，断网也能运行。需要搭建本机站点或阅读源码，见[本地部署步骤](street/README.md#先跑起来)。

[进入网页 ↗](https://enginvactin-dotcom.github.io/afterrain-workbench/street/)　·　[相机](street/src/view.js)　·　[转场](street/src/controls.js)　·　[街区](street/src/neighborhood.js)　·　[交通](street/src/traffic.js)　·　[湿路着色器](street/src/road.glsl)　·　[性能检查](tools/check_street.mjs)

从街口看列车遮住夕阳，再到高架看它驶出弯道。转身后，原先画外的屋顶也进入画面。网页复用三维资产与动画数据，随着观察位置重画街区、交通、阴影和倒影。先读[镜头调度、搭建与性能](street/README.md)，再看源码。

## 把仓库交给 AI

将下面一段连同模型或项目目录交给能读取仓库、执行命令的 AI。把最后一行换成自己的需求。

> 请读取 https://github.com/enginvactin-dotcom/afterrain-workbench 的 README.md、AGENTS.md 和 guide/README.md。按我的目标选择章节及源码，先保留原件，用白模确认尺度和镜头。选 Cycles 或 Three.js 说明理由并实际跑一次小样。做网页时继续完成机位、场景、交互与性能复核。交付可运行结果、复现命令、实测和未验证项。缺模型可用仓库出租车试通，并标明它是样例。
>
> 我的目标是【给自己的模型出图 / 做动画 / 做能自由观察的三维网页】。

[可复制的镜头单和验收记录](guide/shot.md)　·　[制作与交付](guide/workflow.md)　·　[常见故障](guide/troubleshooting.md)　·　[验收手册](guide/qa.md)

## 可复现范围与附带工具

公开内容包括教学用同机位实验、通用渲染器、八个模型、独立街景网页及其运行资源。原片完整 Blender 工程、专用导出链和全套底片未随仓库发布。三张样图是重新渲染的教学例子，原片对比的取舍见[实验说明](comparison/README.md)。

- [模型检查 ↗](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html) 与 [问题帧检测台 ↗](https://enginvactin-dotcom.github.io/afterrain-workbench/) 可辅助验收。[工具用法与快捷键](guide/workbench.md)
- [下载仓库](https://github.com/enginvactin-dotcom/afterrain-workbench/archive/refs/heads/main.zip) 后，安装依赖前可在完整目录运行 `python -B tools/check.py` 校验文件。各示例的命令均从仓库根目录执行。
- 本仓库公开供浏览和下载。互动街景另明确允许[免费本地部署和运行](street/LOCAL.txt)。未额外授予公开镜像、商用或再分发许可。第三方依赖与素材按各自许可使用，见[鸣谢](street/credits.txt)和[Three.js 许可](street/vendor/LICENSE)。
