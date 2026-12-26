# 03　把一个固定镜头做成可走动的街区

[在线进入街景 ↗](https://enginvactin-dotcom.github.io/afterrain-workbench/street/)　·　[下载离线版 ↓](https://github.com/enginvactin-dotcom/afterrain-workbench/releases/download/street-v6/Afterrain-Offline.zip)　·　[制作路线](../guide/README.md)　·　[用自己的 GLB 起步](../guide/web-start.md)　·　[性能与验收](../guide/performance.md)

| 街口 · 60.9 mm | 回望 · 41.42 mm | 屋顶 · 31.24 mm |
| :---: | :---: | :---: |
| [![从路口看列车、红灯和夕阳](../guide/views/0-after.png)](../guide/views/0-after.png) | [![从另一侧看店面、车道和街区远端](../guide/views/4-after.png)](../guide/views/4-after.png) | [![从高处看两列车、路口和屋面](../guide/views/7-after.png)](../guide/views/7-after.png) |

三张图来自同一街区，固定种子 184037、场景第 6 秒、双线列车各运行到第 5 秒、雨后、晚高峰。只换机位。便利店在第一张左侧、第二张右侧。第三张能看到车顶设备和接触网。由此可以倒推要做什么模型、哪些地方需要真实厚度和哪些背面必须补齐。

## 先跑起来

**直接体验**　[下载 Afterrain-Offline.zip，约 96 MiB](https://github.com/enginvactin-dotcom/afterrain-workbench/releases/download/street-v6/Afterrain-Offline.zip)。完整解压，双击解压目录中的 `index.html`，用开启硬件加速的新版 Chrome 或 Edge 打开。模型、纹理、动画、天气、声音和配乐都在页面里，断网可用。无需安装 Python、Blender 或 npm。若下载页同时列出 Source code，请选择上面的 **Afterrain-Offline.zip**。

**本机部署**　允许免费下载、备份和在自己的设备或自用私有网络中部署运行，详见[本地使用许可](LOCAL.txt)。可将离线包解压到本地静态站点目录。想分别查看和修改 JS、GLSL 或数据文件时，[下载完整仓库](https://github.com/enginvactin-dotcom/afterrain-workbench/archive/refs/heads/main.zip)，解压后只需保留 `street/` 目录及其内容。

有 Python 3 时，在**离线包解压目录**或**仓库的 `street/` 目录**中打开终端，运行下面的命令。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

打开 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)，按 Ctrl+C 停止服务。命令只监听本机。Windows 可将 `python` 改为 `py`，macOS 或 Linux 可用 `python3`。在[仓库根目录](../README.md)运行同一命令时，地址为 [http://127.0.0.1:8000/street/](http://127.0.0.1:8000/street/)。

源码版的 `street/index.html` 需要通过 HTTP 读取相邻的 `src/`、`vendor/` 和 `data/`，直接双击请用离线版。使用其他静态服务器时，请保持相对路径，让 `.js` 以 JavaScript 类型返回，`.bin` 保持原始字节。浏览器需要支持 WebGL 2 和 gzip 流解压。演示视频在源码版 `demo/` 中，离线版仅包含交互街景。

打开机位菜单，试一次街口、转角、高架、回望。拖动环顾，WASD 移动，滚轮变焦，0 复位，R 切换天气，J 和 K 分别发车，B 请求会车，T 切自动模式，空格暂停。不同浏览器对声音播放有交互要求，先在界面打开需要的声轨。

## 1　先排观众的视线

为每个机位写一句话，说明此刻最值得看的变化。只要这个变化还没发生，追加一次切换通常不会带来更多信息。下面是一条可手动复走的观察路线，时间表示建议停留时长。自由探索时由观众决定何时离开。

| 机位 | 建议动作与停留 | 搭建时留意 |
| --- | --- | --- |
| 街口 0 | 看 6–8 秒，让电车掠过夕阳，再把目光放到信号灯 | 高架与车道的交叉层次，便利店招牌的亮度 |
| 桥下 1 | 留 5 秒，用 110 mm 长焦看远处车流 | 长焦下的几何接缝、远车突然消失和细线锯齿 |
| 转角 2 | 看 8–12 秒，按 R 后等雨丝和水波分先后出现 | 斑马线、路缘、檐下遮雨和近景贴图密度 |
| 高架 3、线旁 8 | 让列车入画，稍微侧移，跟到车尾离开。需要时按 B 等待双线空出 | 桥梁、轨道、车厢与架空线共用一条中心线 |
| 回望 4、灯巷 5、店前 6 | 面向另一边停留，观察车从街道深处驶来。停雨后看水面和雾气如何退去 | 原片画面之外的店面、远景、天空接缝和材质背面 |
| 屋顶 7、东街 9 | 看清街区的位置关系，检视屋面，再回到街道 | 轨道转弯处的净空、绿地与小路、街道尽头的遮挡 |

表中的数字是代码索引。快捷键 1–9 对应前九个机位，E 打开东街，0 复位当前机位。

### 把镜头写成数据

读 [view.js](src/view.js)。前四台相机从场景数据读入，另六台在 `gates` 声明。每个机位有位置、朝向、焦距、对焦距离、光圈和画面偏移。`ranges` 分别限制偏航、上仰、下俯、横移、前后移动和焦段。给新机位设好默认构图后，拿最广角在移动范围的四角转到极限，再用长焦检查穿插。

- **对齐原片**　街口眼高 1.693 m，水平传感器宽 36 mm，原镜头有水平和垂直偏移。`View.activate` 处理轴向，`View.update` 写入偏移后的投影矩阵。单独套一个 60.9 mm 焦距仍可能看不齐楼线。
- **连续移动**　输入只修改目标姿态。每帧按 `1 − exp(−13.5 × dt)` 的比例逼近目标。长焦转动更慢。靠近车道时限制推进距离，检查近裁切面与驶过的大车。当前位置与目标分开保存，回到旧机位能接着看。
- **跨街切换**　[Controls.select](src/controls.js) 先用约 113 ms 遮住画面，激活新视角，等两次显示回调，再用约 175 ms 揭开。连续点击时只让最后一个请求完成。系统选择减少动态效果时跳过转场。相距很远的机位若采用连续飞行，必须另外为中间路径做碰撞和画面检查。
- **横竖屏**　按实际长宽比重新计算成像窗口和偏移。竖屏先确定要保留列车还是地面，再调整目标与视场角。检查操作栏是否遮住车灯和信号。

## 2　先做一个小街角，再扩到整个街区

### 从自己的模型起步

按[最小网页示例](../guide/web-start.md)先跑一辆车、一个地面、两个镜头和实时阴影。然后加一段路、一盏信号灯和一根近景电线杆。横移时，电线杆应比远楼移动得快，经过杆后的车辆应先被挡住再露出。做对这一段，才值得复制整条街。

### 这条街怎样组织资产

| 数据 | 作用 | 从哪里读 |
| --- | --- | --- |
| 几何 | 道路建筑、树木、交通、铁路分别放入 `avenue / trees / traffic / rail` 四层 GLB | [assets.js 的 parseLayer](src/assets.js) |
| 场景、动作与材质 | `stage.json` 提供前四个机位、节点、帧率和步长，`motion.bin.gz` 提供动画采样，`surfaces.json` 记录表面参数 | [time.js 的 Animation](src/time.js) |
| 外围街区 | 补建筑背面、远景窗格、绿地和延展高架，让反向机位也有前中远景 | [neighborhood.js](src/neighborhood.js) · [blocks.js](src/blocks.js) · [garden.js](src/garden.js) · [viaduct.js](src/viaduct.js) |
| 可见范围 | 区分主视角与倒影可见范围，按机位和距离减少绘制 | [visibility.js](src/visibility.js) |
| 材质与纹理 | 颜色按 sRGB，粗糙度和遮罩等数值保留线性。重复贴图按层组织，屋顶和沥青数据用单通道与双通道 | [assets.js 的 texture、field、layers](src/assets.js) |

[入口文件](index.html)里的 `manifest` 把逻辑名称映射到 `data/` 下的资源。`window.__readLocal` 按清单读取并解开外层压缩。`assets.js` 再按资源本身的格式解析。发布版有 576 帧、24 fps 的源运动数据，交互运行时间可以超过一轮。

街景 GLB 按项目约定带有 `_LABEL`、`_LIGHT`、`_DIRECTION` 及节点附加数据，着色器依赖其中的材质号、运动编号和预先计算的光照。普通 GLB 可以直接走 GLTFLoader，移植大型项目时再逐步转换属性。只把某个二进制文件替换成普通 GLB 会破坏这些对应关系。仓库提供网页运行数据与源码，未附原片全场景及专用 Blender 导出工程。

## 3　让轨道、车流和天气共用时间

[app.js 的 tick](src/app.js) 在一次显示回调内更新世界时间、相机和界面，再让 [District.render](src/render.js) 绘制。鼠标事件不再单独推进列车。动画使用经过的秒数，位置插值和旋转的四元数插值让 24 fps 源数据能在不同刷新率下连续显示。

- **铁路**　[route.js](src/route.js) 按弧长计算直线、缓和段与弯道。桥面、轨枕、电线和两条轨道共享曲线。由前后转向架确定车厢姿态，不能让整列长车围绕一个点旋转。[Timeline](src/time.js) 分开维护双线占用、发车和会车等待。轨道要一直延伸到合理的遮挡或远景中，直到末节也离开所有允许视角才回收。
- **交通**　[traffic.js](src/traffic.js) 把车道时段、进场、停车、转弯与离场放在一条时间线上。固定种子可复测，正常访问有变化。20 个原始车位和 20 个附加车位共享几何，车位数量与此刻路上可见的车辆数不同。六档密度逐步改变后续来车，在途车辆驶完原路。
- **转向**　车轮绕轮轴滚动，前轮另外按轴距和曲率转向。角色复用时先清除上一段转向姿态再叠加滚动。直行和停车时从正面复核，弯道再看内外轮。
- **天气**　下雨和停雨是目标状态。`Timeline.advance` 让雨丝、水波和雾气分开过渡。起雨分别约 3.4、4.5、6.5 秒，停雨分别约 1.95、8.1、11 秒。按钮先响应，雨丝先退，地面再慢慢平静。暂停时允许观察当前空间，恢复后再推进天气。
- **声音**　[环境声](src/sound.js) 和[配乐](src/music.js) 有各自的开关与增益。用现有声部检查听者位置、列车靠近与离开、暂停、后台与恢复。素材来源见[鸣谢](credits.txt)。

## 4　按画面找到对应的着色器

用源码版打开可编辑着色器模式。根据启动位置选择[从 street 目录启动](http://127.0.0.1:8000/?seed=184037&shaders=source)或[从仓库根目录启动](http://127.0.0.1:8000/street/?seed=184037&shaders=source)。在工作副本修改 `street/src/*.glsl`，刷新就能测试。默认访问继续读取已打包资源。这个开关只影响着色器。切回默认地址可以和发布版本对照。

| 想改哪里 | 代码 | 第一项测试 |
| --- | --- | --- |
| 黄昏天空 | [sky.glsl](src/sky.glsl) · [common.glsl](src/common.glsl) | 用观察方向与弯曲云层求交，往相反方向转，确认不会露出平面边或接缝 |
| 建筑、车辆、车窗 | [objectVert.glsl](src/objectVert.glsl) · [object.glsl](src/object.glsl) · [patina.glsl](src/patina.glsl) | 固定光向看材质明暗，变焦看金属边、玻璃与细纹 |
| 街区立面 | [blockVert.glsl](src/blockVert.glsl) · [block.glsl](src/block.glsl) | 从屋顶看重复窗格，再切街面核对尺度 |
| 投影和反射 | [shadow.glsl](src/shadow.glsl) · [reflect.glsl](src/reflect.glsl) · [road.glsl](src/road.glsl) | 暂停后平移，查车灯、路面和倒影是否在同一空间 |
| 雨丝与积水 | [rainVert.glsl](src/rainVert.glsl) · [rain.glsl](src/rain.glsl) · [road.glsl](src/road.glsl) | 观察屋檐、桥底与露天交界，停雨后继续看水波衰减 |
| 镜头与显色 | [glow.glsl](src/glow.glsl) · [post.glsl](src/post.glsl) | 分开检查灯芯、亮边、静止幕墙与运动中的电线 |

例如从 `road.glsl` 找到 `shower` 如何叠加水波，再跟到 `render.js` 里的 `u.wave` 与 `time.js` 里的 `ripples`。由一处画面逆向找到绘制、输入参数和时间来源，换场景时就知道应当移植哪一段。

## 5　最后才调性能

先在最重机位跑完整光影，保留一张画质参照。然后按[帧预算、分层绘制与实测](../guide/performance.md)逐项减少工作量。手动复走移动、转身、聚焦、雨停、会车和暂停，并用[网页排错记录](../guide/realtime.md)记下仍能看见的问题。
