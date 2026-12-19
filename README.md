# 行迹 · 旅行足迹地图

行迹是一个本地运行的旅行足迹网页。登录后，每个人只看到自己的记录。去过的地方按**城市**录入，地图会自动标色；中国地图可以按省或按市查看，世界地图按国家/地区标色，并可用圆点标出已点亮的城市。

适合在自己电脑上使用，也可以部署到家里的小型服务器，让局域网里的家人各自记账。

## 功能

- **中国 / 世界切换**：顶部可在中国地图和世界地图之间切换。
- **必须按城市记录**：中国足迹精确到市；直辖市、香港、澳门、台湾在市级地图上作为单一城市单元。
- **中国地图两种看法**
  - 按省标色：某省只要有城市被点亮，该省就会同步上色。
  - 按市标色：每个到访城市单独上色。
- **世界地图**：按国家/地区标色。已录入的中国城市会自动带到世界地图上，中国会被点亮，这些城市也会显示为圆点。
- **城市圆点**：中国按省标色、以及世界地图上，都可以开关“显示已点亮城市的圆点”。
- **出行时间**：支持按日或按月，也可以记录起止日期。
- **标色方式**
  - 自选标色：每次出行可选预设色或自定义颜色。省级/国家级颜色由下属城市的最近颜色汇总，出现次数最多的颜色优先，次数相同则取最近一次。
  - 到访频次：按到访次数深浅上色。
- **年份筛选**：可只看某一年的足迹。
- **多人隔离**：注册登录后，账号和足迹保存在本机，不同账号互不可见。
- **时间轴与详情**：可搜索、定位、编辑、删除记录。
- **备份**：导出 / 导入 JSON，导出当前地图为 PNG。
- **示例数据**：空账号可一键加载示例足迹，方便先看效果。

## 技术栈

| 部分 | 说明 |
| --- | --- |
| 前端 | Vite 6、React 18、TypeScript |
| 地图 | ECharts 5，本地 GeoJSON |
| 图标 | lucide-react |
| 账号服务 | Node.js 内置 `http`，无额外后端框架 |
| 密码 | `scrypt` 哈希 |
| 会话 | HttpOnly Cookie `travel_session`，有效期 30 天 |

开发时前端跑在 `5173`，账号接口跑在 `127.0.0.1:5174`，Vite 把 `/api` 代理到账号服务。生产环境由同一个 Node 进程同时提供页面和接口。

## 环境要求

- Node.js 18 或更高版本
- npm
- 现代浏览器（Chrome、Edge、Firefox 等）

Windows 可直接双击 `一键启动.bat`。首次运行会自动 `npm install`。

项目默认使用 npmmirror：

```ini
registry=https://registry.npmmirror.com/
```

## 快速开始

### Windows 一键启动

