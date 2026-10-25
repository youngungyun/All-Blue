# CI/CD 세팅 TODO

> 브랜치 `chore/S15P31C102-65/setup-jenkins` 작업 메모입니다. 세팅이 끝나면 이 파일은 지웁니다.

## 지금까지 정한 구조

| | main (운영) | develop (개발) |
|---|---|---|
| 프론트 주소 | `https://<도메인>` (443) | `https://<도메인>:8443` |
| 프론트 파일 | `/var/www/allblue/current` | `/var/www/allblue-dev/current` |
| 스프링 컨테이너 | `allblue-backend`, `127.0.0.1:8080` | `allblue-backend-dev`, `127.0.0.1:8081` |
| 스프링 프로필 | `prod` | `prod,dev` (Swagger, `com.ssafy` debug 로그) |
| DB | RDS `allblue` | 같은 RDS의 `allblue_dev` (계정도 분리) |
| MQTT | Mosquitto EC2 | 이 서버 Docker `allblue-mosquitto` (`backend/allblue/docker-compose.yaml`) |
| MediaMTX | 미디어 서버 운영 포트 | 같은 미디어 서버의 개발 포트 |

- Jenkins는 **내 EC2에 직접 설치** (포트 9090). SSAFY 공용 Jenkins는 SSAFY 서버에서 빌드가 돌고 Docker가 없어서 배포에 못 씀.
- 파이프라인: MR이면 바뀐 쪽(backend/frontend)만 CI, `main`/`develop` push면 바뀐 쪽만 배포. 상세는 루트 `Jenkinsfile` 주석.
  - MR CI: backend `./gradlew check`, frontend `pnpm lint` → `format:check` → `test:coverage` → `build` (각 CLAUDE.md의 완료 기준과 같음)
- 이미지 저장소(Docker Hub) 불필요: Jenkins와 배포 서버가 같은 머신.
- nginx는 호스트에 설치. 참고 설정: `infra/nginx/allblue.conf` (서버 설정을 바꾸면 이 파일도 같이 수정).
- local은 환경변수 세팅 불필요. `application-local.yaml`과 `docker-compose.yaml`에 같은 기본값이 있음.

## 완료

- [x] `Jenkinsfile` 작성 (루트)
- [x] `docker-compose.yaml` 교체: 로컬은 Postgres + Mosquitto, develop 서버는 Mosquitto만. Mosquitto 비밀번호 인증
- [x] `application-dev.yaml` 추가, MQTT 로컬 기본값 `allblue/allblue`
- [x] `infra/nginx/allblue.conf` 참고 설정
- [x] EC2에 Jenkins 설치 (포트 9090), Tools 설정 (`jdk25`, `node24`)

## 해야 할 일

### 0. 커밋하고 push (다른 PC에서 이어서 하려면 먼저)

- [ ] 이 브랜치 변경 사항 커밋 후 push
- [ ] 다른 PC에서 `git fetch` 후 이 브랜치로 체크아웃

### 1. EC2 서버 준비 (SSH)

- [ ] 설치 때 했는지 확인: `sudo usermod -aG docker jenkins` → `sudo systemctl restart jenkins`
- [ ] 배포 폴더: `sudo mkdir -p /var/www/allblue /var/www/allblue-dev && sudo chown -R jenkins:jenkins /var/www/allblue /var/www/allblue-dev`
- [ ] `docker compose version`이 2.24 이상인지 확인
- [ ] UFW 포트 열기: `sudo ufw allow 80/tcp`, `443/tcp`, `8443/tcp`, `9090/tcp`, `1883/tcp`
  - **22번 규칙은 절대 건드리지 않기** (`ufw deny 22`, `ufw reset` 금지. 접속이 끊기면 초기화만 가능)
  - 8080, 8081, 5432는 열지 않음
  - Docker `-p 포트:포트`는 UFW를 무시하고 외부에 열림. 새 컨테이너는 `127.0.0.1:` 바인딩 기본
- [ ] `chmod 666 /var/run/docker.sock`, 시스템 폴더 퍼미션 변경 금지 (SSAFY 공지)
- [ ] nginx: `infra/nginx/allblue.conf` → `/etc/nginx/sites-available/allblue`, `<domain>` 치환, `sites-enabled`에 링크, `sudo nginx -t && sudo systemctl reload nginx`
- [ ] HTTPS 인증서: `sudo certbot --nginx -d <도메인>`

### 2. 다른 서버/AWS 준비

- [ ] RDS에 개발 DB와 계정 생성 (운영 DB가 없으면 같이)
  ```sql
  CREATE DATABASE allblue_dev;
  CREATE USER allblue_dev WITH PASSWORD '...';
  ALTER DATABASE allblue_dev OWNER TO allblue_dev;
  ```
- [ ] 개발용 S3 버킷 생성 (예: `allblue-dev`), IAM 키에 권한 추가
- [ ] 운영 Mosquitto EC2: 계정 설정, UFW 1883
- [ ] MediaMTX: 개발용 포트 정하고 UFW 열기

### 3. GitLab 연결

- [ ] lab.ssafy.com 프로젝트 → Settings → Access Tokens: Project Access Token (Maintainer, `api`, `read_repository`)
  - 막혀 있으면 프로필 → Access Tokens에서 Personal Access Token
- [ ] Jenkins 관리 → System → GitLab → Add GitLab Server
  - Server URL `https://lab.ssafy.com`, Credentials 종류 "GitLab Personal Access Token"
  - "Manage Web Hooks" 체크, Test connection 확인

