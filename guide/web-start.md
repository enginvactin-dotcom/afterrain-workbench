# 只用一辆车搭起第一个网页

[网页镜头与完整街景](../street/README.md)　·　[可直接修改的网页源码](../tokyo-three/first-scene.html)　·　[性能优化](performance.md)

目标很小。打开页面能看见车和地面的投影，点“前侧”“后侧”能切镜头，拖动能绕到车的另一边，滚轮能靠近，窗口变窄时车身仍放得下。这里用 Three.js 自带的物理材质与阴影，保留一条清楚的加载和交互路径。

## 跑起来

需要 Node.js 22+、npm 和 Python 3。第一次联网安装依赖。如果已经成功执行过 TokyoThree 或同机位 Three.js 实验，可以跳过安装。以下命令在仓库根目录执行。

```sh
npm ci --prefix tokyo-three --ignore-scripts --no-audit --no-fund
python -m http.server 8000 --bind 127.0.0.1
```

打开[本地双机位示例](http://127.0.0.1:8000/tokyo-three/first-scene.html)。也能在同一服务中打开[完整街景](http://127.0.0.1:8000/street/)。结束时在终端按 Ctrl+C 停止服务。只在本机使用这个开发服务。

[示例源码](../tokyo-three/first-scene.html)通过相对路径加载本地 `node_modules` 和 `models/taxi.glb`，需要上述 HTTP 服务。GitHub Pages 上已经能直接游览的是[独立街景 ↗](https://enginvactin-dotcom.github.io/afterrain-workbench/street/)，无需安装依赖。

## 按这个顺序读源文件

| 位置 | 做了什么 | 试着改一个地方 |
| --- | --- | --- |
| `importmap` | 让 Three.js 与扩展使用同一份锁定版本 | 保持模块地址相对网页目录，检查开发者工具里是否有 404 |
| `modelUrl` | GLTFLoader 读取含网格和基础材质的 GLB | 换成 `../models/sedan.glb`，观察银色车身和[临时指示块](clay.md) |
| `eyes / targets` | 一对数据表示相机站在哪里、看哪里 | 提高第一个眼点的 Y，保持目标不动，观察能看见多少车顶 |
| `start` | 建立场景、环境反射、方向光与接影平面 | 暂时设置 `key.castShadow=false`，核对轮胎是否显得悬空 |
| `activate` | 改变相机与环绕中心，同步按钮状态 | 打开后侧视角，验证车尾的细节与透明排序 |
| `resize` | 限制像素倍率，竖屏逐步扩大垂直视场角 | 试 960 × 540 与 390 × 844，再看最窄时车头是否被切掉 |
| `draw` | 只在视角或窗口变化后请求一帧，合并重复输入 | 手离开鼠标后静物停止重复绘制。拖动后应立即响应 |

## 换成自己的模型

1. 在个人工作副本中使用独立的 `.glb`。例如把文件放到 `models/my-car.glb`，将 `modelUrl` 写成 `'../models/my-car.glb'`。不修改现有样例和清单。
2. 用[白模检查](clay.md)确认单位、原点和朝向。默认是一辆约 4.8 m 长、底部居中的汽车。若模型长十倍，机距、目标点、轨道控制距离、地面、雾距和主灯的阴影相机范围都要一起调整。已有地板时删去附加平面。
3. 看主灯和受影面的关系。`renderer.shadowMap.enabled` 开启阴影，主灯和遮挡物的 `castShadow` 决定谁参与，地面的 `receiveShadow` 决定在哪里显示。把阴影正交相机缩到能完整包住主体和落影的位置，有助于把分辨率留给可见处。
4. 主体若带动画，保留加载结果里的 `animations`，用 `AnimationMixer` 绑定模型。把按需的 `draw` 换成单个持续运行的帧回调，每帧只更新一次时间和相机。处理暂停和后台恢复，检查动作起点、中点、终点。不要保留两个同时绘制的循环。

## 从这里走向一条街

演示用环绕控制，滚轮改变相机距离，改变的是透视关系。街景允许小范围平移，滚轮改变的是焦距。先确定用户想靠近物体，还是站在原地看得更远。

随后给每个机位加可移动范围，再增加前景遮挡物、交通和天气。一个稳定的顺序是读取输入目标、推进世界、更新相机、刷新阴影和反射、绘制主画面、处理高光与显示变换。把每一步接到[完整街景的实现](../street/README.md)，再按[性能章节](performance.md)拆开测量。
