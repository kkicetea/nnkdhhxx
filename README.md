# 颜色小人上车

`n × n` 像素棋盘 + 5 条颜色车道的颜色匹配解谜小游戏：点同色车，接走「能走到出口」的同色小人，清空棋盘即通关。

![游戏截图](docs/preview.png)

## 玩法

- **棋盘**：`n × n` 格子，每格要么是一只彩色小人（红 / 黄 / 蓝 / 绿 / 紫），要么是空格。
- **出口**：棋盘底边。小人必须能从底边走出一条**只经过空格**的通路才能上车；站在最后一行的直接可上车。其他小人会挡路。
- **车道**：底部固定 5 条车道，每条一种颜色，各自排队若干辆同色车，单车容量固定。
- **接人**：点车道后，当前车会反复执行「找同色可达小人 → 上车 → 重新计算可达」，直到装满或再也接不到。所以清掉外层小人后，内层小人在**同一次点击中**就会被连锁解锁。
- **装满驶离**：车满座后驶离，下一辆进场；没装满又接不到人时，车停在原地、已载人数保留，可以先去做别的车道。
- **结算**：棋盘清空 = 通关；棋盘还有人但所有车道都接不到人 = 卡死。

内置 3 关：`热身`（8×8）→ `同心环`（10×10）→ `像素洋葱`（12×12，容量 4，几乎没有余量）。

## 快速开始

```bash
npm install
npm run dev        # 开发服务器 http://127.0.0.1:5173
npm run build      # 类型检查 + 打包到 dist/
npm run preview    # 预览打包产物
npm test           # 29 个单元 / 关卡测试
```

无运行时依赖，产物是纯静态文件，可直接丢到任意静态托管；适配手机竖屏与桌面浏览器。

## 操作

| 操作 | 说明 |
| --- | --- |
| 点击 / 触摸车道 | 让该车道当前车接人 |
| 键盘 `1`–`5` | 对应红黄蓝绿紫车道 |
| `R` | 重开本关 |
| `H` | 提示：高亮一条现在能接人的车道和它要接的小人 |

通关 / 卡死会弹出结算卡片；顶部 `1 2 3` 切换关卡，进度记在 `localStorage`。

## 代码结构

```text
src/
  engine/             纯逻辑，零 DOM 依赖
    types.ts            Color / Cell / Vehicle / Lane / GameState
    reachability.ts     底边出口 BFS、findReachableSameColor
    pickup.ts           planPickup：一次点击的完整接人序列
    status.ts           胜利 / 死锁判定
    level.ts            JSON 关卡 → GameState
    hint.ts             提示选择
  game/
    controller.ts       点击 → 动画序列 → 结算；输入锁、切关取消
    view.ts             渲染层接口（单元测试用 stub 替身）
  render/
    layout.ts           自适应布局（棋盘 / 车道 / 车位坐标）
    sprites.ts          像素小人、巴士、色标
    renderer.ts         Canvas 渲染 + 动画效果
    theme.ts            配色、缓动
  ui/
    hud.ts              顶栏数据、结算卡片、提示条
    dom.ts              DOM 查询小工具
  levels/*.json         关卡数据
  main.ts               组装、输入、关卡切换
tests/
  engine.test.ts        规则与状态机（含规格文档 §11 的用例）
  levels.test.ts        关卡数据校验 + 可解性验证
```

## 关卡格式

```json
{
  "name": "同心环",
  "n": 10,
  "capacity": 3,
  "lanes": [
    { "color": "R", "vehicleCount": 8 },
    { "color": "Y", "vehicleCount": 8 }
  ],
  "grid": [
    "..RRR.....",
    ".RRYYRR...",
    "..."
  ]
}
```

- `grid` 每行 `n` 个字符；`.` 或空格是空位，`R/Y/B/G/P` 是五色小人。
- `capacity` 是每辆车座位数，`vehicleCount` 是该车道的排队车数。
- 新增关卡：把 JSON 放进 `src/levels/`，在 `src/levels/index.ts` 里 import 进 `LEVELS` 数组即可。
- 每色座位数（`vehicleCount × capacity`）应不少于该色小人数，否则这一色永远接不完——`seatShortfall()` 可以帮你检查。

## 测试

`npm test` 共 29 个用例：

- **规则**：底边可接、异色阻挡、连锁解锁、装满换车、未满等待、死锁失败、清空胜利、动画期间锁输入。
- **关卡**：每行宽度、每色座位是否够、每条车道是否可用，以及**三个内置关卡都能被随机模拟打通**（`tests/helpers.ts` 里的小型求解器，用固定种子重放，可复现）。

## 实现要点

**引擎与表现分离。** `engine/` 只做纯计算：`planPickup()` 在不动真实棋盘的前提下，把这次点击会发生的每一步（上车顺序、是否装满、结算后的棋盘）一次算完。渲染层只读 `GameState`，动画不改变任何逻辑结果，所以规则可以完全脱离 Canvas 测试。

**动画即效果队列。** `Renderer` 维护一个 `requestAnimationFrame` 循环和一组 effect；`hopPerson` / `departVehicle` / `enterVehicle` 返回 Promise，`GameController` 按序 `await`，天然实现「动画期间锁输入」。人在起飞时格子立刻清空、落座时座位数 +1，视觉与状态严格对得上。

**布局是求解出来的。** 棋盘是正方形、车道在下方，两者抢同一份高度。`computeLayout()` 用不动点迭代求单元格边长（棋盘变小 → 车道变矮 → 又腾出高度给棋盘），所以窄屏、宽屏、超长屏都不会出现「棋盘只有邮票大」或车道溢出。

**关于「死锁」。** 规格里的死锁判定已完整实现（`isDeadlock`），但本作有个性质：车辆只在**满载**时才驶离，因此只要每条车道的座位数 ≥ 该色小人数，玩家事实上不会输——最外层的小人总能被接走，棋盘只会越清越空。所以死锁更多是防御性逻辑，用来兜住配置错误的关卡（座位不足）或未来「允许空车驶离」的规则变体。`tests/engine.test.ts` 用座位不足的关卡覆盖了这条路径。

**细节。** 支持 `prefers-reduced-motion`（动画压缩到几十毫秒）；切关时会取消进行中的动画序列，不会串场；键盘、触摸、鼠标统一走指针事件。

## 规格对照

| 规格文档 | 实现位置 |
| --- | --- |
| §3 出口规则、可达判定 | `engine/reachability.ts` |
| §4 车辆与车道 | `engine/types.ts`、`engine/pickup.ts` |
| §5 接人流程 | `game/controller.ts`、`engine/pickup.ts` |
| §6 胜利 / 死锁 | `engine/status.ts` |
| §7 关卡 JSON | `engine/level.ts`、`src/levels/*.json` |
| §8 推荐架构 | `src/engine` `src/render` `src/ui` 三层 |
| §10 难度参数 | `capacity` / `vehicleCount` 可调；另内置三关递进 |
| §11 测试用例 | `tests/engine.test.ts` |