### 4. Jenkins Credentials (Jenkins 관리 → Credentials → Global)

| ID | 종류 | 내용 |
|---|---|---|
| `gitlab-credentials` | Username with password | GitLab 아이디 + 위 토큰 |
| `mattermost-webhook` | Secret text | Mattermost Incoming Webhook URL (없으면 등록 안 해도 됨. 알림만 건너뜀) |
| `allblue-backend-env` | Secret file | 운영 backend env |
| `allblue-backend-dev-env` | Secret file | 개발 backend env |
| `allblue-frontend-env` | Secret file | 운영 frontend env |
| `allblue-frontend-dev-env` | Secret file | 개발 frontend env |

env 파일 원본은 레포 밖(Notion 비공개 페이지, 비밀번호 관리자 등)에 보관. Jenkins에 올린 파일은 다시 내려받을 수 없음. 값에 따옴표 쓰지 않기.

**backend 개발** (`allblue-backend-dev-env`). `SPRING_PROFILES_ACTIVE`는 Jenkinsfile이 넣으므로 불필요.
```
DB_HOST=<RDS 주소>
DB_PORT=5432
DB_NAME=allblue_dev
DB_USERNAME=allblue_dev
DB_PASSWORD=
MQTT_BROKER_URL=tcp://allblue-mosquitto:1883
MQTT_CLIENT_ID=allblue-backend-dev
MQTT_USERNAME=
MQTT_PASSWORD=
AWS_REGION=ap-northeast-2
S3_ENDPOINT=
S3_BUCKET=allblue-dev
S3_ACCESS_KEY=
S3_SECRET_KEY=
S3_PATH_STYLE=false
```
- `MQTT_USERNAME`, `MQTT_PASSWORD`가 없으면 배포가 멈춤 (서버 Mosquitto가 로컬 기본 계정으로 열리는 것 방지)
- `DB_PASSWORD`를 나중에 바꾸면 RDS에서도 직접 변경해야 함

**backend 운영** (`allblue-backend-env`): 위와 같은 키. 차이점만:
```
DB_NAME=allblue
DB_USERNAME=<운영 계정>
MQTT_BROKER_URL=tcp://<Mosquitto EC2 주소>:1883
MQTT_CLIENT_ID=allblue-backend
S3_BUCKET=<운영 버킷>
```

**frontend** (`allblue-frontend-env`, `allblue-frontend-dev-env`)
```
VITE_API_BASE_URL=
VITE_MEDIA_BASE_URL=https://<미디어 서버>:<운영 또는 개발 포트>
```
- `VITE_API_BASE_URL`은 비워둠 (nginx가 같은 주소의 `/api`를 스프링으로 넘김)
- `VITE_` 값은 빌드 결과물에 공개되므로 비밀 값 금지

### 5. 첫 MR 전에 정할 것

- [ ] **backend 테스트 컴파일 실패 해결**: `AllblueApplicationTests`가 상속하는 `com.ssafy.allblue.support.IntegrationTestSupport`가 레포에 없음. MR CI(`./gradlew check`)가 바로 실패함
  - 추천: Testcontainers(PostgreSQL) 기반으로 작성 (build.gradle에 의존성 있음). CI가 서버 DB와 무관하게 돌아감
- [ ] pnpm 버전 통일: CLAUDE.md는 pnpm 12, 기존 PC는 11.17. Jenkins Tools `node24`의 전역 패키지 버전도 같이 맞추기 (`package.json`에 `packageManager` 지정 검토)

### 6. Multibranch Pipeline Job 생성

- [ ] 새로운 Item → 이름 `allblue` → Multibranch Pipeline
  - Branch Sources: GitLab Project, Owner `s15-final`, Project `S15P31C102`
  - Behaviors: Discover branches, Discover merge requests from origin, Filter by name (with wildcards) Include `main develop MR-*`
  - Build Configuration: Script Path `Jenkinsfile`
- [ ] 저장 후 브랜치 스캔이 되는지 확인

### 7. 동작 확인

- [ ] MR 올리기 → Jenkins에 `MR-번호` 빌드 생성, CI만 실행되는지
- [ ] develop 머지 → 개발 배포
  - `https://<도메인>:8443` 화면
  - `https://<도메인>:8443/swagger-ui.html`
  - 서버 `docker ps`에 `allblue-backend-dev`, `allblue-mosquitto`
  - 로그: `docker logs -f allblue-backend-dev`
- [ ] develop → main 머지 → 운영 배포 확인
- [ ] 이 `TODO.md` 삭제

## 나중에 (기능 개발 시작 전)

- [ ] API 연동 전: Vite 프록시 (`/api` → `localhost:8080`, `VITE_API_BASE_URL` 비움). 지금은 백엔드 CORS도, Vite 프록시도 없음
- [ ] S3 기능 전: 로컬 S3 에뮬레이터(LocalStack/MinIO)를 compose에 추가할지, 개발 버킷 키를 쓸지 결정
- [ ] 영상 기능 전: `frontend/allblue/.env.example`의 `VITE_MEDIA_BASE_URL`을 개발 MediaMTX 주소로
- [ ] SSAFY 공용 Jenkins 사용 의무가 있는지 컨설턴트에게 확인. 테스트 Item(`S15P31C102-test`)을 만들었다면 삭제
