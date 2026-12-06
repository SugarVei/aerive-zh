# AERIVE 私人航空

[打开中文版](https://works.sugarv.mom/aerive/) · [进入 Sterna 订座](https://works.sugarv.mom/aerive/sterna/)

![日落云海与客机舷窗](docs/portfolio-card-wide.webp)

从舷窗向下滚动，探索机队与全球航线。导航中的「订座」会在站内打开 Sterna。旅客可以在三维客舱图或座位列表中选座、从舷窗查看景色、切换舱等，并获得演示航班的登机牌。作品集上的演示库存由所有浏览器共享。

## 本地预览

需要 Node.js 22.13 或更高版本。运行以下命令后打开终端显示的地址。Windows 也可双击 `启动预览.cmd`。

```sh
npm start
```

前端资源随库提供。本地模式使用 SQLite 保存预留座位，行程咨询保存于 `.local-data/`。该目录不进入版本控制或发布包。

## 作品集版本

```sh
npm run build:portfolio
```

将 `dist/aerive/` 的内容放入作品集的 `/aerive/` 目录，保留站点根目录的 `.nojekyll`。线上入口通过作品集根目录的 `/config.js` 读取公开配置，再向 Supabase Edge Function `vault-aerive` 请求库存、提交订座和保存行程咨询。生产服务的实现和数据库结构见 [production](production)。数据库对座位号和请求标识分别设有唯一约束，防止重复预留。

视觉参考为 [AERIVE](https://aerive-template.modulify.website/) 与 [Sterna 的公开演示](https://www.scrolltide.co/templates/sterna)。Sterna 的飞机、剖面客舱和空中官邸以 Three.js 重建。品牌、图片、字体与第三方库的权利归各自权利人。字体及 Three.js 的许可随相应资源提供。
