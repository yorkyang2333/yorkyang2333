# 官网部署

官网由 `website/` 中的静态文件组成。浏览器直接读取 GitHub 公开活动，访问受限时使用随镜像发布的统计图。VPS 只需要 Docker 和 Compose，更新时无需下载源码或在服务器上编译。

## 发布镜像

主分支上的网页或镜像配置变更会触发 [Publish profile site](.github/workflows/publish-site.yml)。每日统计任务有新图表提交时也会调用同一流程。需要重新构建时，在 GitHub Actions 中选择该工作流，从 `main` 手动运行。镜像支持 `linux/amd64` 和 `linux/arm64`，每次发布包含 `latest` 和 `sha-<完整提交号>` 两个标签。部署时间由 VPS 上的操作者决定。

首次发布后，在 GitHub 个人账号的 Packages 中打开 `profile-site` 的 Package settings，确认内容后将可见性设为 Public。[同一个包公开后无法恢复为私有](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility)。公开后可以在没有 GitHub 登录凭据的机器上运行以下命令检查架构。

```sh
docker buildx imagetools inspect ghcr.io/yorkyang2333/profile-site:latest
```

## 首次启动

在 VPS 上确认 `127.0.0.1:18083` 可用。将仓库根目录的 [compose.yaml](compose.yaml) 放到 `/opt/yorkyang2333-site/`。主分支已发布时，也可以直接在新目录下载该文件。

```sh
ss -ltn 'sport = :18083'
mkdir -p /opt/yorkyang2333-site
cd /opt/yorkyang2333-site
curl -fsSLO https://raw.githubusercontent.com/yorkyang2333/yorkyang2333/main/compose.yaml
docker compose up -d --pull always --wait
docker compose ps
curl -fsS http://127.0.0.1:18083/ | grep -F 'id="projects"'
```

如果使用本地导出的镜像包，将压缩包、校验文件和 `compose.yaml` 放到同一个部署目录。以下命令可在 GHCR 首次发布前启动站点。

```sh
cd /opt/yorkyang2333-site
sha256sum -c profile-site-linux-amd64.tar.gz.sha256
docker load -i profile-site-linux-amd64.tar.gz
IMAGE_TAG=local-671 docker compose up -d --pull never --wait
curl -fsS http://127.0.0.1:18083/ | grep -F 'id="projects"'
```

## 接入现有网站

保留 Cloudflare Tunnel 到 Nginx 的现有入口。先备份正在使用的虚拟主机配置，然后用 [site-proxy.conf](deploy/site-proxy.conf) 替换其中 `server_name yorkyang2333.top;` 所在的单个 `server` 块。配置文件里还有其他域名，保留默认站点、子域名与 `www` 的跳转。示例适用于使用宿主机网络的 Nginx。站点容器只绑定回环地址。

在运行中的 Nginx 容器内检查配置，通过后平滑重载。核对本地代理、公网域名和旧页面，确认首页包含新版证物章节，`www` 仍重定向到主域名且保留路径。

```sh
docker exec vps-web-nginx-1 nginx -t && docker exec vps-web-nginx-1 nginx -s reload
curl -fsS -H 'Host: yorkyang2333.top' http://127.0.0.1:8080/ | grep -F 'id="projects"'
curl -fsS https://yorkyang2333.top/ | grep -F 'id="projects"'
curl -fsSI https://www.yorkyang2333.top/ledger.html
```

## 更新与回退

在部署目录记录当前运行镜像的摘要，然后拉取新版本。每次检查容器健康状态和公网首页。需要继续固定某个版本时，在同一目录的 `.env` 中设置 `IMAGE_TAG=sha-<完整提交号>`，恢复跟随主分支时移除这行。

```sh
cd /opt/yorkyang2333-site
docker inspect --format '{{.Image}}' "$(docker compose ps -q profile-site)"
docker compose up -d --pull always --wait
docker compose ps
```

回退到已发布的提交时，将 `REVISION` 设为目标版本的完整 Git 提交号。

```sh
IMAGE_TAG="sha-${REVISION:?Set REVISION to the full commit ID}" docker compose up -d --pull always --wait
```

如果第一次切换站点时出现异常，恢复备份的虚拟主机配置，再执行上面的检查与重载命令。保留原来的静态网站目录，直到新站验证完毕。

## 本地验证

在仓库根目录构建镜像并启动本地预览。下面的本地标签独立于远端 `latest`，使用完毕后可通过项目名称关闭预览。

```sh
docker buildx build --platform linux/amd64,linux/arm64 --load -t ghcr.io/yorkyang2333/profile-site:local-671 .
IMAGE_TAG=local-671 docker compose -p profile671 up -d --pull never --wait
curl -fsSI http://127.0.0.1:18083/
docker compose -p profile671 down
```

使用支持多架构加载的 Docker 镜像存储时，可以只导出 VPS 需要的 AMD64 版本。

```sh
docker save --platform linux/amd64 ghcr.io/yorkyang2333/profile-site:local-671 | gzip -c > profile-site-linux-amd64.tar.gz
shasum -a 256 profile-site-linux-amd64.tar.gz > profile-site-linux-amd64.tar.gz.sha256
```
