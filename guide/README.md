# 影像制作与问题帧排查

[打开排版阅读版](https://enginvactin-dotcom.github.io/afterrain-workbench/guide/)　·　[试用问题帧检测台](https://enginvactin-dotcom.github.io/afterrain-workbench/)　·　[查看白模资产](https://github.com/enginvactin-dotcom/afterrain-workbench/tree/main/models)

从一段城市街景的制作、返工和网页改编中，整理出四章可以分开读的笔记。做视频可以从第一章开始，做实时三维网页可以直接读[第四章](https://enginvactin-dotcom.github.io/afterrain-workbench/guide/#realtime)。

| 章节 | 从哪里开始 |
| --- | --- |
| [01　制作流程](https://github.com/enginvactin-dotcom/afterrain-workbench/blob/main/guide/workflow.md) | 从镜头意图、尺度和时间轴，走到预演、出帧、循环与封存 |
| [02　纠错手册](https://github.com/enginvactin-dotcom/afterrain-workbench/blob/main/guide/troubleshooting.md) | 通过倒影跳变、日轮锯齿、动作与接缝等症状，找到下一项测试 |
| [03　QA 手册](https://github.com/enginvactin-dotcom/afterrain-workbench/blob/main/guide/qa.md) | 复核画面、测量区域变化、检查声音和编码，留下可复现的验收记录 |
| [04　实时三维网页](https://github.com/enginvactin-dotcom/afterrain-workbench/blob/main/guide/realtime.md) | 把镜头变成可探索的空间，校准相机与材质，排查跟拍卡顿，验证声音和交互 |

## 跟着示例看一次

打开检测台，停在第 51 帧。依次点击“倒影”“路面”“列车”，再切到“像素差”。试着解释为什么列车的像素差最大，倒影的平均亮度变化却更明显。实测数字与背后的判断见[纠错手册](https://github.com/enginvactin-dotcom/afterrain-workbench/blob/main/guide/troubleshooting.md)第二节。

## 在实时场景里走一遍

单独打开[雨后街景](https://enginvactin-dotcom.github.io/afterrain-workbench/street/)，站在高架边跟随一列车，转身看它离开。试着在下雨时重复操作，再把视线移到桥下。留意物体什么时候退出画面、哪里出现雨丝，以及哪次操作会打断运动。可用[对照试验表](https://enginvactin-dotcom.github.io/afterrain-workbench/guide/#realtime-05)选一项复查，用[验收记录表](https://enginvactin-dotcom.github.io/afterrain-workbench/guide/#realtime-08)记下结果。

手册为纯文字，包括表格和测量示例。阅读版可用浏览器的打印功能保存为 PDF。