1. 安装 [Node.js](https://nodejs.org/)。
2. 双击 `一键启动.bat`。
3. 浏览器打开 [http://localhost:5173/](http://localhost:5173/)。
4. 关闭启动窗口即停止页面和账号服务。

如果 `5173` 已经在运行，脚本只会重新打开浏览器。

### 命令行开发

```bash
npm install
npm run dev
```

然后访问 [http://localhost:5173/](http://localhost:5173/)。

`npm run dev` 会同时拉起账号服务和 Vite。只想单独跑账号服务时：

```bash
npm run server
```

账号服务默认监听 `http://127.0.0.1:5174`。

### 本机生产运行

```bash
npm install
npm run build
npm start
```

`npm start` 会设置 `HOST=0.0.0.0`、`PORT=8080`，并同时提供 `dist` 静态页面和 `/api`。同一局域网内可用 `http://<这台电脑的局域网IP>:8080/` 访问。

生产模式需要先构建。如果 `dist` 不存在，服务会提示前端尚未构建。

## 使用说明

1. 注册账号。用户名 2–20 个字符，只能包含中文、字母、数字和下划线；密码 6–64 个字符。显示名称可选。
2. 登录后进入地图。
3. 点击地图上的省、市或国家，或在右侧表单里搜索城市，填写时间和颜色后点亮。
4. 中国地图可切换“按省标色 / 按市标色”。
5. 切到世界地图后，已有的中国城市记录会自动计入中国，并显示城市圆点。
6. 在世界地图上也可以继续录入国外城市。回到中国地图时，国外记录不会改变省市标色。
7. 右侧“足迹时间轴”可按城市、省份、国家、年份或备注搜索，并定位到地图。
8. 底部可导出 JSON 备份、导入备份，或清空当前账号的全部记录。

年份筛选只影响当前地图和详情，不会删除记录。

## 记录规则

每条足迹都必须落到城市：

- 中国记录：`scope` 为 `china` 或省略，带 `provinceCode`、`cityCode`。
- 世界记录：`scope` 为 `world`，带 `countryCode`、`countryName`、`cityCode`、`cityName`。

旧备份里没有 `scope` 的市级记录，会按中国足迹处理。导入时只接受城市级记录。

中国地图只统计中国记录。世界地图统计全部记录：中国记录归入中国，国外记录归入对应国家/地区。

## 项目结构

```text
travel_map_record/
├── 一键启动.bat              # Windows 开发启动脚本
├── index.html
├── package.json
├── vite.config.ts            # 开发端口 5173，/api 代理到 5174
├── public/data/              # 本地地图与区划数据
│   ├── china-provinces.json
│   ├── china-cities.json
│   ├── regions.json
│   ├── world-countries.json
│   └── world-regions.json
├── src/
│   ├── App.tsx               # 页面状态、中国/世界切换、记录读写
│   ├── components/
│   │   ├── AuthScreen.tsx
│   │   ├── ChinaMap.tsx
│   │   ├── WorldMap.tsx
│   │   ├── RecordForm.tsx
│   │   ├── RecordList.tsx
│   │   └── RegionDetail.tsx
│   ├── constants/
│   │   ├── colors.ts
│   │   └── worldCityNames.ts # 常见国外城市的中文名
│   └── utils/
│       ├── api.ts
│       ├── date.ts
│       ├── records.ts
│       └── storage.ts
├── server/index.mjs          # 注册登录、足迹读写、生产静态服务
├── scripts/
│   ├── dev-all.mjs           # 同时启动账号服务和 Vite
│   ├── start-home.mjs        # 局域网生产启动
│   ├── fetch-map-data.mjs    # 重新拉取中国地图数据
│   └── build-world-data.mjs  # 根据原始世界数据生成 public/data
├── deploy/openwrt/
│   └── travel-map.init       # OpenWrt procd 启动脚本
└── data/                     # 运行后生成，不纳入 git
    ├── accounts.json
    └── records/<userId>.json
```

## 数据存放

账号和足迹都写在项目目录下的 `data/`，该目录已被 `.gitignore` 忽略。

| 文件 | 内容 |
| --- | --- |
| `data/accounts.json` | 用户与会话 |
| `data/records/<用户ID>.json` | 该用户的足迹列表 |

请定期用页面上的“导出备份”保存 JSON。换电脑或重装前，先导出，再在新环境导入。

单个账号最多保存 5000 条记录。备注最长 500 字（表单输入限制为 200 字）。

如果浏览器里还留着分账号之前的旧本地记录，登录后可以导入到当前账号。

## 接口

除健康检查外，足迹接口都需要登录 Cookie。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 健康检查，返回 `{"ok":true}` |
| `POST` | `/api/auth/register` | 注册并登录 |
| `POST` | `/api/auth/login` | 登录 |
| `POST` | `/api/auth/logout` | 退出 |
| `GET` | `/api/auth/me` | 当前用户 |
| `GET` | `/api/records` | 读取当前用户足迹 |
| `PUT` | `/api/records` | 覆盖保存当前用户足迹 |

开发时请通过 `http://localhost:5173` 访问，不要直接打开 `5174` 看页面。

## 地图数据

中国地图和世界地图数据已经放在 `public/data/`，日常使用不必重新下载。

当前规模：

- 中国：34 个省级单元，370 个市级单元
- 世界：239 个国家/地区，7288 个城市

### 重新生成中国地图

```bash
npm run fetch-map
```

脚本从阿里云 DataV 边界数据拉取省级、市级 GeoJSON，并写出：

- `public/data/china-provinces.json`
- `public/data/china-cities.json`
- `public/data/regions.json`

### 重新生成世界地图

`scripts/build-world-data.mjs` 读取：

- `tmp/world-src/ne_50m.geojson`：Natural Earth 1:50m 国家边界
- `tmp/world-src/ne_10m_places.geojson`：Natural Earth 主要城市点

也可以用环境变量 `WORLD_DATA_DIR` 指定原始数据目录。生成结果：

- `public/data/world-countries.json`
- `public/data/world-regions.json`

世界地图把台湾、香港、澳门并入中国轮廓。中国城市继续使用国内区划数据，国外城市使用 Natural Earth 主要居民点；常见旅行城市会显示中文名，其余保留英文名，搜索时中英文都可以匹配。

`tmp/` 只用于生成数据，已被忽略，不需要提交。

## 部署到家里的 OpenWrt 服务器

目标是只在局域网使用，不要把 `8080` 映射到公网。

1. 在电脑上构建前端：

   ```bash
   npm install
   npm run build
   ```

2. 确认路由器已安装 Node.js，例如：

   ```sh
   opkg update
   opkg install node
   ```

3. 把运行所需文件复制到路由器，例如 `/opt/travel-map`：

   - `dist/`
   - `server/`
   - `scripts/start-home.mjs`
   - `package.json`

   账号数据会写在该目录下的 `data/`。如果是升级，先备份路由器上已有的 `data/`。

4. 安装启动脚本：

   ```sh
   cp deploy/openwrt/travel-map.init /etc/init.d/travel-map
   chmod +x /etc/init.d/travel-map
   /etc/init.d/travel-map enable
   /etc/init.d/travel-map start
   ```

5. 家人在同一局域网打开：

   ```text
   http://<路由器局域网IP>:8080/
   ```

`deploy/openwrt/travel-map.init` 使用 procd，工作目录为 `/opt/travel-map`，监听 `0.0.0.0:8080`，进程退出后会尝试拉起。

也可以不装服务，直接在路由器上进入项目目录后执行：

```sh
npm start
```

这要求路由器上已有 `dist/`，并且 Node 能运行 `scripts/start-home.mjs`。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 开发模式，页面 `5173`，接口 `5174` |
| `npm run server` | 只启动账号服务 |
| `npm run build` | 类型检查并构建前端到 `dist/` |
| `npm start` | 生产模式，局域网 `8080` |
| `npm run preview` | 仅预览前端构建结果，不含账号服务 |
| `npm run fetch-map` | 重新下载并生成中国地图数据 |

## 注意事项

- 这是单机/局域网应用，没有公网账号体系，也没有找回密码。忘记密码后只能由保存 `data/` 的人处理数据文件。
- 不要把 `data/` 提交到 git，里面有密码哈希和每个人的足迹。
- 不要把服务端口直接暴露到互联网。当前实现面向本机或家庭局域网。
- 世界城市目录以主要城市为主，不是全球每一个村镇。找不到的小地方，可先选最接近的已收录城市。
- 中国市级地图里，北京、天津、上海、重庆、台湾、香港、澳门按单一城市单元显示。
- 修改代码后如需给家人继续用生产地址，重新执行 `npm run build`，再重启 `npm start` 或 OpenWrt 服务。

## 许可与数据来源

应用代码按项目仓库约定使用。地图数据来自公开数据集，再经本仓库脚本简化后本地托管：

- 中国边界：阿里云 DataV GeoAtlas
- 世界国家边界与主要城市：Natural Earth

Natural Earth 数据为公有领域。使用世界地图时，建议保留对 Natural Earth 的来源说明。
