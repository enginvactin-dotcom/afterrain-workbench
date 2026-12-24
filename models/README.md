# 街景模型

**[在线检查白模与材质](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html)**　·　[白模、尺度与相机](../guide/clay.md)　·　[同机位双路线渲染](../comparison/README.md)

打开模型检查页，拖动分界线对照白模与材质。拖动画面旋转，按住 Shift 拖动平移，滚轮或双指缩放，双击复位。可切换前视、侧视、俯视和法线模式。

| 模型与文件 | XYZ 尺寸，单位为米 | 分件 | 三角面 | 包含的细节 | 在线预览 |
| --- | --- | ---: | ---: | --- | --- |
| [夜班出租车](taxi.glb) | 2.15 × 1.78 × 4.78 | 20 | 63,730 | 顶灯、车轮、后窗除雾线、灯组 | [检查](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html#taxi) |
| [通勤电车头车](train.glb) | 3.12 × 4.09 × 18.64 | 14 | 34,936 | 驾驶室、座椅、吊环、转向架 | [检查](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html#train) |
| [悬臂信号灯](signal.glb) | 3.03 × 5.40 × 0.69 | 4 | 4,028 | 支柱、遮光罩、独立镜片材质 | [检查](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html#signal) |
| [通学自行车](bicycle.glb) | 1.75 × 1.03 × 0.55 | 2 | 9,080 | 前篮、辐条、车架、挡泥板 | [检查](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html#bicycle) |
| [银灰轿车](sedan.glb) | 2.16 × 1.53 × 4.49 | 9 | 20,890 | 车灯、车窗、座舱、车轮 | [检查](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html#sedan) |
| [配送厢式车](van.glb) | 1.99 × 1.84 × 4.06 | 11 | 9,746 | 高车厢、车门轨道、轮毂 | [检查](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html#van) |
| [铆接钢铁路桥](viaduct.glb) | 75.00 × 6.63 × 6.15 | 7 | 43,662 | 梁、桥墩、检修走道、紧固件 | [检查](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html#viaduct) |
| [街边电线杆](pole.glb) | 2.11 × 10.40 × 0.51 | 4 | 9,520 | 线槽、引线、爬梯、紧固件 | [检查](https://enginvactin-dotcom.github.io/afterrain-workbench/models.html#pole) |

## 导入和检查

1. 在 Blender 中通过“文件 → 导入 → glTF 2.0”打开单个 GLB。也可以用 Three.js 的 GLTFLoader 读取。
2. 每个文件独立，采用 glTF 2.0、米制、Y 轴向上，原点位于包围盒底面中心。导入器可能会自动转换轴向。表格按文件中的 XYZ 顺序列出尺寸。
3. 这些模型从程序化街景中分离，保留静态网格、法线、分件和基础金属度、粗糙度、透明及发光参数。没有外部贴图、人物、骨骼、运动轨迹、灯光或相机。
4. 网页使用实时棚灯和阴影。白模仍保留玻璃透明度，法线模式用颜色显示世界空间法线。实际导入后，材质表现会随灯光、透明排序和色彩管理变化。

详细尺寸、三角面数和 SHA-256 见 [catalog.json](catalog.json)。如浏览器缺少 WebGL 2 或 gzip 流解压支持，可以直接下载表中的 GLB。

部分车辆保留了原片的独立转向指示块。换到反向或近景时，检查 `Indicator / steel`、`Indicator / taxi`、`Indicator / parcel` 等节点与实体灯组的位置关系。遇到悬空的辅助几何，可以参考[银灰轿车的前后对照](../guide/clay.md)，在实验副本中单独隐藏。

[制作路线](../guide/README.md)　·　[回到项目首页](../README.md)
