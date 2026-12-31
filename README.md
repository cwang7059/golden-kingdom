# 金甲王国 / Golden Kingdom

一个使用 Three.js 制作的单页 3D 领地对冲小游戏。视觉方向为“桌面上的童话王国”：皇家蓝瓦、旧金描边、暖灰石砖与玉绿草甸。

## 运行

直接用现代浏览器打开 `game.html`。Three.js 与 Google Fonts 使用 CDN，首次打开需要联网。

也可以在项目目录启动本地服务器：

```powershell
python -m http.server 4173
```

然后访问 `http://localhost:4173/game.html`。

## 操作

- 触屏：按住地面拖动移动。
- 键盘：WASD 或方向键移动。
- 弓手会自动攻击附近敌人；移动方向也会改变朝向。
- 扇形齐射：Space，攻击面前一片区域。
- 鼓舞：E，短时间提升全军攻速与移速。
- 走近虚线建造点，停留并投入金币。

## 文件结构

- `game.html`：语义化 HUD、技能按钮、小地图和结算面板。
- `styles.css`：视觉变量、纹章式控件、响应式布局及焦点状态。
- `art.js`：统一的 SVG / Canvas 矢量图标、确定性程序贴图与建造徽章。
- `models.js`：本地 KayKit `.glb` 加载、蒙皮克隆、共享卡通材质与动画。
- `game.js`：场景、程序模型回退、角色、输入、战斗与渲染循环。
- `assets/models/`：CC0 角色模型（Knight / Barbarian / Rogue / Skeleton）。
- `vendor/three-r147/GLTFLoader.js`：与 Three.js r147 匹配的本地加载器。

## 素材维护

- 新界面图标在 `art.js` 的 `ICON_PATHS` 中添加，统一使用 24×24 视图、圆角描边。
- 地表、石砖、木纹、屋瓦与旗帜纹章均由本地 Canvas 生成，不依赖图片下载。
- 角色优先使用 `assets/models` 中的 KayKit CC0 `.glb`；加载失败时自动回退到程序化几何。
- 用 `tools/fetch_models.py` 可重新拉取钉选版本的模型与 GLTFLoader。
- 修改玩法数值时不需要调整素材模块；修改视觉时也无需进入战斗逻辑。
